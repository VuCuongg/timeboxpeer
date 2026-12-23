import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

function readSource(relativePath: string) {
  return readFileSync(join(process.cwd(), 'src', relativePath), 'utf8')
}

function readRepo(relativePath: string) {
  return readFileSync(join(process.cwd(), '..', relativePath), 'utf8')
}

describe('MongoDB source guards for core learner workflows', () => {
  it('login and current session use the Express MongoDB API', () => {
    const source = readSource('services/api.ts')
    expect(source).toContain('/api/auth/login')
    expect(source).toContain('/api/auth/register')
    expect(source).toContain('/api/auth/me')
  })

  it('topics and lifecycle updates use MongoDB routes', () => {
    const source = readSource('services/api.ts')
    const routes = readRepo('backend/src/routes/topicsRoutes.js')
    expect(source).toContain('/api/topics')
    expect(source).toContain('/resubmit')
    expect(routes).toContain("router.post('/:id/approve'")
    expect(routes).toContain("router.post('/:id/reject'")
    expect(routes).toContain("router.post('/:id/mark-completed'")
  })

  it('submissions and comments use MongoDB routes', () => {
    const source = readSource('services/api.ts')
    const submissionsRoutes = readRepo('backend/src/routes/submissionsRoutes.js')
    const commentsRoutes = readRepo('backend/src/routes/commentsRoutes.js')
    expect(source).toContain('/api/submissions')
    expect(source).toContain('/api/comments')
    expect(submissionsRoutes).toContain('toggleSubmissionLike')
    expect(commentsRoutes).toContain('toggleCommentLike')
  })

  it('profiles, drafts, bookmarks, and notifications use MongoDB routes', () => {
    const source = readSource('services/api.ts')
    expect(source).toContain('/api/auth/users/')
    expect(source).toContain('/api/drafts/')
    expect(source).toContain('/api/bookmarks')
    expect(source).toContain('/api/notifications')
    expect(source).not.toContain('supabase')
    expect(source).not.toContain('mockUsers')
    expect(source).not.toContain('mockTopics')
    expect(source).not.toContain('mockSubmissions')
  })

  it('backend requires MongoDB before listening and mounts the application APIs', () => {
    const source = readRepo('backend/src/server.js')
    expect(source).toContain('MONGODB_URI is required')
    expect(source).toContain("app.use('/api/auth', authRoutes)")
    expect(source).toContain("app.use('/api/topics', topicsRoutes)")
    expect(source).toContain("app.use('/api/submissions', submissionsRoutes)")
  })

  it('learner topic detail and countdown retain their workflow guards', () => {
    const topicSource = readSource('pages/learner/TopicPages.tsx')
    const learnSource = readSource('pages/learner/LearnPages.tsx')
    expect(topicSource).toContain('submissionService.getMySubmission')
    expect(topicSource).toContain('const [submitting, setSubmitting]')
    expect(topicSource).toContain('if (submitting) return')
    expect(learnSource).toContain('setInterval')
    expect(learnSource).toMatch(/clearInterval|window\.clearInterval/)
  })
})