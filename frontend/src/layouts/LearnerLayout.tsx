import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Avatar, Badge, Icon } from '@/components/ui'
import { authService, notificationService, userService } from '@/services/api'
import type { User } from '@/types/domain'
import { BADGE_LABELS } from '@/utils/badges'
import { cn } from '@/utils/format'
import { useAsync } from '@/utils/hooks'

const nav = [
  { to: '/topics', label: 'Chủ đề' },
  { to: '/topics/new', label: 'Tạo chủ đề' },
  { to: '/calendar', label: 'Lịch học' },
  { to: '/bookmarks', label: 'Đã lưu' },
  { to: '/notifications', label: 'Thông báo' },
]

const fallbackLearner: User = {
  id: 'loading',
  name: 'Người học',
  email: '',
  role: 'learner',
  status: 'active',
  interests: [],
  joinedTopicIds: [],
  submissionIds: [],
  createdTopicIds: [],
  badgeStats: { answerCount: 0, answerLikeCount: 0, level: 'newcomer' },
}

export function LearnerLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { data: user } = useAsync(() => userService.getCurrentUser(), fallbackLearner)
  const { data: notifications, setData: setNotifications } = useAsync(() => notificationService.getNotifications(), [])
  const unreadCount = notifications.filter((notification) => !notification.read).length

  useEffect(() => {
    let mounted = true
    const refreshNotifications = () => {
      notificationService.getNotifications()
        .then((items) => { if (mounted) setNotifications(items) })
        .catch(() => {})
    }
    const interval = window.setInterval(refreshNotifications, 30000)
    window.addEventListener('focus', refreshNotifications)
    return () => {
      mounted = false
      window.clearInterval(interval)
      window.removeEventListener('focus', refreshNotifications)
    }
  }, [setNotifications])
  const badgeLabel = user.role === 'admin' ? 'Admin' : BADGE_LABELS[user.badgeStats.level]
  const navigate = useNavigate()

  const handleLogout = async () => {
    await authService.logout()
    navigate('/')
  }

  return (
    <div className="min-h-screen bg-surface">
      <header className="sticky top-0 z-40 border-b border-border-subtle bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-[1360px] items-center justify-between px-6">
          <Link to="/topics" className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-md bg-secondary-container text-white shadow-[0_10px_24px_rgba(207,58,50,0.22)]">
              <Icon name="clock" size={22} />
            </span>
            <span>
              <span className="block text-lg font-extrabold leading-none text-primary-container">TimeBoxed</span>
              <span className="mt-1 hidden text-xs font-semibold text-ink-subtle sm:block">Học bằng cách dạy</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `rounded-md px-3 py-2 text-sm font-semibold transition whitespace-nowrap ${
                    isActive ? 'bg-secondary-fixed text-secondary-container' : 'text-ink-muted hover:bg-surface-low hover:text-ink'
                  }`
                }
              >
                {item.label}{item.to === '/notifications' && unreadCount > 0 && <span className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-error px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
              </NavLink>
            ))}
          </nav>

          <div className="relative flex items-center gap-3">
            <Badge tone={user.role === 'admin' ? 'brand' : 'success'} className="hidden sm:inline-flex">
              {user.role === 'admin' ? 'Admin' : 'Người học'} / {badgeLabel}
            </Badge>
            <Link
              to="/profile"
              className="hidden h-10 items-center gap-2 rounded-md bg-white px-2.5 shadow-sm transition hover:bg-surface-low sm:flex"
              aria-label="Hồ sơ cá nhân"
            >
              <Avatar name={user.name} size="sm" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="hidden h-10 w-10 items-center justify-center rounded-md bg-white text-ink-muted shadow-sm transition hover:bg-surface-low sm:flex"
              aria-label="Đăng xuất"
            >
              <Icon name="logout" size={17} />
            </button>
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-md text-ink-muted hover:bg-surface-low md:hidden"
              aria-label="Mở menu"
            >
              <Icon name="menu" size={22} />
            </button>
          </div>
        </div>
      </header>

      {mobileMenuOpen && (
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-50 h-full w-full cursor-default bg-primary/25 text-left backdrop-blur-sm md:hidden"
          aria-label="Đóng menu"
        />
      )}

      <div
        className={cn(
          'fixed bottom-0 right-0 top-0 z-50 flex w-[280px] flex-col border-l border-border-subtle bg-white p-6 shadow-modal transition-transform duration-300 ease-in-out md:hidden',
          mobileMenuOpen ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        <div className="mb-8 flex items-center justify-between">
          <Link to="/topics" className="flex items-center gap-3 font-extrabold text-primary-container" onClick={() => setMobileMenuOpen(false)}>
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-secondary-container text-white">
              <Icon name="clock" />
            </span>
            TimeBoxed
          </Link>
          <button onClick={() => setMobileMenuOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-md text-ink-muted hover:bg-surface-low" aria-label="Đóng">
            <Icon name="close" />
          </button>
        </div>
        <nav className="flex flex-1 flex-col gap-1.5">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `rounded-md px-4 py-3 text-sm font-semibold transition ${
                  isActive ? 'bg-secondary-fixed text-secondary-container' : 'text-ink-muted hover:bg-surface-low hover:text-ink'
                }`
              }
            >
              {item.label}{item.to === '/notifications' && unreadCount > 0 && <span className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-error px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
            </NavLink>
          ))}
          <hr className="my-4 border-border-subtle" />
          <Link to="/profile" className="mt-auto flex items-center gap-3 rounded-md p-3 transition hover:bg-surface-low" onClick={() => setMobileMenuOpen(false)}>
            <Avatar name={user.name} size="sm" />
            <div className="min-w-0 flex-1 text-left">
              <p className="truncate text-sm font-bold text-ink">{user.name}</p>
              <p className="truncate text-xs font-semibold text-secondary-container">
                {user.role === 'admin' ? 'Admin' : 'Người học'} / {badgeLabel}
              </p>
            </div>
          </Link>
        </nav>
      </div>

      <main className="mx-auto max-w-[1360px] px-6 py-8">
        <Outlet />
      </main>
    </div>
  )
}

