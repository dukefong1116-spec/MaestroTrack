import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import Femata from '@/components/femata/Femata'
import { useAuthStore } from '@/stores/authStore'
import { useStreak } from '@/hooks/useStreak'
import { markQuest, questOptions, startQuest, type QuestOption } from '@/lib/firebase/friends'
import { addDays } from '@/lib/friends/duet'
import { QUESTS, SWAP_HOURS, goalFor, questOf, questRow, questShares, questText, type Quest, type QuestLevel } from '@/lib/friends/quests'
import type { Friendship } from '@/types'
import QuestIcon from './QuestIcon'
import { Chest, Grain, QuestRing, Staff, THEM, YOU, card } from './art'
import { Face, dim, firstOf, ink } from './bits'

const LEVEL: Record<QuestLevel, { label: string; color: string; bg: string; ink: string }> = {
  easy: { label: 'Easy', color: '#2FA36B', bg: 'linear-gradient(150deg,#E6F7EF,#C3EBD7)', ink: '#0E5A3A' },
  medium: { label: 'Medium', color: '#4BB6EC', bg: 'linear-gradient(150deg,#DDF0FF,#BFE2FB)', ink: '#0F3F69' },
  hard: { label: 'Hard', color: '#9B7BEA', bg: 'linear-gradient(150deg,#F1EAFF,#DCCDFB)', ink: '#53206E' },
}
const UNIT: Record<string, string> = { min: 'min', days: 'days', times: 'times', types: 'types', sessions: 'sessions' }
const DAY = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/**
 * The friend quest, on a friend's page: the one running (a ring of both
 * your parts around a chest), the chest opened once it's done, or this
 * week's three to pick from.
 */
export default function QuestCard({ f, friend }: { f: Friendship; friend: string }) {
  const profile = useAuthStore((s) => s.profile)
  const uid = profile?.uid ?? ''
  const { today } = useStreak()
  const q = questOf(f)
  const [picking, setPicking] = useState(false)
  const running = Boolean(q && today <= q.end)
  const fresh = Boolean(q && !q.done && running && q.at && Date.now() - Date.parse(q.at) < SWAP_HOURS * 3_600_000 && !Object.values(q.score ?? {}).some((n) => n > 0))

  if (q && running && !picking) {
    return q.done ? <Done q={q} f={f} friend={friend} onNext={() => setPicking(true)} /> : <Running q={q} f={f} friend={friend} uid={uid} today={today} onSwap={fresh ? () => setPicking(true) : undefined} />
  }
  return <Picker f={f} friend={friend} uid={uid} current={running && q ? q.type : undefined} onStarted={() => setPicking(false)} />
}

function Header({ right, dark }: { right?: string; dark?: boolean }) {
  return (
    <div className="relative flex items-center justify-between">
      <span className="rounded-full px-3 py-1 text-[11.5px] font-semibold tracking-[.12em]" style={dark ? { background: 'rgba(255,255,255,.12)', color: '#9AD3FF' } : { background: 'var(--clay-ink)', color: 'var(--clay-page)' }}>FRIEND QUEST</span>
      {right && <span className="text-[13px] font-medium" style={{ color: 'var(--clay-accent-ink)' }}>{right}</span>}
    </div>
  )
}

function Running({ q, f, friend, uid, today, onSwap }: { q: Quest; f: Friendship; friend: string; uid: string; today: string; onSwap?: () => void }) {
  const profile = useAuthStore((s) => s.profile)
  const [busy, setBusy] = useState(false)
  const person = f.people?.[friend]
  const name = firstOf(person)
  const def = QUESTS[q.type]
  const share = questShares(q, uid, friend)
  const s = q.score ?? {}
  const left = Math.max(1, Math.round((Date.parse(`${q.end}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000) + 1)
  const me = { name: profile?.displayName ?? 'You', avatar: profile?.avatar, instrument: profile?.instrument }
  const unit = UNIT[def.unit] ?? ''
  const forName = q.for === uid ? 'You' : name
  const title = questText(q.type, q.goal ?? goalFor(q, uid), forName)

  // The middle of the ring: the count toward one goal, or how far along.
  const centre = def.kind === 'sum' ? { n: (s[uid] ?? 0) + (s[friend] ?? 0), of: `of ${q.goal} ${unit}` }
    : def.kind === 'joint' ? { n: s.both ?? 0, of: `of ${q.goal} ${unit}` }
    : def.kind === 'for' ? { n: s[q.for ?? ''] ?? 0, of: `of ${q.goal} ${unit}` }
    : { n: `${Math.round(share.total * 100)}%`, of: 'of the way' }
  const row = (who: string, p: typeof me | typeof person, label: string, color: string) => {
    // The row itself fills, in their colour, with how far they are.
    const r = questRow(q, who)
    const value = !r ? '' : def.trust ? (r.n ? '✓' : '') : def.kind === 'sum' ? `${r.n} ${unit}` : `${Math.min(r.n, r.goal)}/${r.goal}`
    return (
      <div className="relative flex items-center gap-2.5 overflow-hidden rounded-[18px] px-3 py-2.5" style={{ background: 'color-mix(in srgb, var(--clay-surface) 80%, transparent)' }}>
        <span aria-hidden className="absolute inset-0 transition-transform duration-700" style={{ transform: `translateX(-${100 - (r?.fill ?? 0) * 100}%)`, background: `color-mix(in srgb, ${color} 32%, var(--clay-surface))` }} />
        <span className="relative inline-flex"><Face p={p} size={32} /></span>
        <span className="relative flex-1 truncate text-[15px] font-semibold" style={{ color: ink }}>{label}</span>
        <span className="relative text-[16px] font-semibold tabular-nums" style={{ color: ink }}>{value}</span>
      </div>
    )
  }

  // The week: who played each day, two halves of one bar.
  const days = Array.from({ length: 7 }, (_, i) => addDays(q.start, i))
  const played = (who: string, d: string) => (f.days?.[who] ?? []).includes(d)

  return (
    <div className="relative p-5" style={{ ...card, background: 'linear-gradient(160deg, color-mix(in srgb, var(--clay-accent) 8%, var(--clay-surface)) 0%, color-mix(in srgb, var(--clay-accent) 18%, var(--clay-surface)) 100%)' }}>
      <Grain o={0.06} />
      <Staff color="#A8DAF5" top={-30} o={0.3} notes={false} />
      <Header right={`${left} day${left === 1 ? '' : 's'} left`} />
      <p className="relative mt-3 text-[21px] font-semibold leading-tight" style={{ color: ink }}>{title}</p>
      <div className="relative mt-3 flex items-center gap-3">
        <div className="relative shrink-0">
          <QuestRing mine={share.mine} theirs={share.theirs} size={150} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <QuestIcon type={q.type} size={40} />
            <span className="mt-1 text-[22px] font-semibold leading-none tabular-nums" style={{ color: ink }}>{centre.n}</span>
            <span className="mt-1 text-[11px] font-medium leading-none" style={{ color: dim }}>{centre.of}</span>
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-2.5">
          {row(uid, me, 'You', YOU)}
          {row(friend, person, name, THEM)}
        </div>
      </div>
      <div className="relative mt-4 flex justify-between rounded-[20px] px-3 pb-2.5 pt-3" style={{ background: 'color-mix(in srgb, var(--clay-surface) 70%, transparent)' }}>
        {days.map((d) => {
          const dow = (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7
          const a = played(uid, d), b = played(friend, d)
          return (
            <span key={d} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="flex h-[52px] w-[14px] flex-col justify-end overflow-hidden rounded-full" style={{ background: 'var(--clay-line)' }}>
                {b && <span className="h-1/2 w-full" style={{ background: THEM }} />}
                {a && <span className="h-1/2 w-full" style={{ background: YOU }} />}
              </span>
              <span className="text-[11px] font-medium" style={{ color: d === today ? ink : dim }}>{DAY[dow]}</span>
            </span>
          )
        })}
      </div>
      {def.trust && !s[uid] && (
        <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { await markQuest(friend) } finally { setBusy(false) } }}
          className="relative mt-3 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full text-[16px] font-semibold disabled:opacity-50" style={{ background: 'var(--clay-accent)', color: 'var(--clay-on-accent)' }}>
          <Check size={19} strokeWidth={3} />I learned it
        </button>
      )}
      {onSwap && <button type="button" onClick={onSwap} className="relative mt-3 w-full text-center text-[13px] font-medium" style={{ color: 'var(--clay-accent-ink)' }}>Swap quest</button>}
    </div>
  )
}

function Done({ q, f, friend, onNext }: { q: Quest; f: Friendship; friend: string; onNext: () => void }) {
  const name = firstOf(f.people?.[friend])
  const reward = QUESTS[q.type]?.trust ? 'Quest badge' : q.level === 'hard' ? '+2 freezes each · gold badge' : q.level === 'medium' ? '+1 freeze each · Quest badge' : '+1 freeze each'
  return (
    <div className="relative overflow-hidden px-5 pb-5 pt-5 text-center" style={{ ...card, background: 'radial-gradient(120% 80% at 50% 30%, #1D3B6B 0%, #0E2347 70%)', color: '#F5F1E6' }}>
      <Grain o={0.14} blend="overlay" />
      <Header dark />
      <div className="relative mx-auto mt-1 w-fit"><Chest open size={120} /></div>
      <p className="relative text-[24px] font-semibold">You and {name} did it</p>
      <p className="relative mt-1 text-[14px] font-medium" style={{ color: '#FFD36B' }}>{reward}</p>
      <button type="button" onClick={onNext} className="relative mt-4 flex min-h-[50px] w-full items-center justify-center rounded-full text-[16px] font-semibold" style={{ background: 'var(--clay-accent)', color: 'var(--clay-on-accent)' }}>Pick the next quest</button>
    </div>
  )
}

function Picker({ f, friend, uid, current, onStarted }: { f: Friendship; friend: string; uid: string; current?: string; onStarted: () => void }) {
  const name = firstOf(f.people?.[friend])
  const [options, setOptions] = useState<QuestOption[] | null>(null)
  const [pick, setPick] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    questOptions(friend).then((o) => { if (live) { setOptions(o); setPick(Math.min(1, o.length - 1)) } }).catch((e) => live && setError((e as Error).message))
    return () => { live = false }
  }, [friend])

  async function begin() {
    const o = options?.[pick]
    if (!o) return
    setBusy(true); setError('')
    try { await startQuest(friend, o.type); onStarted() } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  return (
    <div>
      <div className="relative overflow-hidden px-5 pb-5 pt-5" style={{ ...card, background: 'linear-gradient(170deg,#1E3A6B 0%,#13284D 100%)' }}>
        <Grain o={0.16} blend="overlay" />
        <Staff color="#4F78BC" top={-20} o={0.5} />
        <div className="relative flex items-center gap-3">
          <div className="flex-1">
            <Header dark />
            <p className="mt-3 text-[21px] font-semibold leading-tight" style={{ color: '#F5F1E6' }}>Pick a quest<br />with {name}</p>
          </div>
          <Femata mood="excited" tone="glow" onDark size={88} />
        </div>
      </div>
      <div className="mt-3 space-y-3">
        {!options && !error && [0, 1, 2].map((i) => <div key={i} className="h-[100px] animate-pulse rounded-[26px]" style={{ background: 'var(--clay-bg)' }} />)}
        {options?.map((o, i) => {
          const def = QUESTS[o.type]
          const L = LEVEL[def.level]
          const on = i === pick
          const goal = o.goal ?? o.goals?.[uid] ?? def.goal ?? 0
          const forName = o.for === uid ? 'You' : name
          return (
            <button key={o.type} type="button" onClick={() => setPick(i)} aria-pressed={on} disabled={o.type === current}
              className="relative flex w-full items-center gap-3 overflow-hidden p-3.5 text-left disabled:opacity-50"
              style={{ ...card, background: L.bg, boxShadow: on ? `0 0 0 3px ${YOU}` : card.boxShadow }}>
              <Grain o={0.07} />
              <span className="relative flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-[20px]" style={{ background: 'rgba(255,255,255,.6)' }}><QuestIcon type={o.type} size={54} /></span>
              <span className="relative min-w-0 flex-1">
                <span className="mb-1 inline-block rounded-full px-2 py-0.5 text-[10.5px] font-semibold tracking-wider text-white" style={{ background: L.color }}>{L.label.toUpperCase()}</span>
                <span className="block text-[15.5px] leading-snug" style={{ color: L.ink }}>{questText(o.type, goal, forName)}</span>
              </span>
              <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full" style={on ? { background: YOU, color: '#fff' } : { boxShadow: `inset 0 0 0 2px ${L.ink}33` }}>{on && <Check size={16} strokeWidth={3.4} />}</span>
            </button>
          )
        })}
      </div>
      {options && options.length > 0 && (
        <button type="button" onClick={begin} disabled={busy || options[pick]?.type === current}
          className="mt-4 flex h-[54px] w-full items-center justify-center rounded-full text-[17px] font-semibold disabled:opacity-50"
          style={{ background: 'var(--clay-accent)', color: 'var(--clay-on-accent)' }}>
          Start quest · {name} joins in
        </button>
      )}
      {error && <p className="mt-2 text-center text-[13px]" style={{ color: 'var(--clay-danger-fg)' }}>{error}</p>}
    </div>
  )
}
