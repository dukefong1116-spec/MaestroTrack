import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import Femata from '@/components/femata/Femata'
import { BigButton, dim } from '@/components/friends/bits'
import { useAuth } from '@/hooks/useAuth'
import { useFriendsStore } from '@/stores/friendsStore'
import { redeemCode } from '@/lib/firebase/friends'
import { FRIENDS_ON, inviteFrom } from '@/lib/friends/flag'
import { holdPendingFriend } from '@/lib/utils/pendingFriend'

/**
 * femataus.com/f/CODE — a friend's invite. Public: whoever opens it very
 * often has no account yet. Signed out, the code is kept through sign-up
 * and redeemed after; signed in as a student, one tap adds the friend.
 */
export default function FriendInvitePage() {
  const { code: raw = '' } = useParams()
  const code = inviteFrom(raw) ?? ''
  const { profile, loading, provisional } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [asked, setAsked] = useState(false)

  useEffect(() => { if (!loading && !provisional && !profile && code) holdPendingFriend(code) }, [loading, provisional, profile, code])
  if (!FRIENDS_ON) return <Navigate to="/start" replace />

  async function add() {
    setBusy(true); setError('')
    try {
      const r = await redeemCode(code)
      if (r.requested) { setAsked(true); setBusy(false); return }
      useFriendsStore.getState().setJustAdded(r.friend.name)
      navigate('/student/friends', { replace: true })
    } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  return (
    <div className="flex min-h-[100dvh] flex-col" style={{ background: 'var(--clay-page)' }}>
      <div className="flex flex-col items-center px-6 pb-8 text-center" style={{ background: 'radial-gradient(120% 70% at 50% 34%, #1D3B6B 0%, #0E2347 62%)', color: '#F5F1E6', paddingTop: 'calc(48px + env(safe-area-inset-top))' }}>
        <Femata mood="happy" tone="glow" onDark size={110} />
        <p className="mt-4 text-[26px] font-bold leading-tight">A friend wants to practise<br />with you</p>
        <p className="mt-2 max-w-sm text-[14.5px]" style={{ color: '#B9C8E6' }}>Start a duet streak on Femata. Each day you both play 10 minutes, it grows. You each get a free streak freeze.</p>
      </div>
      <div className="mx-auto w-full max-w-md space-y-3 px-6 pt-6">
        {loading || provisional ? null : profile?.child ? (
          <p className="text-center text-[14px]" style={{ color: dim }}>Friends open up when you turn 13.</p>
        ) : profile?.role === 'student' ? (
          <BigButton onClick={add} disabled={busy || asked}>{asked ? 'Request sent' : 'Add friend'}</BigButton>
        ) : profile ? (
          <p className="text-center text-[14px]" style={{ color: dim }}>Friends are for students’ accounts.</p>
        ) : (
          <>
            <Link to="/start" className="flex min-h-[54px] w-full items-center justify-center rounded-[var(--clay-r-md)] text-[17px] font-bold" style={{ background: 'var(--clay-accent)', color: 'var(--clay-on-accent)' }}>Get Femata, free</Link>
            <Link to="/login" className="flex min-h-[54px] w-full items-center justify-center rounded-[var(--clay-r-md)] text-[17px] font-bold" style={{ background: 'var(--clay-bg)', color: 'var(--clay-ink)' }}>I already have Femata</Link>
            <p className="text-center text-[12px]" style={{ color: dim }}>Your invite is saved. Sign up and you’ll be friends straight away.</p>
          </>
        )}
        {error && <p className="text-center text-[13px]" style={{ color: 'var(--clay-danger-fg)' }}>{error}</p>}
      </div>
    </div>
  )
}
