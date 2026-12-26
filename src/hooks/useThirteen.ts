import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { useAuthStore } from '@/stores/authStore'
import { family } from '@/lib/family/family'

/**
 * An under-13's birthday: on the day the app asks the server to open the
 * account up (it checks the date itself), and the guide to what is new
 * shows once, the next time they are on Today.
 */
export function useThirteen() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const live = useAuthStore((s) => s.profileLive)
  const profile = useAuthStore((s) => s.profile)
  const { child, turns13, turned13At } = profile ?? {}
  const seen = !!profile?.onboarding?.seen?.includes('turned13')

  useEffect(() => {
    if (!live || child !== 'approved' || !turns13) return
    let last = 0
    const check = () => {
      if (document.hidden || format(new Date(), 'yyyy-MM-dd') < turns13 || Date.now() - last < 600_000) return
      last = Date.now()
      // The profile follows by itself, and the guide after it.
      void family('birthday', {}, true).catch(() => {})
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [live, child, turns13])

  useEffect(() => {
    if (live && turned13At && !child && !seen && pathname === '/student') navigate('/student/unlocked')
  }, [live, turned13At, child, seen, pathname, navigate])
}
