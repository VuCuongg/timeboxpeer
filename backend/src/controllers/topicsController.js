import mongoose from 'mongoose'
import { placeholder } from '../utils/placeholder.js'
import Topic from '../models/Topic.js'
import { addPointsForTopicApproved, calculateRankLevel } from '../services/rankService.js'
import { getContributionStatsForUsers } from '../services/contributionService.js'

function withoutAiFeedback(topic) {
  if (!topic) return topic
  const value = typeof topic.toObject === 'function' ? topic.toObject() : topic
  return {
    ...value,
    submissions: Array.isArray(value.submissions)
      ? value.submissions.map(({ aiFeedback, ...submission }) => submission)
      : value.submissions,
  }
}

export async function listTopics(req, res, next) {
  try {
    const topics = await Topic.find({}).sort({ createdAt: -1 }).lean()
    const transformed = topics.map((topic) => {
      const likeCount = topic.reactions?.like?.length || 0
      const dislikeCount = topic.reactions?.dislike?.length || 0
      const submissionCount = topic.submissions?.length || 0
      const participationCount = topic.Participation?.length || 0
      const hasParticipated = req.user
        ? topic.Participation?.some((item) => String(item.userId) === String(req.user._id))
        : false
      return {
        ...withoutAiFeedback(topic),
        id: String(topic._id),
        createdBy: topic.createdBy ? String(topic.createdBy) : '',
        status: normalizeTopicStatus(topic.status),
        likeCount,
        dislikeCount,
        submissionCount,
        participationCount,
        hasParticipated,
      }
    })

    const { status, category, query } = req.query
    const filtered = transformed.filter((topic) => {
      if (status && status !== 'all' && topic.status !== status) return false
      if (category && category !== 'all' && topic.category !== category) return false
      if (query) {
        const search = String(query).trim().toLowerCase()
        if (search && ![topic.title, topic.description, topic.category].some((value) => String(value || '').toLowerCase().includes(search))) return false
      }
      return true
    })
    return res.json(filtered)
  } catch (error) {
    return next(error)
  }
}

function normalizeTopicStatus(value) {
  const status = String(value || '').toLowerCase()
  if (status === 'open' || status === 'approved' || status.includes(String.fromCharCode(7903))) return 'open'
  if (status === 'closed' || status === 'completed' || status.includes(String.fromCharCode(227))) return 'closed'
  if (status === 'rejected' || status.includes(String.fromCharCode(7889))) return 'rejected'
  return 'pending'
}
export async function createTopic(req, res) {
  const user_id = String(req.user._id)
  const rank = req.user.rank
  const { title, description, category, tags, resources, proposalReason, prerequisites, windowHours } = req.body || {}
  if (!title || !description || !category || !proposalReason) {
    return res.status(400).json({ error: 'Thiếu thông tin bắt buộc' })
  }
  
  const newTopic = new Topic({
    title,
    description,
    category,
    tags,
    resources,
    proposalReason,
    prerequisites,
    windowHours,
    createdBy: req.user._id,
  })
  const rankAllowsAutoApproval = calculateRankLevel(rank) >= 8
  const badgeStats = rankAllowsAutoApproval
    ? null
    : (await getContributionStatsForUsers([req.user._id])).get(user_id)
  const shouldAutoApprove = rankAllowsAutoApproval || badgeStats?.level === 'expert'
  if (shouldAutoApprove) {
    newTopic.status = 'Đang mở'
    newTopic.approvedBy = req.user._id
    newTopic.approvedAt = new Date()
  }

  newTopic.save().then(async (topic) => {
    if (shouldAutoApprove) {
      try {
        await addPointsForTopicApproved({ topicOwnerId: req.user._id })
      } catch (error) {
        console.error('[topics] could not award approval points', error)
      }
    }
    res.status(201).json(topic)
  }).catch(err => {
    res.status(500).json({ error: 'L??-i server' })
  })
}

export async function getTopic(req, res, next) {
  const { id } = req.params

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'ID không hợp lệ' })
  }

  try {
    const topic = await Topic.findById(id)
    if (!topic) {
      return res.status(404).json({ error: 'Topic không tồn tại' })
    }

    return res.json(withoutAiFeedback(topic))
  } catch (error) {
    return next(error)
  }
}

export async function startTopicLearning(req, res, next) {
  const { id } = req.params
  const userId = req.user?._id
  if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ error: 'Invalid topic ID' })
  if (!userId) return res.status(401).json({ error: 'Login is required to start learning.' })

  try {
    const topic = await Topic.findById(id).select('status Participation').lean()
    if (!topic) return res.status(404).json({ error: 'Topic not found.' })
    if (normalizeTopicStatus(topic.status) !== 'open') {
      return res.status(400).json({ error: 'This topic is not open for learning.' })
    }

    const userObjectId = new mongoose.Types.ObjectId(userId)
    let participation = (topic.Participation || []).find((entry) => String(entry.userId) === String(userObjectId))
    if (!participation) {
      const startedAt = new Date()
      await Topic.updateOne(
        { _id: id, status: topic.status, 'Participation.userId': { $ne: userObjectId } },
        { $push: { Participation: { userId: userObjectId, startedAt } } }
      )
      const updatedTopic = await Topic.findById(id).select('Participation').lean()
      participation = (updatedTopic?.Participation || []).find((entry) => String(entry.userId) === String(userObjectId))
    }

    if (!participation?.startedAt) {
      return res.status(409).json({ error: 'Could not record the learning start. Please reopen the topic and try again.' })
    }
    return res.json({ topicId: String(id), startedAt: participation.startedAt })
  } catch (error) {
    return next(error)
  }
}

export async function updateTopic(req, res, next) {
  const { id } = req.params
  const { title, description, category, tags, resources, prerequisites, proposalReason, windowHours } = req.body || {}
  if (!title || !description || !category) {
    return res.status(400).json({ error: 'Title, description, and category are required' })
  }
  if (windowHours !== undefined && (!Number.isFinite(Number(windowHours)) || Number(windowHours) < 1)) {
    return res.status(400).json({ error: 'Window hours must be a positive number' })
  }
  try {
    const topic = await Topic.findById(id)
    if (!topic) return res.status(404).json({ error: 'Topic not found' })
    if (req.user.role !== 'admin' && String(topic.createdBy) !== String(req.user._id)) {
      return res.status(403).json({ error: 'You cannot edit this topic' })
    }
    topic.title = String(title).trim()
    topic.description = String(description).trim()
    topic.category = String(category).trim()
    if (tags !== undefined) topic.tags = Array.isArray(tags) ? tags : []
    if (resources !== undefined) topic.resources = Array.isArray(resources) ? resources : []
    if (prerequisites !== undefined) topic.prerequisites = String(prerequisites)
    if (proposalReason !== undefined) topic.proposalReason = String(proposalReason)
    if (windowHours !== undefined) topic.windowHours = Number(windowHours)
    await topic.save()
    return res.json(topic)
  } catch (error) {
    return next(error)
  }
}

export async function approveTopic(req, res, next) {
  const { id } = req.params
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' })
  }
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid topic ID' })
  }

  try {
    const topic = await Topic.findById(id)
    if (!topic) {
      return res.status(404).json({ error: 'Topic not found' })
    }
    if (normalizeTopicStatus(topic.status) !== 'pending') {
      return res.status(400).json({ error: 'Only pending topics can be approved' })
    }

    topic.status = 'open'
    topic.approvedBy = req.user._id
    topic.approvedAt = new Date()
    const updated = await topic.save()

    try {
      await addPointsForTopicApproved({ topicOwnerId: updated.createdBy })
    } catch (error) {
      console.error('[topics] could not award approval points', error)
    }

    return res.json(updated)
  } catch (error) {
    return next(error)
  }
}
export function rejectTopic(req, res) {
  const { id } = req.params
  const userId = String(req.user._id)
  const role = req.user.role
  if (role !== 'admin')
    return res.status(403).json({ error: 'Chỉ admin mới có quyền từ chối topic' })
  const { rejectionReason } = req.body || {}
  if (!rejectionReason) {
    return res.status(400).json({ error: 'Thiếu lý do từ chối' })
  }
  Topic.findById(id).then(topic => {
    if (!topic) return res.status(404).json({ error: 'Topic không tồn tại' })
    if (normalizeTopicStatus(topic.status) !== 'pending') {
      return res.status(400).json({ error: 'Chỉ có thể từ chối các topic đang chờ duyệt' })
    }
    topic.status = 'Bị từ chối'
    topic.rejectionReason = rejectionReason
    topic.approvedBy = userId
    topic.approvedAt = new Date()
    return topic.save()
  }).then(updated => {
    res.json(updated)
  }).catch(err => {
    res.status(500).json({ error: 'Lỗi server' })
  })
}

export async function resubmitTopic(req, res, next) {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ error: 'Invalid topic ID' })

  try {
    const topic = await Topic.findById(id)
    if (!topic) return res.status(404).json({ error: 'Topic not found' })
    if (String(topic.createdBy) !== String(req.user._id)) {
      return res.status(403).json({ error: 'Only the topic owner can resubmit it' })
    }
    if (normalizeTopicStatus(topic.status) !== 'rejected') {
      return res.status(400).json({ error: 'Only rejected topics can be resubmitted' })
    }

    const { title, description, category, tags, resources, proposalReason, windowHours } = req.body || {}
    if (!title || !description || !category || !proposalReason) {
      return res.status(400).json({ error: 'Required topic fields are missing' })
    }
    topic.title = title
    topic.description = description
    topic.category = category
    topic.tags = tags ?? []
    topic.resources = resources ?? []
    topic.proposalReason = proposalReason
    if (windowHours) topic.windowHours = windowHours
    topic.status = 'pending'
    topic.rejectionReason = undefined
    topic.updatedAt = new Date()
    await topic.save()
    return res.json(topic)
  } catch (error) {
    return next(error)
  }
}
export async function markTopicCompleted(req, res, next) {
  const { id } = req.params
  try {
    const topic = await Topic.findById(id)
    if (!topic) return res.status(404).json({ error: 'Topic not found' })
    if (req.user.role !== 'admin' && String(topic.createdBy) !== String(req.user._id)) {
      return res.status(403).json({ error: 'You cannot close this topic' })
    }
    if (normalizeTopicStatus(topic.status) !== 'open') {
      return res.status(400).json({ error: 'Only open topics can be closed' })
    }
    topic.status = 'completed'
    topic.completedAt = new Date()
    await topic.save()
    return res.json(topic)
  } catch (error) {
    return next(error)
  }
}

