import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import Topic from '../models/Topic.js'
import Bookmark from '../models/Bookmark.js'
import { getContributionStatsForUsers } from '../services/contributionService.js'

const COOKIE_NAME = 'tb_token'

function getJwtSecret() {
  return process.env.JWT_SECRET || 'dev-secret'
}

function signToken(user) {
  return jwt.sign(
    {
      sub: String(user.id ?? user._id),
      role: user.role ?? 'learner'
    },
    getJwtSecret(),
    { expiresIn: '7d' }
  )
}

export async function register(req, res) {
  const { name, email, password } = req.body
  if (!email || !password || !name) return res.status(400).json({ error: 'Thiếu thông tin cần thiết' })
  const existing = await User.findOne({ email: email.toLowerCase().trim() })
  if (existing) return res.status(409).json({ error: 'Email đã được sử dụng' })
  const passwordHash = await bcrypt.hash(password, 10)
  const user = await User.create({ email: email.toLowerCase().trim(), passwordHash, displayName: name, role: 'learner' })
  // Chỉ trả về displayName, email, role và rank
  const data = { id: String(user._id), displayName: user.displayName, email: user.email, role: user.role, rank: user.rank, status: user.status ?? 'active' }
  const token = signToken(data)
  res.cookie(COOKIE_NAME, token, { httpOnly: true, sameSite: 'lax' })
  res.json({ user: data })
}

export async function login(req, res) {
  const { email, password, remember } = req.body
  if (!email || !password) return res.status(400).json({ error: 'Thiếu thông tin đăng nhập' })
  const user = await User.findOne({ email: email.toLowerCase().trim() })
  if (!user) return res.status(401).json({ error: 'Thông tin đăng nhập không hợp lệ' })
  const ok = user.passwordHash ? await bcrypt.compare(password, user.passwordHash) : false
  if (!ok) return res.status(401).json({ error: 'Thông tin đăng nhập không hợp lệ' })
  const data = { id: String(user._id), displayName: user.displayName, email: user.email, role: user.role, rank: user.rank, status: user.status ?? 'active' }
  const token = signToken(data)
  const cookieOptions = { httpOnly: true, sameSite: 'lax' }
  if (remember) cookieOptions.maxAge = 30 * 24 * 60 * 60 * 1000 // 30 days
  res.cookie(COOKIE_NAME, token, cookieOptions)
  res.json({ user: data })
}

export async function me(req, res) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' })
  const { _id, displayName, email, role, rank } = req.user
  const badgeStats = (await getContributionStatsForUsers([_id])).get(String(_id))
  return res.json({ user: { id: String(_id), displayName, email, role, rank, status: req.user.status ?? 'active', badgeStats } })
}

export async function logout(req, res) {
  res.clearCookie(COOKIE_NAME)
  res.json({ ok: true })
}

export async function forgotPassword(req, res) {
  // Feature not implemented — inform client to show popup
  res.status(501).json({ notImplemented: true, message: 'Quên mật khẩu chưa được triển khai' })
}

export async function googleAuth(req, res) {
  // Placeholder for Google OAuth integration
  res.status(501).json({ notImplemented: true, message: 'Xác thực Google chưa được triển khai' })
}

export async function listUsers(req, res) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin access required' })
  const users = await User.find({}).select('-passwordHash').sort({ createdAt: 1 }).lean()
  const badgeStats = await getContributionStatsForUsers(users.map((user) => user._id))
  return res.json({ users: users.map((user) => serializeUser(user, badgeStats.get(String(user._id)))) })
}

export async function getUserProfile(req, res) {
  const userId = String(req.params.id)
  if (String(req.user?._id) !== userId && req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'You cannot view this profile' })
  }
  const user = await User.findById(userId).select('-passwordHash').lean()
  if (!user) return res.status(404).json({ error: 'User not found' })
  const badgeStats = (await getContributionStatsForUsers([user._id])).get(String(user._id))
  return res.json({ user: serializeUser(user, badgeStats) })
}

export async function getUserStats(req, res) {
  const userId = String(req.params.id)
  if (String(req.user?._id) !== userId && req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'You cannot view these stats' })
  }
  const [topics, bookmarkCount] = await Promise.all([
    Topic.find({}).select('createdBy submissions').lean(),
    Bookmark.countDocuments({ userId }),
  ])
  const ownTopics = topics.filter((topic) => String(topic.createdBy) === userId)
  const ownSubmissions = topics.flatMap((topic) =>
    (topic.submissions || [])
      .filter((submission) => String(submission.userId) === userId)
      .map((submission) => ({ topicId: String(topic._id), submission }))
  )
  let answerCount = 0
  let answerLikeCount = 0
  const countComments = (comments) => {
    for (const comment of comments || []) {
      if (String(comment.userId) === userId) {
        answerCount += 1
        answerLikeCount += comment.reactions?.like?.length || 0
      }
      countComments(comment.subcomments || comment.subComments || comment.comments)
    }
  }
  for (const topic of topics) {
    for (const submission of topic.submissions || []) countComments(submission.comments)
  }
  return res.json({
    joinedTopicCount: new Set(ownSubmissions.map((entry) => entry.topicId)).size,
    submissionCount: ownSubmissions.length,
    createdTopicCount: ownTopics.length,
    bookmarkCount,
    submissionLikeCount: ownSubmissions.reduce((sum, entry) => sum + (entry.submission.reactions?.like?.length || 0), 0),
    answerCount,
    answerLikeCount,
  })
}

export async function updateUserStatus(req, res) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin access required' })
  const status = req.body?.status
  if (!['active', 'locked'].includes(status)) return res.status(400).json({ error: 'Invalid user status' })
  const user = await User.findByIdAndUpdate(req.params.id, { status }, { new: true }).select('-passwordHash')
  if (!user) return res.status(404).json({ error: 'User not found' })
  const badgeStats = (await getContributionStatsForUsers([user._id])).get(String(user._id))
  return res.json({ user: serializeUser(user, badgeStats) })
}

function serializeUser(user, badgeStats = { answerCount: 0, answerLikeCount: 0, level: 'newcomer' }) {
  const data = typeof user.toObject === 'function' ? user.toObject() : user
  return {
    id: String(data._id ?? data.id),
    displayName: data.displayName,
    email: data.email,
    role: data.role ?? 'learner',
    rank: data.rank ?? 0,
    status: data.status ?? 'active',
    badgeStats: badgeStats || { answerCount: 0, answerLikeCount: 0, level: 'newcomer' },
  }
}
export async function changePassword(req, res) {
  const userId = String(req.user._id)
  const { currentPassword, newPassword } = req.body
  if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Thiếu thông tin cần thiết' })
  if (typeof newPassword !== 'string' || newPassword.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' })
  const user = await User.findById(userId)
  if (!user) return res.status(404).json({ error: 'Người dùng không tồn tại' })
  if (!user.passwordHash) return res.status(400).json({ error: 'Không cho phép thay đổi mật khẩu cho tài khoản này' })
  const ok = await bcrypt.compare(currentPassword, user.passwordHash)
  if (!ok) return res.status(401).json({ error: 'Mật khẩu hiện tại không đúng' })
  const newHash = await bcrypt.hash(newPassword, 10)
  user.passwordHash = newHash
  await user.save()
  res.json({ ok: true })
}
