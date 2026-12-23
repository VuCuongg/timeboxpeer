export const RANK_TITLES = [
  'Tập sự',
  'Tân binh',
  'Sinh viên chính thức',
  'Sinh viên kỳ cựu',
  'Tinh anh',
  'Học giả',
  'Đại học giả',
  'Lão sư',
  'Đại lão sư',
  'Thách đấu',
] as const

export function getRankInfo(value: number) {
  const points = Number.isFinite(value) ? Math.max(0, value) : 0
  const level = Math.min(10, Math.floor(points / 100) + 1)
  const progress = level >= 10 ? 100 : Math.max(0, Math.min(100, Math.round(points % 100)))
  return {
    points,
    level,
    title: RANK_TITLES[level - 1],
    progress,
    pointsToNext: level >= 10 ? 0 : level * 100 - points,
    nextTitle: level >= 10 ? null : RANK_TITLES[level],
  }
}
