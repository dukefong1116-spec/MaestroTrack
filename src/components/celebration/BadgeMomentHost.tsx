import { Suspense, lazy, useEffect, useState } from 'react'
import { useGamification } from '@/hooks/useGamification'
import { useBadgeGate, useMomentStore } from '@/stores/momentStore'
import { useAuth } from '@/hooks/useAuth'
import { openShare } from '@/stores/shareStore'
import { badgeShare } from '@/lib/share/moments'

/**
 * The badge unlock, from any page, the moment a badge is won — marking a
 * piece mastered in the Library, saving a first recording, finishing a
 * session. It used to live on Today, so a badge waited there until you
 * next opened it.
 *
 * Waits only while another celebration has the screen (the session's own
 * moments), then shows; once showing it stays until dismissed.
 */
/** The animation and its artwork arrive only when there is a badge to show. */
const BadgeMoment = lazy(() => import('./BadgeMoment'))

export default function BadgeMomentHost() {
  const game = useGamification()
  const { profile } = useAuth()
  const busy = useMomentStore((s) => s.open)
  const [showing, setShowing] = useState(false)
  const badge = game.pendingBadge

  // The screen must stay free for a moment first, so a badge never slips
  // into the gap between two of the session's own screens.
  useEffect(() => {
    if (!badge && showing) setShowing(false)
    if (!badge || showing || busy > 0) return
    const t = setTimeout(() => { if (useMomentStore.getState().open === 0) setShowing(true) }, 450)
    return () => clearTimeout(t)
  }, [badge, showing, busy])

  useEffect(() => {
    useBadgeGate.setState({ state: showing && badge ? 'showing' : badge ? 'waiting' : 'none' })
  }, [badge, showing])
  useEffect(() => () => useBadgeGate.setState({ state: 'none' }), [])

  // Once loaded it stays mounted, so dismissing still plays the exit.
  const [wanted, setWanted] = useState(false)
  useEffect(() => { if (badge) setWanted(true) }, [badge])
  if (!badge && !wanted) return null
  return (
    <Suspense fallback={null}>
    <BadgeMoment
      badge={badge ? { id: badge.id, label: badge.label, description: badge.description } : null}
      open={showing && !!badge}
      onDismiss={() => { setShowing(false); game.dismissBadge() }}
      onShare={badge && !profile?.child ? () => {
        const b = { id: badge.id, label: badge.label, description: badge.description }
        setShowing(false)
        game.dismissBadge()
        openShare(badgeShare(b, new Date().toISOString(), profile?.displayName))
      } : undefined}
    />
    </Suspense>
  )
}
