import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { Bell, ChevronLeft, MessageCircle, MoreHorizontal, Snowflake, Target } from 'lucide-react'
import StreakFlame from '@/components/icons/StreakFlame'
import Femata from '@/components/femata/Femata'
import { Panel } from '@/components/ui/Panel'
import ConfirmSheet from '@/components/ui/ConfirmSheet'
import Modal from '@/components/ui/Modal'
import { BigButton, Chip, FRIEND_DOT, Face, NUDGE_SAID, accent, dim, duetView, firstOf, ink, theirDay } from '@/components/friends/bits'
import { useAuthStore } from '@/stores/authStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { useStreak } from '@/hooks/useStreak'
import { blockFriend, nudgeFriend, removeFriend, reportFriend, setDuet } from '@/lib/firebase/friends'
import { addDays, MILESTONES } from '@/lib/friends/duet'

const DAY = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** One friend: your duet streak, this week side by side, and what you can do. */
export default function DuetPage() {
  const { friend = '' } = useParams()
  const navigate = useNavigate()
  const profile = useAuthStore((s) => s.profile)
  const uid = profile?.uid ?? ''
  const { friendships, loaded } = useFriendsStore()
  const streak = useStreak()
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const [menu, setMenu] = useState(false)
  const [confirm, setConfirm] = useState<'remove' | 'block' | 'stop' | null>(null)
  const [reporting, setReporting] = useState(false)
  const [reason, setReason] = useState('')

  const f = friendships.find((x) => x.members.includes(friend) && x.members.includes(uid))
  if (!f) return loaded ? <Navigate to="/student/friends" replace /> : null
  const v = duetView(f, uid, streak.todayMinutes, streak.today)
  const name = firstOf(v.person)
  const me = { name: profile?.displayName ?? 'You', avatar: profile?.avatar, instrument: profile?.instrument }

  // This week, Monday first, by your calendar; their dots by their own days.
  const dow = (new Date(`${streak.today}T12:00:00Z`).getUTCDay() + 6) % 7
  const monday = addDays(streak.today, -dow)
  const week = DAY.map((d, i) => {
    const day = addDays(monday, i)
    const mine = day === streak.today ? v.me : (f.days?.[uid] ?? []).includes(day)
    const theirs = (f.days?.[friend] ?? []).includes(day)
    return { d, day, mine, theirs }
  })
  const next = MILESTONES.find((m) => m > v.count) ?? null
  const prev = [...MILESTONES].reverse().find((m) => m <= v.count) ?? 0

  async function run(fn: () => Promise<unknown>, after?: () => void) {
    setBusy(true)
    try { await fn(); after?.() } catch (e) { setSaid((e as Error).message) }
    setBusy(false)
  }
  async function nudge() {
    setBusy(true)
    try {
      const r = await nudgeFriend(friend)
      setSaid(r.sent ? `Nudge sent to ${name}.` : NUDGE_SAID[r.reason ?? 'already'])
    } catch (e) { setSaid((e as Error).message) }
    setBusy(false)
  }

  return (
    <div className="-mx-6 -mt-8 min-h-full px-6 pb-8 pt-8 lg:mx-0 lg:mt-0 lg:max-w-xl lg:rounded-[var(--clay-r-lg)] lg:px-8" style={{ background: 'linear-gradient(180deg,#FFF4DC 0%,var(--clay-page) 42%)' }}>
      <div className="flex items-center justify-between" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <button type="button" onClick={() => navigate('/student/friends')} aria-label="Back" className="flex items-center text-[16px] font-medium" style={{ color: 'var(--clay-accent-ink)' }}><ChevronLeft size={24} />Friends</button>
        <button type="button" onClick={() => setMenu(true)} aria-label="More" style={{ color: dim }}><MoreHorizontal size={22} /></button>
      </div>

      <div className="mt-2 flex flex-col items-center text-center">
        <div className="flex items-center">
          <span className="rounded-full" style={{ boxShadow: '0 0 0 4px #fff' }}><Face p={me} size={68} /></span>
          <span className="relative z-10 -mx-3"><StreakFlame streak={v.on ? v.count : 0} size={96} /></span>
          <span className="rounded-full" style={{ boxShadow: '0 0 0 4px #fff' }}><Face p={v.person} size={68} /></span>
        </div>
        {v.on ? (
          <>
            <p className="mt-2 flex items-baseline gap-2"><span className="text-[52px] font-extrabold leading-none tabular-nums" style={{ color: ink }}>{v.count}</span><span className="text-[21px] font-bold" style={{ color: ink }}>day duet</span></p>
            <p className="mt-1 text-[14px]" style={{ color: dim }}>with {name} · both of you, 10 minutes, every day</p>
          </>
        ) : (
          <>
            <p className="mt-3 text-[22px] font-bold" style={{ color: ink }}>You and {name}</p>
            <p className="mt-1 text-[14px]" style={{ color: dim }}>Start a duet: practise 10 minutes on the same days and it grows.{v.best ? ` Your best was ${v.best}.` : ''}</p>
            <div className="mt-4"><Chip kind="solid" onClick={() => run(() => setDuet(friend, true))} disabled={busy}>Start a duet streak</Chip></div>
          </>
        )}
      </div>

      <div className="mt-5 rounded-2xl px-3 py-3" style={{ background: 'var(--clay-surface)', border: '1px solid var(--clay-line)' }}>
        <div className="flex justify-between">
          {week.map((w, i) => (
            <span key={i} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="flex h-[38px] w-[38px] items-center justify-center rounded-full" style={i === dow ? { boxShadow: '0 0 0 2px var(--clay-accent)' } : undefined}>
                <StreakFlame streak={w.mine && w.theirs ? Math.max(1, v.count) : 0} size={26} state={w.mine && w.theirs ? 'lit' : 'unlit'} still />
              </span>
              <span className="flex gap-[3px]">
                <span className="h-[6px] w-[6px] rounded-full" style={{ background: w.mine ? accent : 'var(--clay-line)' }} />
                <span className="h-[6px] w-[6px] rounded-full" style={{ background: w.theirs ? FRIEND_DOT : 'var(--clay-line)' }} />
              </span>
              <span className="text-[11px] font-semibold" style={{ color: i === dow ? ink : dim }}>{w.d}</span>
            </span>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-center gap-4 text-[12px]" style={{ color: dim }}>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: accent }} />You</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: FRIEND_DOT }} />{name}</span>
        </div>
      </div>

      {v.on && !(v.me && v.them) && (
        <div className="mt-3 rounded-2xl px-4 py-3.5" style={{ background: 'rgba(242,163,58,.14)' }}>
          <p className="text-[14px] font-bold" style={{ color: '#9A5A0C' }}>
            {v.me ? `Today: you’ve played. ${name} hasn’t yet.` : v.them ? `${name} played today. Your turn!` : 'Neither of you has played today.'}
          </p>
          {!v.them && theirDay(f, friend) !== streak.today && <p className="text-[12.5px]" style={{ color: '#9A5A0C' }}>It’s {theirDay(f, friend) > streak.today ? 'already tomorrow' : 'still yesterday'} where {name} is.</p>}
        </div>
      )}

      <Panel className="mt-3">
        {v.on && next && (
          <div className="px-5 py-3.5">
            <div className="flex items-baseline justify-between"><p className="text-[15px] font-bold" style={{ color: ink }}>Next: {next}-day duet</p><span className="text-[13px]" style={{ color: dim }}>{next - v.count} to go</span></div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full" style={{ background: 'var(--clay-bg-deep)' }}><div className="h-full rounded-full" style={{ width: `${Math.round(((v.count - prev) / (next - prev)) * 100)}%`, background: 'linear-gradient(90deg,#FFC85C,#FF8A3D)' }} /></div>
          </div>
        )}
        <div className="flex items-center gap-3 px-5 py-3.5" style={v.on && next ? { borderTop: '1px solid var(--clay-line)' } : undefined}>
          <span style={{ color: '#2F6FA8' }}><Snowflake size={20} /></span>
          <div className="flex-1"><p className="text-[14.5px] font-semibold" style={{ color: ink }}>You hold {streak.held} freeze{streak.held === 1 ? '' : 's'}</p><p className="text-[12px]" style={{ color: dim }}>A freeze on your own streak covers your half of a duet day too</p></div>
        </div>
        <button type="button" onClick={() => navigate(`/student/friends/${friend}/quest`)} className="flex w-full items-center gap-3 px-5 py-3.5 text-left" style={{ borderTop: '1px solid var(--clay-line)' }}>
          <span style={{ color: 'var(--clay-accent-ink)' }}><Target size={20} /></span>
          <div className="flex-1"><p className="text-[14.5px] font-semibold" style={{ color: ink }}>Friend quest</p><p className="text-[12px]" style={{ color: dim }}>{f.quest ? `${(f.quest.minutes?.[uid] ?? 0) + (f.quest.minutes?.[friend] ?? 0)} of ${f.quest.goal} minutes this week` : 'A shared goal for this week'}</p></div>
        </button>
      </Panel>

      {said && <p className="mt-3 text-center text-[13px]" style={{ color: dim }}>{said}</p>}

      <div className="mt-6 flex gap-2.5">
        {v.on && !v.them ? <BigButton onClick={nudge} disabled={busy}><Bell size={19} />Nudge {name}</BigButton>
          : <BigButton onClick={() => navigate('/student/session')}><Femata mood="happy" size={26} />Practise now</BigButton>}
        <button type="button" onClick={() => navigate(`/student/friends/${friend}/chat`)} aria-label={`Message ${name}`} className="flex min-h-[54px] w-[64px] shrink-0 items-center justify-center rounded-[var(--clay-r-md)]" style={{ background: 'var(--clay-bg)', color: ink }}><MessageCircle size={22} /></button>
      </div>

      <Modal open={menu} onClose={() => setMenu(false)} title={name} size="sm">
        <div className="space-y-2">
          {v.on && <button type="button" className="w-full rounded-xl px-4 py-3 text-left text-[15px] font-semibold" style={{ background: 'var(--clay-bg)', color: ink }} onClick={() => { setMenu(false); setConfirm('stop') }}>Stop the duet streak</button>}
          <button type="button" className="w-full rounded-xl px-4 py-3 text-left text-[15px] font-semibold" style={{ background: 'var(--clay-bg)', color: ink }} onClick={() => { setMenu(false); setConfirm('remove') }}>Remove friend</button>
          <button type="button" className="w-full rounded-xl px-4 py-3 text-left text-[15px] font-semibold" style={{ background: 'var(--clay-bg)', color: 'var(--clay-danger-fg)' }} onClick={() => { setMenu(false); setConfirm('block') }}>Block {name}</button>
          <button type="button" className="w-full rounded-xl px-4 py-3 text-left text-[15px] font-semibold" style={{ background: 'var(--clay-bg)', color: 'var(--clay-danger-fg)' }} onClick={() => { setMenu(false); setReporting(true) }}>Report a problem</button>
        </div>
      </Modal>

      <ConfirmSheet
        open={confirm !== null}
        title={confirm === 'stop' ? `Stop your duet with ${name}?` : confirm === 'block' ? `Block ${name}?` : `Remove ${name}?`}
        body={confirm === 'stop' ? 'The count goes back to 0. You stay friends.' : confirm === 'block' ? 'You stop being friends, your chat is deleted, and they can’t add you again.' : 'Your chat is deleted and recordings you sent each other are unsent.'}
        confirmLabel={confirm === 'stop' ? 'Stop' : confirm === 'block' ? 'Block' : 'Remove'}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => run(
          () => (confirm === 'stop' ? setDuet(friend, false) : confirm === 'block' ? blockFriend(friend) : removeFriend(friend)),
          () => { const c = confirm; setConfirm(null); if (c !== 'stop') navigate('/student/friends', { replace: true }) },
        )}
      />

      <Modal open={reporting} onClose={() => setReporting(false)} title="Report a problem" size="sm">
        <p className="text-[14px]" style={{ color: dim }}>Tell us what happened. We’ll see your last messages with {name}. If you’re worried, also tell a parent or your teacher.</p>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={4} className="mt-3 w-full rounded-xl p-3 text-[15px]" style={{ background: 'var(--clay-bg)', color: ink }} />
        <div className="mt-3"><BigButton disabled={busy} onClick={() => run(() => reportFriend(friend, reason), () => { setReporting(false); setReason(''); setSaid('Thanks. We’ll look into it.') })}>Send report</BigButton></div>
      </Modal>
    </div>
  )
}
