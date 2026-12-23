import mongoose from 'mongoose'
import Topic from '../models/Topic.js'
import { AiFeedbackError, generateFeedback } from '../services/aiFeedbackService.js'

// Giới hạn đơn giản trong bộ nhớ (mất khi khởi động lại server - đủ cho đồ án).
const DAILY_LIMIT = 5
const usage = new Map() // userId -> { day, count }

function takeQuota(userId) {
  const day = new Date().toDateString()
  const entry = usage.get(userId)
  if (!entry || entry.day !== day) {
    usage.set(userId, { day, count: 1 })
    return true
  }
  if (entry.count >= DAILY_LIMIT) return false
  entry.count += 1
  return true
}

// POST /api/submissions/:id/ai-feedback
// Chỉ chủ bài nộp mới được gọi. Kết quả được lưu lại nên mỗi bài chỉ tốn một lần gọi AI.
export async function requestAiFeedback(req, res, next) {
  const { id } = req.params
  const userId = req.user?._id || req.user?.id
  if (!userId) return res.status(401).json({ error: 'Bạn cần đăng nhập để nhận phản hồi AI.' })
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'ID bài nộp không hợp lệ.' })
  }

  try {
    const submissionObjectId = new mongoose.Types.ObjectId(id)
    // Chỉ lấy đúng bài nộp cần thiết, không tải toàn bộ comment của chủ đề.
    const topic = await Topic.findOne({ 'submissions._id': submissionObjectId })
      .select({
        title: 1,
        description: 1,
        prerequisites: 1,
        submissions: { $elemMatch: { _id: submissionObjectId } },
      })
      .lean()
    const submission = topic?.submissions?.[0]
    if (!topic || !submission) return res.status(404).json({ error: 'Không tìm thấy bài nộp.' })

    if (String(submission.userId) !== String(userId)) {
      return res.status(403).json({ error: 'Chỉ tác giả mới xem được phản hồi AI của bài này.' })
    }

    const provider = (process.env.AI_PROVIDER || 'mock').toLowerCase()
    const activeModel = provider === 'gemini'
      ? (process.env.GEMINI_MODEL || 'gemini-3.8-flash')
      : 'mock'
    if (
      submission.aiFeedback?.provider === provider
      && submission.aiFeedback?.model === activeModel
    ) {
      let cachedFeedback = submission.aiFeedback
      if (
        provider === 'mock'
        && cachedFeedback.answers?.some((item) => item.answer?.includes('AI_PROVIDER=gemini'))
      ) {
        cachedFeedback = {
          ...cachedFeedback,
          answers: cachedFeedback.answers.filter((item) => !item.answer?.includes('AI_PROVIDER=gemini')),
        }
        await Topic.updateOne(
          { 'submissions._id': submissionObjectId },
          { $set: { 'submissions.$.aiFeedback': cachedFeedback } },
        )
      }
      return res.json({ feedback: cachedFeedback, cached: true })
    }

    if (!takeQuota(String(userId))) {
      return res.status(429).json({ error: `Bạn đã dùng hết ${DAILY_LIMIT} lượt phản hồi AI hôm nay.` })
    }

    const feedback = await generateFeedback({ topic, submission })
    await Topic.updateOne(
      { 'submissions._id': submissionObjectId },
      { $set: { 'submissions.$.aiFeedback': feedback } },
    )
    return res.status(201).json({ feedback, cached: false })
  } catch (error) {
    if (error instanceof AiFeedbackError) {
      return res.status(error.status).json({ error: error.message })
    }
    return next(error)
  }
}
