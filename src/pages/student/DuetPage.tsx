import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { Bell, Check, ChevronLeft, MessageCircle, MoreHorizontal } from 'lucide-react'
import StreakFlame from '@/components/icons/StreakFlame'
import ConfirmSheet from '@/components/ui/ConfirmSheet'
import QuestCard from '@/components/friends/QuestCard'
import Modal from '@/components/ui/Modal'
import { BigButton, Chip, Face, alreadyNudged, dim, duetView, firstOf, ink, nudgeAgain, nudgeLeft } from '@/components/friends/bits'
import { FreezeArt, Grain, Pips, SplitFlame, Staff, Stopwatch, TrophyArt, WASH, card } from '@/components/friends/art'
import { useNudge } from '@/components/friends/NudgeSheet'
import { useAuthStore } from '@/stores/authStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { useStreak } from '@/hooks/useStreak'
import { blockFriend, removeFriend, reportFriend, setDuet } from '@/lib/firebase/friends'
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
  const nudge = useNudge(friend, f?.people?.[friend], f?.duet?.on ? f.duet.count ?? 0 : 0)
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

  async function run(fn: () => Promise<unknown>, after?: () => void) {
    setBusy(true)
    try { await fn(); after?.() } catch (e) { setSaid((e as Error).message) }
    setBusy(false)
  }

  const togetherDays = (f.days?.[uid] ?? []).filter((d) => (f.days?.[friend] ?? []).includes(d)).length
  const since = v.on && f.duet?.startedAt ? new Date(`${f.duet.startedAt}T12:00:00Z`).toLocaleDateString([], { month: 'short', day: 'numeric' }) : null
  const end = new Date(); end.setHours(24, 0, 0, 0)
  const mins = Math.max(0, Math.round((end.getTime() - Date.now()) / 60_000))
  const nudges = nudgeLeft(f, uid, friend)
  const { left } = nudges
  const nudged = alreadyNudged(nudges)
  const status = v.me && v.them ? 'Both played today' : v.me ? 'Your half is lit' : v.them ? 'Your turn' : 'Nobody’s played yet'
  const sub = v.me && v.them ? 'See you tomorrow' : v.me ? `${name} hasn’t played yet` : v.them ? `${name} played today` : 'Play 10 minutes today'
  const round = 'flex h-11 w-11 items-center justify-center rounded-full'
  const roundStyle = { background: 'color-mix(in srgb, var(--clay-surface) 85%, transparent)', color: ink }

  return (
    <div className="relative -mx-6 -mt-8 min-h-full overflow-hidden px-5 pb-10 pt-[calc(8px+env(safe-area-inset-top))] lg:mx-0 lg:mt-[env(safe-area-inset-top)] lg:pt-8 lg:max-w-xl lg:rounded-[var(--clay-r-lg)] lg:px-8" style={{ background: WASH }}>
      <Grain o={0.05} />
      <Staff color="#7CCBF5" top="calc(60px + env(safe-area-inset-top))" o={0.35} />
      <div className="relative flex items-center justify-between gap-2">
        <button type="button" onClick={() => navigate('/student/friends')} aria-label="Back to Friends" className={round} style={roundStyle}><ChevronLeft size={24} /></button>
        <p className="truncate text-[16px] font-semibold" style={{ color: ink }}>Duet with {name}</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => navigate(`/student/friends/${friend}/chat`)} aria-label={`Message ${name}`} className={round} style={roundStyle}><MessageCircle size={20} /></button>
          <button type="button" onClick={() => setMenu(true)} aria-label="More" className={round} style={roundStyle}><MoreHorizontal size={22} /></button>
        </div>
      </div>

      <div className="relative mt-5 flex flex-col items-center text-center">
        <div className="flex items-center">
          <span className="inline-flex rounded-full" style={{ boxShadow: '0 0 0 4px var(--clay-surface)' }}><Face p={v.person} size={78} /></span>
          <span className="relative z-10 -mx-2"><SplitFlame left={v.on && v.them} right={v.on && v.me} size={124} streak={Math.max(1, v.count)} still={false} /></span>
          <span className="inline-flex rounded-full" style={{ boxShadow: '0 0 0 4px var(--clay-surface)' }}><Face p={me} size={78} /></span>
        </div>
        {v.on ? (
          <>
            <p className="mt-3 flex items-baseline gap-2"><span className="text-[60px] font-bold leading-none tabular-nums" style={{ color: ink }}>{v.count}</span><span className="text-[22px] font-semibold" style={{ color: ink }}>day duet</span></p>
            <div className="mt-3 flex gap-2">
              {v.best > 0 && <span className="rounded-full px-3.5 py-1.5 text-[13px] font-medium" style={{ background: 'var(--clay-surface)', color: 'var(--clay-accent-ink)' }}>Best {v.best}</span>}
              {since && <span className="rounded-full px-3.5 py-1.5 text-[13px] font-medium" style={{ background: 'var(--clay-surface)', color: 'var(--clay-accent-ink)' }}>Since {since}</span>}
            </div>
          </>
        ) : (
          <>
            <p className="mt-3 text-[24px] font-semibold" style={{ color: ink }}>You and {name}</p>
            <div className="mt-4">
              {v.invite === 'me' ? <p className="text-[14px] font-medium" style={{ color: dim }}>Duet invite sent</p>
                : <Chip kind="solid" onClick={() => run(() => setDuet(friend, true))} disabled={busy}>{v.invite === 'them' ? `Start the duet with ${name}` : 'Start a duet streak'}</Chip>}
            </div>
          </>
        )}
      </div>

      {v.on && (
        <div className="relative mt-6 p-4" style={card}>
          <div className="flex items-center gap-3">
            <span className="inline-flex rounded-full"><Face p={v.them ? me : v.person} size={36} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-[17px] font-semibold" style={{ color: ink }}>{status}</p>
              <p className="truncate text-[13.5px]" style={{ color: dim }}>{sub}</p>
            </div>
            {!(v.me && v.them) && <div className="text-right"><p className="text-[12px] font-medium" style={{ color: 'var(--clay-accent-ink)' }}>ends in</p><p className="text-[20px] font-semibold tabular-nums" style={{ color: 'var(--clay-accent-ink)' }}>{Math.floor(mins / 60)}h {mins % 60}m</p></div>}
          </div>
          {!v.me && <button type="button" onClick={() => navigate('/student/session')} className="mt-3.5 flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full text-[17px] font-semibold" style={{ background: 'var(--clay-accent)', color: 'var(--clay-on-accent)' }}>Practise now</button>}
          {v.me && !v.them && (
            <div className="mt-3.5 flex items-center gap-3">
              <button type="button" onClick={nudge.nudge} disabled={nudge.busy || nudged} className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-full text-[17px] font-semibold" style={nudged ? { background: 'var(--clay-bg-deep)', color: dim } : { background: 'var(--clay-accent)', color: 'var(--clay-on-accent)' }}>{nudged ? <><Check size={19} />Already nudged</> : <><Bell size={19} />Nudge {name}</>}</button>
              <span className="flex w-[52px] flex-col items-center gap-1"><Pips left={left} /><span className="text-[12px] font-medium" style={{ color: dim }}>{left} left</span></span>
            </div>
          )}
          {(nudge.said || (v.me && !v.them && nudged)) && <p className="mt-2 text-center text-[13px] font-medium" style={{ color: dim }}>{nudge.said || nudgeAgain(nudges)}</p>}
        </div>
      )}

      <div className="relative mt-3 px-3 py-3.5" style={card}>
        <div className="relative flex justify-between">
          <span aria-hidden className="absolute left-[7%] right-[7%] top-[19px] h-[3px] rounded-full" style={{ background: 'var(--clay-line)' }} />
          {week.map((w, i) => {
            const both = w.mine && w.theirs
            return (
              <span key={i} className="relative flex flex-1 flex-col items-center gap-1.5">
                <span className="flex h-[40px] w-[40px] items-center justify-center rounded-full" style={{ background: 'var(--clay-surface)', boxShadow: i === dow ? '0 0 0 3px var(--clay-accent)' : '0 0 0 1.5px var(--clay-line)' }}>
                  {i === dow && v.on ? <SplitFlame left={w.theirs} right={w.mine} size={26} streak={Math.max(1, v.count)} />
                    : <StreakFlame streak={both ? Math.max(1, v.count) : 0} size={24} state={both ? 'lit' : 'unlit'} still />}
                </span>
                <span className="text-[11.5px] font-medium" style={{ color: i === dow ? ink : dim }}>{w.d}</span>
              </span>
            )
          })}
        </div>
      </div>

      <div className="relative mt-3 grid grid-cols-3 gap-2.5">
        {[
          { icon: <FreezeArt />, v: String(streak.held), k: streak.held === 1 ? 'Freeze' : 'Freezes' },
          { icon: <Stopwatch />, v: `${togetherDays}`, k: 'Days together' },
          { icon: <TrophyArt />, v: next ? `Day ${next}` : `${v.count}`, k: next ? 'Next badge' : 'Days' },
        ].map((x) => (
          <div key={x.k} className="flex flex-col items-center px-2 py-3.5" style={card}>
            {x.icon}
            <p className="mt-1.5 text-[19px] font-semibold tabular-nums" style={{ color: ink }}>{x.v}</p>
            <p className="text-[12.5px] font-medium" style={{ color: dim }}>{x.k}</p>
          </div>
        ))}
      </div>

      <div className="relative mt-3"><QuestCard f={f} friend={friend} /></div>

      {said && <p className="relative mt-3 text-center text-[13px]" style={{ color: dim }}>{said}</p>}
      {nudge.sheet}

      <Modal open={menu} onClose={() => setMenu(false)} title={name} size="sm">
        <div className="space-y-2">
          {v.on && <button type="button" className="w-full rounded-xl px-4 py-3 text-left text-[15px] font-medium" style={{ background: 'var(--clay-bg)', color: ink }} onClick={() => { setMenu(false); setConfirm('stop') }}>Stop the duet streak</button>}
          <button type="button" className="w-full rounded-xl px-4 py-3 text-left text-[15px] font-medium" style={{ background: 'var(--clay-bg)', color: ink }} onClick={() => { setMenu(false); setConfirm('remove') }}>Remove friend</button>
          <button type="button" className="w-full rounded-xl px-4 py-3 text-left text-[15px] font-medium" style={{ background: 'var(--clay-bg)', color: 'var(--clay-danger-fg)' }} onClick={() => { setMenu(false); setConfirm('block') }}>Block {name}</button>
          <button type="button" className="w-full rounded-xl px-4 py-3 text-left text-[15px] font-medium" style={{ background: 'var(--clay-bg)', color: 'var(--clay-danger-fg)' }} onClick={() => { setMenu(false); setReporting(true) }}>Report a problem</button>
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
