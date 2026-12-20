import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, Check, ChevronRight, Plus } from 'lucide-react'
import StreakFlame from '@/components/icons/StreakFlame'
import { Block } from '@/components/ui/Panel'
import { useFriendsStore } from '@/stores/friendsStore'
import { useAuthStore } from '@/stores/authStore'
import { useStreak } from '@/hooks/useStreak'
import { nudgeFriend } from '@/lib/firebase/friends'
import InviteSheet from './InviteSheet'
import { Face, accentInk, alreadyNudged, clock, dim, duetView, firstOf, ink, nudgeLeft } from './bits'

/**
 * Today's duet streaks: up to three friends, whether they've played, and
 * a nudge for the ones who haven't. Shown once there's a friend at all.
 */
const pill = 'mt-1.5 inline-flex h-[24px] min-w-[68px] items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[11.5px] font-bold'

export default function DuetRow() {
  const uid = useAuthStore((s) => s.profile?.uid) ?? ''
  const friendships = useFriendsStore((s) => s.friendships)
  const streak = useStreak()
  const navigate = useNavigate()
  const [inviting, setInviting] = useState(false)
  const [said, setSaid] = useState<Record<string, string>>({})
  if (!friendships.length) return null

  const views = friendships.map((f) => duetView(f, uid, streak.todayMinutes, streak.today))
    .sort((a, b) => Number(b.on) - Number(a.on) || b.count - a.count)
    .slice(0, 3)

  async function nudge(friend: string) {
    setSaid((s) => ({ ...s, [friend]: '…' }))
    try {
      const r = await nudgeFriend(friend)
      setSaid((s) => ({ ...s, [friend]: r.sent ? 'Nudged' : r.reason === 'done' ? 'Played' : r.reason === 'later' ? (r.next ? `After ${clock(Date.parse(r.next)).replace(':00', '')}` : 'Quiet hours') : r.reason === 'off' ? 'Nudges off' : 'Nudged' }))
    } catch { setSaid((s) => ({ ...s, [friend]: 'Try again' })) }
  }

  return (
    <Block>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[15px] font-bold" style={{ color: ink }}>Duet streaks</p>
        <Link to="/student/friends" className="flex items-center text-[13px] font-semibold" style={{ color: accentInk }}>All friends<ChevronRight size={16} /></Link>
      </div>
      <div className="flex justify-between">
        {views.map((v) => (
          <div key={v.friend} className="flex w-[72px] flex-col items-center">
            <button type="button" onClick={() => navigate(`/student/friends/${v.friend}`)} className="relative rounded-full" aria-label={v.on ? `${firstOf(v.person)}, ${v.count}-day duet` : firstOf(v.person)}>
              <Face p={v.person} size={54} />
              {v.on && (
                <span className="absolute -bottom-1 -right-1.5 flex h-[22px] items-center gap-0.5 rounded-full pl-1 pr-1.5 text-[12px] font-bold" style={{ background: 'var(--clay-surface)', boxShadow: '0 0 0 1px var(--clay-line)', color: v.them ? ink : dim }}>
                  <StreakFlame streak={Math.max(1, v.count)} size={14} state={v.them ? 'lit' : 'unlit'} still />{v.count}
                </span>
              )}
            </button>
            <span className="mt-2 max-w-full truncate text-[13px] font-bold" style={{ color: ink }}>{firstOf(v.person)}</span>
            {/* One pill shape for every state, so the row never jumps. */}
            {v.them ? <span className={pill} style={{ background: 'rgba(75,192,142,.14)', color: 'var(--clay-success-fg)' }}><Check size={12} strokeWidth={3} />Played</span>
              : alreadyNudged(nudgeLeft(v.f, uid, v.friend)) ? <span className={pill} style={{ background: 'var(--clay-bg)', color: dim }}><Check size={12} strokeWidth={3} />Nudged</span>
              : said[v.friend] ? <span className={pill} style={{ background: 'var(--clay-bg)', color: dim }}>{said[v.friend] === 'Nudged' && <Check size={12} strokeWidth={3} />}{said[v.friend]}</span>
              : <button type="button" onClick={() => nudge(v.friend)} className={`${pill} active:scale-95`} style={{ background: 'var(--clay-surface)', color: accentInk, boxShadow: 'inset 0 0 0 1.5px var(--clay-accent)' }}><Bell size={12} strokeWidth={2.5} />Nudge</button>}
          </div>
        ))}
        {Array.from({ length: 3 - views.length }, (_, i) => <div key={i} className="w-[72px]" />)}
        <button type="button" onClick={() => setInviting(true)} className="flex w-[72px] flex-col items-center">
          <span className="flex h-[54px] w-[54px] items-center justify-center rounded-full" style={{ border: '2px dashed var(--clay-faint)', color: dim }}><Plus size={22} /></span>
          <span className="mt-2 text-[13px] font-semibold" style={{ color: dim }}>Invite</span>
        </button>
      </div>
      <InviteSheet open={inviting} onClose={() => setInviting(false)} />
    </Block>
  )
}
