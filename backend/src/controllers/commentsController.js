import mongoose from 'mongoose'
import Topic from '../models/Topic.js'
import { getContributionStatsForUsers } from '../services/contributionService.js'
import { createCommentNotifications } from '../services/notificationService.js'
import { addPointsForCommentLike, addPointsForTopicComment } from '../services/rankService.js'

function decodeEscapedUnicode(value) {
  const text = String(value ?? '')
  const matches = text.match(/\\u[0-9a-f]{4}/gi) || []
  // Decode prose that was saved as JSON escape text; preserve short code examples such as "\\u00e9".
  if (matches.length < 4 || matches.length * 6 < text.length * 0.35) return text
  return text.replace(/\\u([0-9a-f]{4})/gi, (_match, codeUnit) =>
    String.fromCharCode(Number.parseInt(codeUnit, 16)),
  )
}

function flattenComments(comments, submissionId, parentId = undefined) {
  const result = []
  for (const comment of comments || []) {
    result.push({
      id: String(comment._id),
      submissionId: String(submissionId),
      userId: String(comment.userId),
      parentId,
      content: decodeEscapedUnicode(comment.content),
      likeCount: comment.reactions?.like?.length || 0,
      createdAt: comment.createdAt,
    })
    result.push(...flattenComments(comment.subcomments || comment.subComments || [], submissionId, String(comment._id)))
  }
  return result
}

async function addAuthorBadgeStats(items) {
  const authorIds = [...new Set(items.map((item) => item.userId).filter(Boolean))]
  const badgeStats = await getContributionStatsForUsers(authorIds)
  return items.map((item) => ({ ...item, authorBadgeStats: badgeStats.get(String(item.userId)) }))
}

function findComment(comments, commentId) {
  for (const comment of comments || []) {
    if (String(comment._id) === String(commentId)) return comment
    const nested = findComment(comment.subcomments || comment.subComments, commentId)
    if (nested) return nested
  }
  return null
}

async function awardTopicCommentPoints(topicOwnerId, actorId) {
  if (!topicOwnerId) return
  try {
    await addPointsForTopicComment({ topicOwnerId, actorId })
  } catch (error) {
    console.error('[comments] could not award topic comment points', error)
  }
}

async function notifyAboutComment(userId, comment) {
  try {
    await createCommentNotifications({ userId, commentId: comment._id, content: comment.content })
  } catch (error) {
    console.error('[comments] could not create notification', error)
  }
}

export async function listAllComments(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin access required' })
  try {
    const topics = await Topic.find({}).select('submissions').lean()
    const items = topics.flatMap((topic) =>
      (topic.submissions || []).flatMap((submission) => flattenComments(submission.comments, submission._id)),
    )
    return res.json({ items: await addAuthorBadgeStats(items) })
  } catch (error) {
    return next(error)
  }
}

export async function listSubmissionComments(req, res, next) {
  const { submissionId } = req.params
  if (!mongoose.Types.ObjectId.isValid(submissionId)) return res.status(400).json({ error: 'Invalid submission ID' })
  try {
    const topic = await Topic.findOne({ 'submissions._id': submissionId }).select('submissions').lean()
    const submission = topic?.submissions?.find((item) => String(item._id) === submissionId)
    if (!submission) return res.status(404).json({ error: 'Submission not found' })
    return res.json({ items: await addAuthorBadgeStats(flattenComments(submission.comments, submissionId)) })
  } catch (error) {
    return next(error)
  }
}

export async function createComment(req, res, next) {
  const { submissionId, parentId, content } = req.body || {}

  if (!submissionId || !content?.trim()) return res.status(400).json({ error: 'Submission and comment text are required' })
  if (!mongoose.Types.ObjectId.isValid(submissionId)) return res.status(400).json({ error: 'Invalid submission ID' })
  const normalizedContent = decodeEscapedUnicode(content.trim())
  try {
    const topic = await Topic.findOne({ 'submissions._id': submissionId })
    const submission = topic?.submissions?.id(submissionId)
    if (!topic || !submission) return res.status(404).json({ error: 'Submission not found' })
    if (parentId) {
      const parent = findComment(submission.comments, parentId)
      if (!parent) return res.status(404).json({ error: 'Parent comment not found' })
      parent.subcomments.push({ userId: req.user._id, content: normalizedContent })
      const reply = parent.subcomments[parent.subcomments.length - 1]
      await topic.save()
      await awardTopicCommentPoints(topic.createdBy, req.user._id)
      await notifyAboutComment(req.user._id, reply)
      return res.status(201).json({ comment: { id: String(reply._id), submissionId, userId: String(reply.userId), parentId, content: reply.content, likeCount: 0, createdAt: reply.createdAt, authorBadgeStats: (await getContributionStatsForUsers([req.user._id])).get(String(req.user._id)) } })
    }
    submission.comments.push({ userId: req.user._id, content: normalizedContent })
    const comment = submission.comments[submission.comments.length - 1]
    await topic.save()
    await awardTopicCommentPoints(topic.createdBy, req.user._id)
    await notifyAboutComment(req.user._id, comment)
    return res.status(201).json({ comment: { id: String(comment._id), submissionId, userId: String(comment.userId), content: comment.content, likeCount: 0, createdAt: comment.createdAt, authorBadgeStats: (await getContributionStatsForUsers([req.user._id])).get(String(req.user._id)) } })
  } catch (error) {
    return next(error)
  }
}

export async function toggleCommentLike(req, res, next) {
  const { commentId } = req.params
  if (!mongoose.Types.ObjectId.isValid(commentId)) return res.status(400).json({ error: 'Invalid comment ID' })
  try {
    const topic = await Topic.findOne({
      $or: [
        { 'submissions.comments._id': commentId },
        { 'submissions.comments.subcomments._id': commentId },
      ],
    })
    if (!topic) return res.status(404).json({ error: 'Comment not found' })
    const comment = topic.submissions
      .flatMap((submission) => submission.comments)
      .map((item) => findComment([item], commentId))
      .find(Boolean)
    if (!comment) return res.status(404).json({ error: 'Comment not found' })
    const userId = String(req.user._id)
    const liked = comment.reactions.like.some((id) => String(id) === userId)
    if (liked) comment.reactions.like.pull(req.user._id)
    else comment.reactions.like.push(req.user._id)
    await topic.save()
    if (!liked) {
      try {
        await addPointsForCommentLike({ commentOwnerId: comment.userId, actorId: req.user._id })
      } catch (error) {
        console.error('[comments] could not award comment like points', error)
      }
    }
    return res.json({ commentId, liked: !liked, likeCount: comment.reactions.like.length })
  } catch (error) {
    return next(error)
  }
}


