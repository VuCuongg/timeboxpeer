import Topic from '../models/Topic.js'

const badgeThresholds = [
  { level: 'expert', answers: 50, likes: 150 },
  { level: 'mentor', answers: 20, likes: 50 },
  { level: 'helper', answers: 5, likes: 10 },
  { level: 'newcomer', answers: 0, likes: 0 },
]

function emptyStats() {
  return { answerCount: 0, answerLikeCount: 0, level: 'newcomer' }
}

export function calculateContributionBadgeLevel(answerCount, answerLikeCount) {
  return badgeThresholds.find((threshold) => answerCount >= threshold.answers && answerLikeCount >= threshold.likes)?.level || 'newcomer'
}

export async function getContributionStatsForUsers(userIds) {
  const ids = [...new Set((userIds || []).filter(Boolean).map((id) => String(id)))]
  const stats = new Map(ids.map((id) => [id, emptyStats()]))
  if (!ids.length) return stats

  const topics = await Topic.find({}).select('submissions.comments').lean()
  const countComments = (comments) => {
    for (const comment of comments || []) {
      const item = stats.get(String(comment.userId))
      if (item) {
        item.answerCount += 1
        item.answerLikeCount += comment.reactions?.like?.length || 0
      }
      countComments(comment.subcomments || comment.subComments || comment.comments)
    }
  }
  for (const topic of topics) {
    for (const submission of topic.submissions || []) countComments(submission.comments)
  }
  for (const item of stats.values()) item.level = calculateContributionBadgeLevel(item.answerCount, item.answerLikeCount)
  return stats
}