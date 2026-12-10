import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Plus } from 'lucide-react'
import StreakFlame from '@/components/icons/StreakFlame'
import { Block } from '@/components/ui/Panel'
import { useFriendsStore } from '@/stores/friendsStore'
import { useAuthStore } from '@/stores/authStore'
import { useStreak } from '@/hooks/useStreak'
import { nudgeFriend } from '@/lib/firebase/friends'
import InviteSheet from './InviteSheet'
import { Face, accentInk, dim, duetView, firstOf, ink } from './bits'

/**
 * Today's duet streaks: up to three friends, whether they've played, and
 * a nudge for the ones who haven't. Shown once there's a friend at all.
 */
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
      setSaid((s) => ({ ...s, [friend]: r.sent ? 'Sent' : r.reason === 'done' ? 'Played' : 'Later' }))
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
            <button type="button" onClick={() => navigate(`/student/friends/${v.friend}`)} className="rounded-full" style={{ boxShadow: v.them ? '0 0 0 3px var(--clay-success-fg)' : '0 0 0 3px var(--clay-line)' }} aria-label={firstOf(v.person)}>
              <Face p={v.person} size={54} />
            </button>
            <span className="mt-2 flex items-center gap-0.5 text-[13px] font-bold" style={{ color: ink }}>
              {v.on ? <><StreakFlame streak={v.count} size={15} still />{v.count}</> : firstOf(v.person)}
            </span>
            {v.them ? <span className="mt-1 text-[11.5px] font-semibold" style={{ color: 'var(--clay-success-fg)' }}>Played</span>
              : said[v.friend] ? <span className="mt-1 text-[11.5px] font-semibold" style={{ color: dim }}>{said[v.friend]}</span>
              : <button type="button" onClick={() => nudge(v.friend)} className="mt-1 rounded-full px-2.5 py-[3px] text-[11.5px] font-bold" style={{ background: 'var(--clay-accent-soft)', color: accentInk }}>Nudge</button>}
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
