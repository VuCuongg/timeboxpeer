

import type { AiFeedback, BadgeLevel, BadgeStats, Comment, CommunityInsight, Deadline, Notification, ProfileStats, ResourceFile, Submission, Topic, TopicFilters, User } from '@/types/domain'
import { getRankInfo } from '@/utils/ranks'

type Row = Record<string, any>
type TopicProposalPayload = Partial<Topic> & { resourceFiles?: File[] }
export type LearningDraft = {
  understood: string
  notUnderstood: string
  isAnonymous: boolean
  timeSpentSeconds: number
  updatedAt?: string
}

const userCache = new Map<string, User>()
const topicCache = new Map<string, Topic>()
const submissionCache = new Map<string, Submission>()

const anonymousUser: User = {
  id: 'anonymous',
  name: 'Người học ẩn danh',
  email: '',
  role: 'learner',
  status: 'active',
  interests: [],
  joinedTopicIds: [],
  submissionIds: [],
  createdTopicIds: [],
  badgeStats: { answerCount: 0, answerLikeCount: 0, level: 'newcomer' },
}

async function mongoRequest<T = Row>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || `API request failed (${res.status})`)
  return json as T
}

function sizeToReadable(size?: number | null) {
  if (!size) return undefined
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))}KB`
  return `${(size / 1024 / 1024).toFixed(1)}MB`
}

function toResource(row: Row): ResourceFile {
  return {
    id: String(row.id),
    name: String(row.name),
    type: row.type ?? 'link',
    url: row.url || row.storage_path || '#',
    size: typeof row.size_bytes === 'number' ? sizeToReadable(row.size_bytes) : row.size,
  }
}

function fileKind(file: File): ResourceFile['type'] {
  const name = file.name.toLowerCase()
  if (file.type.startsWith('image/')) return 'image'
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf'
  if (file.type === 'text/markdown' || name.endsWith('.md')) return 'markdown'
  if (file.type === 'text/plain' || name.endsWith('.txt')) return 'txt'
  if (name.endsWith('.docx')) return 'docx'
  return 'link'
}

function isAllowedSubmissionFile(file: File) {
  const allowed = ['pdf', 'image', 'markdown', 'txt', 'docx']
  return allowed.includes(fileKind(file)) && file.size <= 20 * 1024 * 1024
}

function toBadgeLevel(value?: string): BadgeLevel {
  if (value === 'helper' || value === 'mentor' || value === 'expert') return value
  return 'newcomer'
}

function toBadgeStats(row: Row): BadgeStats {
  return {
    answerCount: Number(row.answerCount ?? row.answer_count ?? 0),
    answerLikeCount: Number(row.answerLikeCount ?? row.answer_like_count ?? 0),
    level: toBadgeLevel(row.level ?? row.badge_level),
  }
}

function toUser(profile: Row, reputation?: Row | null, interests: string[] = []): User {
  const rankInfo = getRankInfo(Number(profile.rankPoints ?? profile.rank ?? 0))
  const user: User = {
    id: String(profile.id),
    name: String(profile.display_name ?? profile.displayName ?? profile.name ?? 'Người học'),
    email: String(profile.email ?? ''),
    role: profile.role === 'admin' ? 'admin' : 'learner',
    status: profile.status === 'locked' ? 'locked' : 'active',
    rankPoints: rankInfo.points,
    rankLevel: rankInfo.level,
    rankTitle: rankInfo.title,
    rankProgress: rankInfo.progress,
    pointsToNextRank: rankInfo.pointsToNext,
    nextRankTitle: rankInfo.nextTitle,
    interests,
    joinedTopicIds: [],
    submissionIds: [],
    createdTopicIds: [],
    badgeStats: {
      answerCount: Number(reputation?.answer_count ?? profile.answer_count ?? profile.badgeStats?.answerCount ?? 0),
      answerLikeCount: Number(reputation?.answer_like_count ?? profile.answer_like_count ?? profile.badgeStats?.answerLikeCount ?? 0),
      level: toBadgeLevel(reputation?.badge_level ?? profile.badge_level ?? profile.badgeStats?.level),
    },
  }
  userCache.set(user.id, user)
  return user
}

function toWindowLabel(topic: Row) {
  if (topic.status === 'pending') return `Chờ duyệt - window ${Math.round(Number(topic.window_hours ?? topic.windowHours ?? 48) / 24)} ngày`
  if (topic.status === 'rejected') return 'Đã từ chối'
  const end = topic.window_end_at ?? topic.closes_at ?? topic.closesAt
  if (!end) return `${topic.window_hours ?? topic.windowHours ?? 48} giờ`
  const diff = new Date(end).getTime() - Date.now()
  if (diff <= 0) return 'Đã hết hạn'
  const hours = Math.floor(diff / 1000 / 60 / 60)
  const minutes = Math.floor((diff / 1000 / 60) % 60)
  if (hours >= 24) return `Còn ${Math.floor(hours / 24)} ngày ${hours % 24} giờ`
  return `Còn ${hours} giờ ${minutes} phút`
}

function toTopicStatus(value: unknown): Topic['status'] {
  const status = String(value ?? '').toLowerCase()
  if (status === 'open' || status === 'approved' || status.includes(String.fromCharCode(7903))) return 'open'
  if (status === 'closed' || status === 'completed' || status.includes(String.fromCharCode(227))) return 'closed'
  if (status === 'rejected' || status.includes(String.fromCharCode(7889))) return 'rejected'
  return 'pending'
}
function toTopic(row: Row, resources: ResourceFile[] = []): Topic {
  const id = String(row.id ?? row._id)
  const status = toTopicStatus(row.status)
  const windowHours = Number(row.window_hours ?? row.windowHours ?? 48)
  const rawClosesAt = row.closes_at ?? row.window_end_at ?? row.closesAt
  const closesAt = rawClosesAt ?? (row.created_at || row.createdAt ? new Date(new Date(row.created_at ?? row.createdAt).getTime() + windowHours * 60 * 60 * 1000).toISOString() : undefined)
  const isExpiredOpenTopic = status === 'open' && Boolean(closesAt) && new Date(closesAt).getTime() <= Date.now()
  const topicResources = resources.length
    ? resources
    : (Array.isArray(row.resources) ? row.resources : []).map((resource: Row, index: number) => ({
        id: String(resource.id ?? `${id}-resource-${index}`),
        name: String(resource.name ?? resource.label ?? 'Tài liệu'),
        type: resource.type === 'link' ? 'link' : 'pdf',
        url: String(resource.url ?? '#'),
      } satisfies ResourceFile))
  const topic: Topic = {
    id,
    title: String(row.title),
    description: String(row.description ?? ''),
    category: String(row.category ?? ''),
    tags: Array.isArray(row.tags) ? row.tags : [],
    prerequisites: String(row.prerequisites ?? ''),
    resources: topicResources,
    status,
    createdBy: String(row.created_by ?? row.createdBy ?? ''),
    proposedBy: String(row.proposed_by ?? row.proposedBy ?? row.created_by ?? row.createdBy ?? ''),
    proposedByName: row.proposed_by_name ?? row.proposedByName ?? undefined,
    proposedByEmail: row.proposed_by_email ?? row.proposedByEmail ?? undefined,
    approvedBy: row.approved_by ?? row.approvedBy ?? undefined,
    approvedByName: row.approved_by_name ?? row.approvedByName ?? undefined,
    rejectionReason: row.rejection_reason ?? row.rejectionReason ?? undefined,
    revisionSuggestions: row.revision_suggestions ?? row.revisionSuggestions ?? [],
    proposalReason: row.proposal_reason ?? row.proposalReason ?? undefined,
    updatedAt: row.updated_at ?? row.updatedAt ?? undefined,
    submittedAt: row.submitted_at ?? row.submittedAt ?? undefined,
    reviewedAt: row.reviewed_at ?? row.reviewedAt ?? undefined,
    reviewedBy: row.reviewed_by ?? row.reviewedBy ?? undefined,
    reviewedByName: row.reviewed_by_name ?? row.reviewedByName ?? undefined,
    reviewedByEmail: row.reviewed_by_email ?? row.reviewedByEmail ?? undefined,
    rejectedAt: row.rejected_at ?? row.rejectedAt ?? undefined,
    resubmittedAt: row.resubmitted_at ?? row.resubmittedAt ?? undefined,
    commentCount: Number(row.comment_count ?? row.commentCount ?? 0),
    userSubmissionStatus: row.userSubmissionStatus ?? 'not_started',
    canEditProposal: status === 'pending' || status === 'rejected',
    canStartLearning: status === 'open' && !isExpiredOpenTopic,
    canResubmit: status === 'rejected',
    windowHours,
    windowLabel: toWindowLabel({ ...row, status }),
    submissionCount: Number(row.submission_count ?? row.submissionCount ?? row.submissions?.length ?? 0),
    likeCount: Number(row.like_count ?? row.likeCount ?? row.reactions?.like?.length ?? 0),
    createdAt: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
    closesAt,
  }
  topicCache.set(topic.id, topic)
  return topic
}
function toSubmission(row: Row): Submission {
  const id = String(row.id ?? row._id)
  const userId = String(row.user_id ?? row.userId ?? `anonymous-${id}`)
  const understood = String(row.understood ?? '')
  const rawFiles = row.submission_files ?? row.resources ?? row.files ?? []
  const files = Array.isArray(rawFiles)
    ? rawFiles.map((file: Row, index: number) => toResource({
        id: file.id ?? file._id ?? `${id}-file-${index}`,
        name: file.name ?? file.label ?? 'File',
        type: file.type === 'link' ? 'link' : file.type ?? 'pdf',
        url: file.url ?? '#',
        size_bytes: file.size_bytes,
        size: file.size,
      }))
    : []
  const submission: Submission = {
    id,
    topicId: String(row.topic_id ?? row.topicId ?? ''),
    userId,
    isAnonymous: Boolean(row.is_anonymous ?? row.isAnonymous),
    authorName: row.authorName ?? row.author_name ?? undefined,
    authorBadgeStats: row.authorBadgeStats ? toBadgeStats(row.authorBadgeStats) : undefined,
    submissionStatus: ['approved', String.fromCharCode(272, 227, 32, 100, 117, 121, 7879, 116).toLowerCase()].includes(String(row.status ?? '').toLowerCase()) ? 'approved' : 'pending',
    understood,
    notUnderstood: String(row.not_understood ?? row.notUnderstood ?? ''),
    files,
    wordCount: Number(row.word_count ?? row.wordCount ?? understood.split(/\s+/).filter(Boolean).length),
    timeSpentMinutes: Math.round(Number(row.time_spent_seconds ?? row.timeSpentSeconds ?? (row.timeSpentMinutes || 0) * 60) / 60),
    likeCount: Number(row.like_count ?? row.likeCount ?? row.reactions?.like?.length ?? 0),
    likedByCurrentUser: Boolean(row.likedByCurrentUser),
    commentCount: Number(row.comment_count ?? row.commentCount ?? 0),
    isLocked: Boolean(row.is_locked ?? row.isLocked ?? true),
    createdAt: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
    saved: Boolean(row.saved),
  }
  submissionCache.set(submission.id, submission)
  return submission
}
function toNotification(row: Row): Notification {
  return {
    id: String(row.id ?? row._id),
    type: row.type,
    title: String(row.title ?? ''),
    description: String(row.description ?? row.content ?? ''),
    actionLabel: String(row.action_label ?? row.actionLabel ?? 'View'),
    actionTo: String(row.action_to ?? row.actionTo ?? '/notifications'),
    read: Boolean(row.read ?? row.isRead),
    createdAt: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
  }
}
function dedupeNotifications(notifications: Notification[]) {
  const seen = new Set<string>()
  return notifications.filter((notification) => {
    if (seen.has(notification.id)) return false
    seen.add(notification.id)
    return true
  })
}

function toComment(row: Row): Comment {
  const userId = String(row.user_id ?? row.userId ?? row.createdBy ?? '')
  return {
    id: String(row.id ?? row._id),
    submissionId: String(row.submission_id ?? row.submissionId ?? ''),
    userId,
    authorBadgeStats: row.authorBadgeStats ? toBadgeStats(row.authorBadgeStats) : undefined,
    parentId: row.parent_id ?? row.parentId ?? undefined,
    content: String(row.content ?? ''),
    likeCount: Number(row.like_count ?? row.likeCount ?? row.reactions?.like?.length ?? 0),
    createdAt: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
  }
}
export const authService = {
  getSessionUser: async (): Promise<User | null> => {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'include' })
      if (!res.ok) return null
      const json = await res.json()
      return json.user ? toUser(json.user) : null
    } catch {
      return null
    }
  },

  login: async (email: string, password = 'timeboxed', remember = false) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, remember }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.user) throw new Error(json.error || 'Login failed')
    return { user: toUser(json.user) }
  },

  changePassword: async (currentPassword: string, newPassword: string) => {
    await mongoRequest<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    })
  },

  register: async (name: string, email: string, password = 'timeboxed') => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.user) throw new Error(json.error || 'Register failed')
    return { user: toUser(json.user) }
  },

  forgotPassword: async (email: string) => {
    const res = await fetch('/api/auth/forgot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok && res.status !== 501) throw new Error(json.error || 'Password reset failed')
    return { email, sent: Boolean(json.sent) }
  },

  logout: async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
  },

  loginWithGoogle: async () => {
    window.alert('Đăng nhập bằng Google chưa được phát triển')
    return null
  },
}
export const topicService = {
  getTopics: async (filters: TopicFilters = {}) => {
    const query = new URLSearchParams()
    if (filters.status && filters.status !== 'all') query.set('status', filters.status)
    if (filters.category && filters.category !== 'all') query.set('category', filters.category)
    if (filters.query?.trim()) query.set('query', filters.query.trim())
    const queryString = query.toString()
    const rows = await mongoRequest<Row[]>(queryString ? `/api/topics?${queryString}` : '/api/topics')
    return rows.map((row) => toTopic(row))
  },

  getTopicById: async (id: string) => {
    const row = await mongoRequest<Row>(`/api/topics/${encodeURIComponent(id)}`)
    return toTopic(row)
  },

  startLearning: async (id: string) => {
    return mongoRequest<{ topicId: string; startedAt: string }>(`/api/topics/${encodeURIComponent(id)}/start`, {
      method: 'POST',
    })
  },

  createProposal: async (payload: TopicProposalPayload) => {
    const uploadedResources = await uploadMongoFiles(payload.resourceFiles ?? [])
    const resources = [
      ...(payload.resources ?? []).map((resource) => ({
        type: resource.type === 'link' ? 'link' : 'file',
        label: resource.name,
        url: resource.url,
      })),
      ...uploadedResources,
    ]
    const row = await mongoRequest<Row>('/api/topics', {
      method: 'POST',
      body: JSON.stringify({ ...payload, resources }),
    })
    return toTopic(row)
  },

  updateTopic: async (id: string, payload: Partial<Topic>) => {
    const row = await mongoRequest<Row>('/api/topics/' + encodeURIComponent(id), {
      method: 'PATCH',
      body: JSON.stringify({
        title: payload.title,
        description: payload.description,
        category: payload.category,
        tags: payload.tags,
        windowHours: payload.windowHours,
        prerequisites: payload.prerequisites,
        proposalReason: payload.proposalReason,
        resources: (payload.resources ?? []).map((resource) => ({
          type: resource.type === 'link' ? 'link' : 'file',
          label: resource.name,
          url: resource.url,
        })),
      }),
    })
    return toTopic(row)
  },

  closeTopic: async (id: string, reason: string) => {
    const row = await mongoRequest<Row>(`/api/topics/${encodeURIComponent(id)}/mark-completed`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    })
    return toTopic(row)
  },

  approveTopic: async (id: string) => {
    const row = await mongoRequest<Row>(`/api/topics/${encodeURIComponent(id)}/approve`, { method: 'POST' })
    return toTopic(row)
  },

  rejectTopic: async (id: string, payload: { rejectionReason: string; revisionSuggestions: string[] }) => {
    const row = await mongoRequest<Row>(`/api/topics/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    return toTopic(row)
  },

  resubmitProposal: async (id: string, payload: TopicProposalPayload) => {
    const uploadedResources = await uploadMongoFiles(payload.resourceFiles ?? [])
    const resources = [
      ...(payload.resources ?? []).map((resource) => ({
        type: resource.type === 'link' ? 'link' : 'file',
        label: resource.name,
        url: resource.url,
      })),
      ...uploadedResources,
    ]
    const row = await mongoRequest<Row>(`/api/topics/${encodeURIComponent(id)}/resubmit`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, resources }),
    })
    return toTopic(row)
  },
}
async function uploadMongoFiles(files: File[]) {
  if (files.length > 10) throw new Error('TOO_MANY_FILES')
  if (files.some((file) => !isAllowedSubmissionFile(file))) throw new Error('INVALID_FILE')
  const resources = []
  for (const file of files) {
    const form = new FormData()
    form.append('file', file)
    const response = await fetch('/api/topics/uploads', { method: 'POST', credentials: 'include', body: form })
    const json = await response.json().catch(() => ({}))
    if (!response.ok || !json.url) throw new Error(json.error || 'FILE_UPLOAD_FAILED')
    resources.push({ type: 'file', label: file.name, url: json.url })
  }
  return resources
}

export const draftService = {
  getDraft: async (topicId: string): Promise<LearningDraft | null> => {
    const json = await mongoRequest<{ draft: Row | null }>(`/api/drafts/${encodeURIComponent(topicId)}`)
    if (!json.draft) return null
    return {
      understood: String(json.draft.understood ?? ''),
      notUnderstood: String(json.draft.notUnderstood ?? ''),
      isAnonymous: Boolean(json.draft.isAnonymous),
      timeSpentSeconds: Number(json.draft.timeSpentSeconds ?? 0),
      updatedAt: json.draft.updatedAt,
    }
  },

  saveDraft: async (topicId: string, draft: LearningDraft) => {
    const json = await mongoRequest<{ draft: Row }>(`/api/drafts/${encodeURIComponent(topicId)}`, {
      method: 'PUT',
      body: JSON.stringify(draft),
    })
    return {
      understood: String(json.draft.understood ?? ''),
      notUnderstood: String(json.draft.notUnderstood ?? ''),
      isAnonymous: Boolean(json.draft.isAnonymous),
      timeSpentSeconds: Number(json.draft.timeSpentSeconds ?? 0),
      updatedAt: json.draft.updatedAt,
    } satisfies LearningDraft
  },
}

export const submissionService = {
  getSubmissions: async () => {
    const json = await mongoRequest<{ items: Row[] }>('/api/submissions')
    return (json.items ?? []).map((row) => toSubmission(row))
  },

  getSubmissionsByTopic: async (topicId: string) => {
    const json = await mongoRequest<{ items: Row[] }>(`/api/submissions/topic/${encodeURIComponent(topicId)}`)
    return (json.items ?? []).map((row) => toSubmission({ ...row, topicId }))
  },

  getSubmission: async (id: string) => {
    const json = await mongoRequest<{ item: Row }>(`/api/submissions/${encodeURIComponent(id)}`)
    return json.item ? toSubmission(json.item) : null
  },

  peekSubmissions: async (topicId: string) => {
    const json = await mongoRequest<{ items: Row[] }>('/api/submissions/peek/' + encodeURIComponent(topicId), { method: 'POST' })
    return (json.items ?? []).map((row) => toSubmission({ ...row, topicId }))
  },

  getMySubmission: async (topicId: string) => {
    const json = await mongoRequest<{ items: Array<Row & { submission?: Row }> }>('/api/submissions/mine')
    const item = (json.items ?? []).find((entry) => String(entry.topicId) === topicId)
    return item ? toSubmission({ ...(item.submission ?? item), topicId }) : null
  },

  approve: async (id: string) => {
    const json = await mongoRequest<{ submission: Row }>('/api/submissions/' + encodeURIComponent(id) + '/approve', { method: 'PATCH' })
    return toSubmission(json.submission)
  },

  submit: async (topicId: string, payload: { understood: string; notUnderstood: string; isAnonymous: boolean; timeSpentSeconds?: number; files?: File[] }) => {
    const resources = await uploadMongoFiles(payload.files ?? [])
    const row = await mongoRequest<Row>('/api/submissions', {
      method: 'POST',
      body: JSON.stringify({ ...payload, topicId, resources }),
    })
    return toSubmission({ ...row, topicId })
  },

  toggleLike: async (submissionId: string, _liked: boolean) =>
    mongoRequest(`/api/submissions/${encodeURIComponent(submissionId)}/like`, { method: 'PATCH' }),

  getAiFeedback: async (submissionId: string) => {
    const json = await mongoRequest<{ feedback: AiFeedback }>(
      `/api/submissions/${encodeURIComponent(submissionId)}/ai-feedback`,
      { method: 'POST' },
    )
    return json.feedback
  },
}

export const commentService = {
  getAllComments: async () => {
    const json = await mongoRequest<{ items: Row[] }>('/api/comments')
    return (json.items ?? []).map(toComment)
  },

  getComments: async (submissionId: string) => {
    const json = await mongoRequest<{ items: Row[] }>(`/api/comments/submission/${encodeURIComponent(submissionId)}`)
    return (json.items ?? []).map(toComment)
  },

  createComment: async (submissionId: string, content: string) => {
    const json = await mongoRequest<{ comment: Row }>('/api/comments', {
      method: 'POST',
      body: JSON.stringify({ submissionId, content }),
    })
    return toComment(json.comment)
  },

  createReply: async (submissionId: string, parentId: string, content: string) => {
    const json = await mongoRequest<{ comment: Row }>('/api/comments', {
      method: 'POST',
      body: JSON.stringify({ submissionId, parentId, content }),
    })
    return toComment(json.comment)
  },

  toggleLike: async (commentId: string, _liked: boolean) =>
    mongoRequest(`/api/comments/${encodeURIComponent(commentId)}/like`, { method: 'PATCH' }),
}
export const adminService = {
  getOverview: async () => {
    const [topics, users, submissions, comments] = await Promise.all([
      topicService.getTopics(),
      userService.getUsers(),
      submissionService.getSubmissions(),
      commentService.getAllComments(),
    ])
    return { topics, users, submissions, comments }
  },

  getPendingTopics: async () => topicService.getTopics({ status: 'pending' }),

  getTopicDetail: async (id: string) => {
    const topic = await topicService.getTopicById(id)
    const submissions = await submissionService.getSubmissionsByTopic(id)
    const comments = (await commentService.getAllComments()).filter((comment) =>
      submissions.some((submission) => submission.id === comment.submissionId),
    )
    return { topic, submissions, comments }
  },

  getUserDetail: async (id: string) => {
    const [user, topics, submissions] = await Promise.all([
      userService.getProfile(id),
      topicService.getTopics(),
      submissionService.getSubmissions(),
    ])
    return {
      user,
      topics: topics.filter((topic) => topic.proposedBy === id || topic.createdBy === id),
      submissions: submissions.filter((submission) => submission.userId === id),
    }
  },
}

export const userService = {
  getCurrentUser: async () => {
    const user = await authService.getSessionUser()
    if (!user) throw new Error('AUTH_REQUIRED')
    return user
  },

  getCurrentAdmin: async () => {
    const user = await authService.getSessionUser()
    if (!user) throw new Error('AUTH_REQUIRED')
    if (user.role !== 'admin') throw new Error('ADMIN_REQUIRED')
    return user
  },

  getUsers: async () => {
    const json = await mongoRequest<{ users: Row[] }>('/api/auth/users')
    return (json.users ?? []).map((user) => toUser(user))
  },

  getProfile: async (id?: string) => {
    if (!id) {
      const user = await authService.getSessionUser()
      if (!user) throw new Error('AUTH_REQUIRED')
      return user
    }
    const currentUser = await authService.getSessionUser()
    if (currentUser?.id === id) return currentUser
    const json = await mongoRequest<{ user: Row }>(`/api/auth/users/${encodeURIComponent(id)}`)
    return toUser(json.user)
  },

  getProfileStats: async (id?: string): Promise<ProfileStats> => {
    const userId = id ?? (await authService.getSessionUser())?.id
    if (!userId) throw new Error('AUTH_REQUIRED')
    return mongoRequest<ProfileStats>(`/api/auth/users/${encodeURIComponent(userId)}/stats`)
  },

  lockUser: async (id: string, reason: string) => {
    await mongoRequest(`/api/auth/users/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'locked', reason }),
    })
    return { id, reason, status: 'locked' as const }
  },

  unlockUser: async (id: string, reason: string) => {
    await mongoRequest(`/api/auth/users/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'active', reason }),
    })
    return { id, reason, status: 'active' as const }
  },
}
export const notificationService = {
  getNotifications: async () => {
    const json = await mongoRequest<{ items: Row[] }>('/api/notifications')
    return dedupeNotifications((json.items ?? []).map(toNotification))
  },

  getNotification: async (id: string) => {
    const json = await mongoRequest<{ notification: Row }>(`/api/notifications/${encodeURIComponent(id)}`)
    return toNotification(json.notification)
  },

  markAllRead: async () => {
    await mongoRequest('/api/notifications/read-all', { method: 'PATCH' })
  },
}

export const bookmarkService = {
  getBookmarkIds: async () => {
    const json = await mongoRequest<{ items: Row[] }>('/api/bookmarks')
    return (json.items ?? [])
      .map((item) => String(item.target?.submissionId ?? ''))
      .filter(Boolean)
  },

  getBookmarks: async () => {
    const json = await mongoRequest<{ items: Row[] }>('/api/bookmarks')
    const submissionIds = (json.items ?? [])
      .filter((item) => item.target?.submissionId)
      .map((item) => String(item.target.submissionId))
    const submissions = await Promise.all(submissionIds.map((id) => submissionService.getSubmission(id)))
    return submissions.filter((item): item is Submission => Boolean(item)).map((item) => ({ ...item, saved: true }))
  },

  toggleBookmark: async (submissionId: string) => {
    const json = await mongoRequest<{ items: Row[] }>('/api/bookmarks')
    const existing = (json.items ?? []).find((item) => String(item.target?.submissionId ?? '') === submissionId)
    if (existing) {
      await mongoRequest(`/api/bookmarks/${encodeURIComponent(String(existing._id ?? existing.id))}`, { method: 'DELETE' })
      return { submissionId, saved: false }
    }
    await mongoRequest('/api/bookmarks', {
      method: 'POST',
      body: JSON.stringify({ type: 'submission', target: { submissionId } }),
    })
    return { submissionId, saved: true }
  },
}

export const insightService = {
  getCommunityInsight: async (topicId: string): Promise<CommunityInsight> => {
    const submissions = await submissionService.getSubmissionsByTopic(topicId)
    const summarize = (value: string) => value
      .split(/[.!?\n]+/)
      .map((sentence) => sentence.trim())
      .filter(Boolean)
      .slice(0, 3)
    return {
      topicId,
      understoodPoints: [...new Set(submissions.flatMap((submission) => summarize(submission.understood)))].slice(0, 6),
      unclearPoints: [...new Set(submissions.flatMap((submission) => summarize(submission.notUnderstood)))].slice(0, 6),
      commonQuestions: [...new Set(submissions.flatMap((submission) => summarize(submission.notUnderstood).filter((line) => line.includes('?'))))].slice(0, 5),
      submissionCount: submissions.length,
    }
  },
}

export const deadlineService = {
  getDeadlines: async (): Promise<Deadline[]> => {
    const [topics, mySubmissions] = await Promise.all([
      topicService.getTopics(),
      mongoRequest<{ items: Array<Row & { submission?: Row }> }>('/api/submissions/mine'),
    ])
    const submittedTopicIds = new Set((mySubmissions.items ?? []).map((item) => String(item.topicId)))
    return topics
      .filter((topic) => topic.status === 'open' || topic.status === 'closed')
      .map((topic) => ({
        id: `deadline-${topic.id}`,
        topicId: topic.id,
        title: topic.title,
        dueAt: topic.closesAt ?? topic.createdAt,
        status: submittedTopicIds.has(topic.id)
          ? 'submitted' as const
          : topic.status === 'closed' || (topic.closesAt && new Date(topic.closesAt).getTime() < Date.now())
            ? 'expired' as const
            : 'not_submitted' as const,
      }))
  },
}
export const lookupService = {
  getUser: (id: string) => id?.startsWith('anonymous-') ? { ...anonymousUser, id } : userCache.get(id) ?? anonymousUser,
  getTopic: (id: string) => topicCache.get(id) ?? {
    id,
    title: '',
    description: '',
    category: '',
    tags: [],
    prerequisites: '',
    resources: [],
    status: 'pending',
    createdBy: '',
    proposedBy: '',
    windowHours: 48,
    windowLabel: '',
    submissionCount: 0,
    likeCount: 0,
    createdAt: new Date(0).toISOString(),
    canEditProposal: false,
    canStartLearning: false,
    canResubmit: false,
  },
}

