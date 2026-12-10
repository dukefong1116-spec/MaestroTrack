import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import Femata from '@/components/femata/Femata'
import { Panel, Block } from '@/components/ui/Panel'
import { BigButton, Face, accent, dim, firstOf, ink } from '@/components/friends/bits'
import { useAuthStore } from '@/stores/authStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { useStreak } from '@/hooks/useStreak'
import { startQuest } from '@/lib/firebase/friends'
import { addDays, pairOf } from '@/lib/friends/duet'

/** A week's shared goal with one friend: minutes together, Monday to Sunday. */
export default function FriendQuestPage() {
  const { friend = '' } = useParams()
  const navigate = useNavigate()
  const profile = useAuthStore((s) => s.profile)
  const uid = profile?.uid ?? ''
  const { friendships, loaded } = useFriendsStore()
  const { today } = useStreak()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const f = friendships.find((x) => x.id === pairOf(uid, friend))
  if (!f) return loaded ? <Navigate to="/student/friends" replace /> : null

  const person = f.people?.[friend]
  const name = firstOf(person)
  const dow = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7
  const monday = addDays(today, -dow)
  const q = f.quest?.week === monday ? f.quest : null
  const mine = q?.minutes?.[uid] ?? 0
  const theirs = q?.minutes?.[friend] ?? 0
  const left = 6 - dow
  const range = `${new Date(`${monday}T12:00:00Z`).toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${new Date(`${addDays(monday, 6)}T12:00:00Z`).toLocaleDateString([], { month: 'short', day: 'numeric' })}`
  const pct = (n: number) => (q ? Math.min(100, (n / q.goal) * 100) : 0)

  async function begin() {
    setBusy(true); setError('')
    try { await startQuest(friend) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  return (
    <div className="lg:max-w-xl">
      <button type="button" onClick={() => navigate(`/student/friends/${friend}`)} className="flex items-center text-[16px] font-medium" style={{ color: 'var(--clay-accent-ink)', paddingTop: 'env(safe-area-inset-top)' }}><ChevronLeft size={24} />{name}</button>
      <p className="mt-4 text-xs font-bold uppercase tracking-widest" style={{ color: dim }}>Friend quest · {range}</p>
      {q ? (
        <>
          <h1 className="mt-1 text-[30px] font-bold leading-tight" style={{ color: ink }}>{q.goal} minutes<br />with {name}</h1>
          <Panel className="mt-4">
            <Block first>
              <div className="flex items-end justify-between">
                <p className="leading-none"><span className="text-[46px] font-extrabold tabular-nums" style={{ color: ink }}>{mine + theirs}</span><span className="text-[18px] font-bold" style={{ color: dim }}> / {q.goal} min</span></p>
                <span className="pb-1 text-[13px]" style={{ color: dim }}>{q.done ? 'Done! 🎉' : `${left} day${left === 1 ? '' : 's'} left`}</span>
              </div>
              <div className="mt-3 flex h-4 overflow-hidden rounded-full" style={{ background: 'var(--clay-bg-deep)' }}>
                <div style={{ width: `${pct(mine)}%`, background: accent }} />
                <div style={{ width: `${Math.min(100 - pct(mine), pct(theirs))}%`, background: '#4BC08E' }} />
              </div>
              <div className="mt-3 flex gap-5 text-[13px]">
                <span className="flex items-center gap-2"><Face p={{ name: profile?.displayName ?? 'You', avatar: profile?.avatar, instrument: profile?.instrument }} size={24} /><b style={{ color: ink }}>You {mine}</b></span>
                <span className="flex items-center gap-2"><Face p={person} size={24} /><b style={{ color: ink }}>{name} {theirs}</b></span>
              </div>
            </Block>
            {!q.done && (
              <Block>
                <div className="flex items-center gap-3">
                  <Femata mood="focused" size={58} />
                  <p className="flex-1 text-[14px] leading-snug" style={{ color: ink }}>About <b>{Math.ceil(Math.max(0, q.goal - mine - theirs) / Math.max(1, left + 1))} minutes a day</b> between you finishes it by Sunday.</p>
                </div>
              </Block>
            )}
          </Panel>
          <div className="mt-6"><BigButton onClick={() => navigate('/student/session')}>Start practising</BigButton></div>
        </>
      ) : (
        <>
          <h1 className="mt-1 text-[30px] font-bold leading-tight" style={{ color: ink }}>A goal for you and {name}</h1>
          <p className="mt-2 text-[15px]" style={{ color: dim }}>Set a week’s minutes together, a little more than you usually play. Everything you both practise this week counts.</p>
          <div className="my-6 flex justify-center"><Femata mood="excited" size={110} /></div>
          {dow > 2 ? <p className="text-center text-[14px]" style={{ color: dim }}>Quests start Monday to Wednesday. Come back on Monday!</p>
            : <BigButton onClick={begin} disabled={busy}>Start this week’s quest</BigButton>}
          {error && <p className="mt-3 text-center text-[13px]" style={{ color: 'var(--clay-danger-fg)' }}>{error}</p>}
        </>
      )}
    </div>
  )
}
