import mongoose from 'mongoose'
import Draft from '../models/Draft.js'

export async function getDraft(req, res) {
  const { topicId } = req.params
  if (!mongoose.Types.ObjectId.isValid(topicId)) return res.status(400).json({ error: 'Invalid topic ID' })
  const draft = await Draft.findOne({ userId: req.user._id, topicId }).lean()
  return res.json({ draft })
}

export async function saveDraft(req, res) {
  const { topicId } = req.params
  if (!mongoose.Types.ObjectId.isValid(topicId)) return res.status(400).json({ error: 'Invalid topic ID' })
  const { understood = '', notUnderstood = '', isAnonymous = false, timeSpentSeconds = 0 } = req.body || {}
  const draft = await Draft.findOneAndUpdate(
    { userId: req.user._id, topicId },
    { $set: { understood, notUnderstood, isAnonymous: Boolean(isAnonymous), timeSpentSeconds: Number(timeSpentSeconds) || 0 } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  ).lean()
  return res.json({ draft })
}
