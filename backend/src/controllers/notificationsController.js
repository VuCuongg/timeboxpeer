import Notification from '../models/Notification.js'

function toNotification(row) {
  return {
    id: String(row._id),
    type: row.type,
    title: row.title,
    description: row.content || '',
    actionLabel: 'View',
    actionTo: row.target?.submissionId
      ? `/topics/${row.target.topicId}/peer/${row.target.submissionId}`
      : row.target?.topicId
        ? `/topics/${row.target.topicId}`
        : '/notifications',
    read: Boolean(row.isRead),
    createdAt: row.createdAt,
  }
}

export async function listNotifications(req, res) {
  const rows = await Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean()
  return res.json({ items: rows.map(toNotification) })
}

export async function getNotification(req, res) {
  const row = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user._id },
    { $set: { isRead: true } },
    { new: true },
  ).lean()
  if (!row) return res.status(404).json({ error: 'Notification not found' })
  return res.json({ notification: toNotification(row) })
}

export async function markAllNotificationsRead(req, res) {
  await Notification.updateMany({ userId: req.user._id, isRead: false }, { $set: { isRead: true } })
  return res.json({ ok: true })
}
