import mongoose from 'mongoose'
import Topic from '../models/Topic.js'
import User from '../models/User.js'
import { addPointsForSubmissionApproved, addPointsForSubmissionLike, addPointsForTopicSubmission, calculateRankLevel } from '../services/rankService.js'
import { createSubmissionLikeNotification } from '../services/notificationService.js'
import { getContributionStatsForUsers } from '../services/contributionService.js'
import { placeholder } from '../utils/placeholder.js'

function isValidResources(resources) {
  if (!Array.isArray(resources)) {
    return true
  }

  return resources.every((resource) => {
    if (!resource || typeof resource !== 'object') {
      return false
    }

    const { type, url } = resource

    if (!['link', 'file'].includes(type)) {
      return false
    }

    return typeof url === 'string' && url.trim().length > 0
  })
}

function validateSubmissionWindow(topic, userId) {
  if (topic.windowHours == null) {
    return { ok: true }
  }

  const participationEntries = Array.isArray(topic.Participation)
    ? topic.Participation
    : []
  const participation = participationEntries.find(
    (entry) => entry.userId && entry.userId.toString() === userId
  )

  if (!participation || !participation.startedAt) {
    return { ok: false, error: 'Bạn cần bắt đầu học chủ đề này' }
  }

  const startedAt = new Date(participation.startedAt)
  if (Number.isNaN(startedAt.getTime())) {
    return { ok: false, error: 'Không xác định được thời điểm bắt đầu học.' }
  }

  const now = new Date()
  const maxSeconds = topic.windowHours * 60 * 60
  const elapsedSeconds = Math.floor((now.getTime() - startedAt.getTime()) / 1000)

  if (elapsedSeconds < 0 || elapsedSeconds > maxSeconds) {
    return { ok: false, error: 'Đã hết thời gian nộp bài cho chủ đề này.' }
  }

  return { ok: true }
}

function countNestedComments(comments) {
  if (!Array.isArray(comments)) {
    return 0
  }

  let total = 0
  for (const comment of comments) {
    total += 1
    const nested = Array.isArray(comment?.comments)
      ? comment.comments
      : Array.isArray(comment?.subComments)
        ? comment.subComments
        : Array.isArray(comment?.subcomments)
          ? comment.subcomments
          : []
    total += countNestedComments(nested)
  }

  return total
}

function isSameDay(left, right) {
  if (!left || !right) {
    return false
  }

  const leftDate = new Date(left)
  const rightDate = new Date(right)

  return leftDate.toDateString() === rightDate.toDateString()
}

async function allowDailyPeek(userId, userRank, topicId) {
  if (!canDailyPeek(userRank)) {
    return { allowed: false }
  }

  if (!topicId) {
    return { allowed: false }
  }

  const user = await User.findById(userId)
    .select('submissionPeekedAt submissionPeekedTopicId')
    .lean()
  if (!user) {
    return { allowed: false }
  }

  const now = new Date()
  const normalizedTopicId = topicId.toString()

  if (user.submissionPeekedAt && isSameDay(user.submissionPeekedAt, now)) {
    if (user.submissionPeekedTopicId?.toString() === normalizedTopicId) {
      return { allowed: true }
    }

    return { allowed: false }
  }

  await User.updateOne(
    { _id: userId },
    {
      $set: {
        submissionPeekedAt: now,
        submissionPeekedTopicId: topicId,
      },
    }
  )

  return { allowed: true }
}

function canPeekAnytime(userRank) {
  return calculateRankLevel(userRank) >= 6
}

function canDailyPeek(userRank) {
  return calculateRankLevel(userRank) === 4
}

function normalizeSubmission(submission) {
  if (!submission) {
    return null
  }

  const commentCount = countNestedComments(submission.comments)
  const { comments, aiFeedback, ...rest } = submission
  return { ...rest, commentCount }
}

async function shouldAutoApproveSubmission(user) {
  if (!user) return false
  if (calculateRankLevel(user.rank) >= 3) return true

  const userId = user._id ?? user.id
  if (!userId) return false

  const badgeStats = (await getContributionStatsForUsers([userId])).get(String(userId))
  return badgeStats?.level === 'expert'
}

export async function createSubmission(req, res, next) {
  const {
    topicId,
    understood,
    notUnderstood,
    isAnonymous = false,
    timeSpentSeconds = 0,
    resources = [],
  } = req.body || {}

  const userId = req.user?.id || req.user?._id
  let shouldAutoApprove = false

  if (!topicId || !understood) {
    return res.status(400).json({ error: 'Vui lòng nhập đủ thông tin bắt buộc.' })
  }

  if (!userId) {
    return res.status(401).json({ error: 'Bạn cần đăng nhập để nộp bài.' })
  }

  if (!mongoose.Types.ObjectId.isValid(topicId)) {
    return res.status(400).json({ error: 'Liên kết chủ đề không hợp lệ.' })
  }

  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return res.status(400).json({ error: 'Thông tin người dùng không hợp lệ.' })
  }

  if (!isValidResources(resources)) {
    return res.status(400).json({ error: 'Tài liệu đính kèm không đúng định dạng.' })
  }

  try {
    shouldAutoApprove = await shouldAutoApproveSubmission(req.user)
    const topic = await Topic.findById(topicId)
      .select('status windowHours submissions Participation createdBy')
      .lean()

    if (!topic) {
      return res.status(404).json({ error: 'Không tìm thấy chủ đề.' })
    }

    const windowValidation = validateSubmissionWindow(topic, userId)
    if (!windowValidation.ok) {
      return res.status(400).json({ error: windowValidation.error })
    }

    const hasSubmitted = Array.isArray(topic.submissions)
      ? topic.submissions.some((submission) =>
          submission.userId && submission.userId.toString() === userId
        )
      : false

    if (hasSubmitted) {
      return res.status(409).json({ error: 'Bạn đã nộp bài cho chủ đề này rồi.' })
    }

    const now = new Date()
    const userObjectId = new mongoose.Types.ObjectId(userId)
    const submission = {
      _id: new mongoose.Types.ObjectId(),
      userId: userObjectId,
      understood,
      notUnderstood,
      isAnonymous: Boolean(isAnonymous),
      timeSpentSeconds: Math.max(0, Number(timeSpentSeconds) || 0),
      status: shouldAutoApprove ? 'Đã duyệt' : 'Chưa duyệt',
      reactions: { like: [], dislike: [] },
      resources,
      comments: [],
      createdAt: now,
      updatedAt: now,
    }

    const updatedTopic = await Topic.findOneAndUpdate(
      { _id: topicId, 'submissions.userId': { $ne: userObjectId } },
      { $push: { submissions: submission } },
      { new: true, projection: { submissions: { $slice: -1 } } }
    ).lean()

    if (!updatedTopic) {
      return res.status(409).json({ error: 'Bạn đã nộp bài cho chủ đề này rồi.' })
    }

    const [createdSubmission] = updatedTopic.submissions || []

    if (shouldAutoApprove) {
      await addPointsForSubmissionApproved({ submissionOwnerId: userObjectId })
    }
    if (topic.createdBy) {
      try {
        await addPointsForTopicSubmission({ topicOwnerId: topic.createdBy, actorId: userObjectId })
      } catch (error) {
        console.error('[submissions] could not award topic submission points', error)
      }
    }

    return res.status(201).json(createdSubmission || submission)
  } catch (error) {
    return next(error)
  }
}

export async function approveSubmission(req, res, next) {
  const { id } = req.params
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin access required' })
  if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ error: 'Invalid submission ID' })

  try {
    const topic = await Topic.findOne({ 'submissions._id': id })
    const submission = topic?.submissions?.id(id)
    if (!topic || !submission) return res.status(404).json({ error: 'Submission not found' })
    const approvedText = String.fromCharCode(272, 227, 32, 100, 117, 121, 7879, 116).toLowerCase()
    const alreadyApproved = ['approved', approvedText].includes(String(submission.status || '').toLowerCase())
    if (!alreadyApproved) {
      submission.status = 'approved'
      submission.updatedAt = new Date()
      await topic.save()
      try {
        await addPointsForSubmissionApproved({ submissionOwnerId: submission.userId })
      } catch (error) {
        console.error('[submissions] could not award approval points', error)
      }
    }
    return res.json({ submission: { ...normalizeSubmission(submission.toObject()), topicId: String(topic._id) } })
  } catch (error) {
    return next(error)
  }
}

export async function listTopicSubmissions(req, res, next) {
  const { topicId } = req.params
  const userId = req.user?.id || req.user?._id

  if (!userId) {
    return res.status(401).json({ error: 'Bạn cần đăng nhập để xem bài nộp.' })
  }

  if (!mongoose.Types.ObjectId.isValid(topicId)) {
    return res.status(400).json({ error: 'Liên kết chủ đề không hợp lệ.' })
  }

  try {
    const topic = await Topic.findById(topicId)
      .select('title status submissions')
      .lean()

    if (!topic) {
      return res.status(404).json({ error: 'Không tìm thấy chủ đề.' })
    }

    const userObjectId = new mongoose.Types.ObjectId(userId)
    const hasSubmitted = Array.isArray(topic.submissions)
      ? topic.submissions.some((submission) =>
          submission.userId && submission.userId.toString() === userId
        )
      : false

    if (req.user.role !== 'admin' && !hasSubmitted) {
      const user = await User.findById(userObjectId).select('rank').lean()
      if (!user) {
        return res.status(404).json({ error: 'Không tìm thấy người dùng.' })
      }

      if (!canPeekAnytime(user.rank)) {
        const peekPermission = await allowDailyPeek(userObjectId, user.rank, topic._id)
        if (!peekPermission.allowed) {
          return res.status(403).json({ error: 'Bạn cần nộp bài trong chủ đề này. Rank 4 có một lượt xem mỗi ngày, Rank 6 xem không giới hạn.', dailyPeekAllowed: canDailyPeek(user.rank) })
        }
      }
    }

    const topicSubmissions = Array.isArray(topic.submissions) ? topic.submissions : []
    const authorIds = [...new Set(topicSubmissions
      .filter((submission) => !submission.isAnonymous && submission.userId)
      .map((submission) => String(submission.userId)))]
    const authors = authorIds.length
      ? await User.find({ _id: { $in: authorIds } }).select('displayName').lean()
      : []
    const authorNames = new Map(authors.map((author) => [String(author._id), author.displayName]))
    const authorBadgeStats = await getContributionStatsForUsers(authorIds)
    const items = topicSubmissions.map((submission) => ({
      ...normalizeSubmission(submission),
      likedByCurrentUser: (submission.reactions?.like || []).some((id) => String(id) === String(userId)),
      ...(submission.isAnonymous ? {} : { authorName: authorNames.get(String(submission.userId)) || 'Người học', authorBadgeStats: authorBadgeStats.get(String(submission.userId)) }),
    }))

    return res.json({
      topicId: topic._id?.toString(),
      topicTitle: topic.title,
      items,
    })
  } catch (error) {
    return next(error)
  }
}

export async function listMySubmissions(req, res, next) {
  const userId = req.user?.id || req.user?._id

  if (!userId) {
    return res.status(401).json({ error: 'Bạn cần đăng nhập để xem bài nộp.' })
  }

  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return res.status(400).json({ error: 'Thông tin người dùng không hợp lệ.' })
  }

  try {
    const userObjectId = new mongoose.Types.ObjectId(userId)
    const results = await Topic.aggregate([
      { $match: { 'submissions.userId': userObjectId } },
      { $unwind: '$submissions' },
      { $match: { 'submissions.userId': userObjectId } },
      {
        $project: {
          topicId: '$_id',
          topicTitle: '$title',
          submission: '$submissions',
        },
      },
      { $sort: { 'submission.createdAt': -1 } },
    ])

    const items = results.map((result) => ({
      topicId: result.topicId?.toString(),
      topicTitle: result.topicTitle,
      submission: normalizeSubmission(result.submission),
    }))

    return res.json({ items })
  } catch (error) {
    return next(error)
  }
}

export async function listAllSubmissions(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin access required' })
  try {
    const topics = await Topic.find({}).select('title submissions').lean()
    const items = topics.flatMap((topic) =>
      (topic.submissions || []).map((submission) => ({
        ...normalizeSubmission(submission),
        topicId: String(topic._id),
        topicTitle: topic.title,
      })),
    )
    return res.json({ items })
  } catch (error) {
    return next(error)
  }
}

export async function getSubmissionById(req, res, next) {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ error: 'Invalid submission ID' })
  try {
    const topic = await Topic.findOne({ 'submissions._id': id }).select('title submissions').lean()
    const submission = topic?.submissions?.find((item) => String(item._id) === id)
    if (!topic || !submission) return res.status(404).json({ error: 'Submission not found' })

    const userId = String(req.user?._id ?? req.user?.id ?? '')
    const ownsSubmission = String(submission.userId) === userId
    const hasSubmittedInTopic = (topic.submissions || []).some((item) => String(item.userId) === userId)
    if (req.user?.role !== 'admin' && !ownsSubmission && !hasSubmittedInTopic) {
      const user = await User.findById(userId).select('rank').lean()
      if (!user) return res.status(404).json({ error: 'User not found' })
      if (!canPeekAnytime(user.rank)) {
        const peekPermission = await allowDailyPeek(userId, user.rank, topic._id)
        if (!peekPermission.allowed) {
          return res.status(403).json({ error: 'Bạn cần nộp bài trong chủ đề này. Rank 4 có một lượt xem mỗi ngày, Rank 6 xem không giới hạn.' })
        }
      }
    }

    const author = submission.isAnonymous ? null : await User.findById(submission.userId).select('displayName').lean()
    return res.json({ item: {
      ...normalizeSubmission(submission),
      topicId: String(topic._id),
      topicTitle: topic.title,
      ...(!submission.isAnonymous ? { authorName: author?.displayName || 'Người học', authorBadgeStats: (await getContributionStatsForUsers([submission.userId])).get(String(submission.userId)) } : {}),
    } })
  } catch (error) {
    return next(error)
  }
}

export async function toggleSubmissionLike(req, res, next) {
  const { id } = req.params
  const userId = String(req.user?._id)
  if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ error: 'Invalid submission ID' })
  try {
    const topic = await Topic.findOne({ 'submissions._id': id })
    const submission = topic?.submissions?.id(id)
    if (!topic || !submission) return res.status(404).json({ error: 'Submission not found' })
    const liked = submission.reactions.like.some((likeId) => String(likeId) === userId)
    if (liked) submission.reactions.like.pull(req.user._id)
    else submission.reactions.like.push(req.user._id)
    await topic.save()
    let pointsResult = null
    if (!liked) {
      try {
        pointsResult = await addPointsForSubmissionLike({ submissionOwnerId: submission.userId, actorId: req.user._id })
      } catch (error) {
        console.error('[submissions] could not award like points', error)
      }
      try {
        await createSubmissionLikeNotification({ userId: req.user._id, submissionId: id, pointsResult })
      } catch (error) {
        console.error('[submissions] could not create like notification', error)
      }
    }
    return res.json({ submissionId: id, liked: !liked, likeCount: submission.reactions.like.length })
  } catch (error) {
    return next(error)
  }
}

export async function peekSubmissions(req, res, next) {
  const { topicId } = req.params
  const userId = String(req.user._id)

  if (!userId) {
    return res.status(401).json({ error: 'Bạn cần đăng nhập để xem bài nộp.' })
  }

  if (!mongoose.Types.ObjectId.isValid(topicId)) {
    return res.status(400).json({ error: 'Liên kết chủ đề không hợp lệ.' })
  }

  try {
    const topic = await Topic.findById(topicId)
      .select('title status submissions')
      .lean()
    if (!topic) {
      return res.status(404).json({ error: 'Không tìm thấy chủ đề.' })
    }

    const user = await User.findById(userId).select('rank').lean()
    if (!user) {
      return res.status(404).json({ error: 'Không tìm thấy người dùng.' })
    }
    
    if (req.user?.role !== 'admin' && !(topic.submissions || []).some((submission) => String(submission.userId) === userId) && !canPeekAnytime(user.rank)) {
      const peekPermission = await allowDailyPeek(userId, user.rank, topicId)
      if (!peekPermission.allowed) {
        return res.status(403).json({ error: 'You need rank 4 or higher and an unused daily peek to view submissions.' })
      }
    }

    const topicSubmissions = Array.isArray(topic.submissions) ? topic.submissions : []
    const authorIds = [...new Set(topicSubmissions
      .filter((submission) => !submission.isAnonymous && submission.userId)
      .map((submission) => String(submission.userId)))]
    const authors = authorIds.length
      ? await User.find({ _id: { $in: authorIds } }).select('displayName').lean()
      : []
    const authorNames = new Map(authors.map((author) => [String(author._id), author.displayName]))
    const authorBadgeStats = await getContributionStatsForUsers(authorIds)
    const items = topicSubmissions.map((submission) => ({
      ...normalizeSubmission(submission),
      likedByCurrentUser: (submission.reactions?.like || []).some((likeId) => String(likeId) === String(userId)),
      ...(submission.isAnonymous ? {} : { authorName: authorNames.get(String(submission.userId)) || 'Learner', authorBadgeStats: authorBadgeStats.get(String(submission.userId)) }),
    }))
      
    return res.json({
      topicId: topic._id?.toString(),
      topicTitle: topic.title,
      items,
    })
  }
    catch (error) {
    return next(error)
  }
}

