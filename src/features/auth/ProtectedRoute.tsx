import { useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import Femata from '@/components/femata/Femata'
import Button from '@/components/ui/Button'
import { logOut } from '@/lib/firebase/auth'
import type { UserRole } from '@/types'
import EmailCodeScreen, { needsEmailCode } from './EmailCodeScreen'

interface ProtectedRouteProps {
  children: ReactNode
  role?: UserRole
}

export default function ProtectedRoute({ children, role }: ProtectedRouteProps) {
  const { user, profile, loading, provisional } = useAuth()
  const [confirmed, setConfirmed] = useState(false)

  if (loading) return <AppSkeleton />

  if (!user && !provisional) return <Navigate to="/start" replace />

  const cachedRole = user ? localStorage.getItem(`maestro_role_${user.uid}`) : null
  const effectiveRole = profile?.role ?? cachedRole

  if (role && effectiveRole && effectiveRole !== role) {
    return <Navigate to={effectiveRole === 'teacher' ? '/teacher' : '/student'} replace />
  }

  // A parent took back their yes.
  if (profile?.child === 'stopped') return <Paused />

  // A new email account confirms its address with a code before anything else.
  if (!confirmed && needsEmailCode(user, profile)) return <EmailCodeScreen user={user!} onDone={() => setConfirmed(true)} />

  return <>{children}</>
}

function Paused() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-8 text-center" style={{ background: 'var(--clay-page)' }}>
      <Femata mood="sleepy" size={110} />
      <h1 className="mt-4 text-[24px] font-bold" style={{ color: 'var(--clay-ink)' }}>Your account is paused</h1>
      <p className="mt-2 text-[15px]" style={{ color: 'var(--clay-dim)' }}>Ask your parent if you’d like to use Femata again.</p>
      <div className="mt-6"><Button variant="outline" onClick={() => void logOut()}>Log out</Button></div>
    </div>
  )
}

/**
 * The shape of Today in grey, while the very first sign-in check runs.
 * Shown only when nothing is saved on the device yet — every later open
 * starts from the saved copy (see useAuth) — and it reads as the app
 * arriving rather than as a wait.
 */
function AppSkeleton() {
  const bar = (w: string, h: number, extra: React.CSSProperties = {}) => (
    <div className="animate-pulse" style={{ width: w, height: h, borderRadius: 10, background: 'var(--clay-bg-deep)', ...extra }} />
  )
  return (
    <div className="min-h-[100dvh] px-4 pt-6" style={{ background: 'var(--clay-page)' }} aria-busy="true" aria-label="Loading">
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex items-center gap-3 px-1">
          {bar('40px', 40, { borderRadius: 999 })}
          <div className="flex-1 space-y-1.5">{bar('30%', 10)}{bar('45%', 14)}</div>
        </div>
        <div className="space-y-5 p-5" style={{ background: 'var(--clay-surface)', borderRadius: 'var(--clay-r-md)', border: '1px solid var(--clay-line)' }}>
          <div className="relative flex justify-center">
            {bar('178px', 178, { borderRadius: 999 })}
            {/* Turning, so it reads as on its way rather than empty. */}
            <span
              className="absolute top-1/2 left-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 animate-spin rounded-full border-[3px]"
              style={{ borderColor: 'var(--clay-line)', borderTopColor: 'var(--clay-accent)' }}
              role="status"
            />
          </div>
          <div className="flex flex-col items-center gap-1.5">{bar('40%', 16)}{bar('30%', 11)}</div>
          {bar('100%', 30)}
          {bar('100%', 40)}
          {bar('100%', 54, { borderRadius: 'var(--clay-r-sm)' })}
        </div>
      </div>
    </div>
  )
}
