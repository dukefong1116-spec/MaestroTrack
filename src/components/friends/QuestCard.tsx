import { useState } from 'react'
import { motion } from 'framer-motion'
import { Trophy } from 'lucide-react'
import Femata from '@/components/femata/Femata'
import { useAuthStore } from '@/stores/authStore'
import { useStreak } from '@/hooks/useStreak'
import { startQuest } from '@/lib/firebase/friends'
import { addDays } from '@/lib/friends/duet'
import type { Friendship } from '@/types'
import { BigButton, FRIEND_DOT, Face, accent, dim, firstOf, ink } from './bits'

const W = 300
const H = 92
const A = 16
/** The trail: a gentle wave from start to the trophy. */
const at = (t: number) => ({ x: 18 + t * (W - 54), y: H / 2 + A * Math.sin(t * Math.PI * 2) })
const TRAIL = Array.from({ length: 61 }, (_, i) => at(i / 60))
const d = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

/**
 * This week's friend quest, on the friend's page: minutes the two of you
 * play together, Monday to Sunday, as a glowing trail to a trophy with
 * checkpoints that light up, or the card that starts one.
 */
export default function QuestCard({ f, friend, compact = false }: { f: Friendship; friend: string; compact?: boolean }) {
  const profile = useAuthStore((s) => s.profile)
  const uid = profile?.uid ?? ''
  const { today } = useStreak()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const person = f.people?.[friend]
  const name = firstOf(person)
  const dow = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7
  const monday = addDays(today, -dow)
  const q = f.quest?.week === monday ? f.quest : null
  const mine = q?.minutes?.[uid] ?? 0
  const theirs = q?.minutes?.[friend] ?? 0
  const total = mine + theirs
  const t = q ? Math.min(1, total / Math.max(1, q.goal)) : 0
  const head = at(t)
  const left = 6 - dow
  const fmt = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString([], { month: 'short', day: 'numeric' })
  const me = { name: profile?.displayName ?? 'You', avatar: profile?.avatar, instrument: profile?.instrument }

  async function begin() {
    setBusy(true); setError('')
    try { await startQuest(friend) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  return (
    <div className="relative overflow-hidden rounded-2xl px-4 py-4" style={{ background: 'linear-gradient(155deg,#FFF1DA 0%,#FFF9F0 45%,var(--clay-surface) 100%)', border: '1px solid rgba(255,138,61,.22)' }}>
      <span aria-hidden className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full" style={{ background: 'radial-gradient(circle, rgba(255,200,92,.35), transparent 70%)' }} />
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-baseline gap-2"><span className="text-xs font-bold uppercase tracking-widest" style={{ color: '#C2650A' }}>Friend quest</span><span className="text-[12px]" style={{ color: dim }}>{fmt(monday)} – {fmt(addDays(monday, 6))}</span></p>
        {q && <span className="shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-bold" style={q.done ? { background: 'rgba(75,192,142,.14)', color: 'var(--clay-success-fg)' } : { background: 'rgba(255,138,61,.14)', color: '#C2650A' }}>{q.done ? 'Done! 🎉' : `${left} day${left === 1 ? '' : 's'} left`}</span>}
      </div>

      {q ? (
        <>
          <p className="mt-1.5 leading-none"><span className="text-[40px] font-extrabold tabular-nums" style={{ color: '#E8730C' }}>{total}</span><span className="text-[16px] font-bold" style={{ color: dim }}> / {q.goal} min together</span></p>
          <div className="relative mt-2" style={{ aspectRatio: `${W} / ${H}` }}>
            <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full overflow-visible">
              <defs>
                <linearGradient id="quest-fill" x1="0" x2="1"><stop offset="0" stopColor="#FFC85C" /><stop offset="1" stopColor="#FF8A3D" /></linearGradient>
                <filter id="quest-glow" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="3" /></filter>
              </defs>
              <path d={d(TRAIL)} fill="none" stroke="#FFE3C2" strokeWidth="9" strokeLinecap="round" />
              <motion.path d={d(TRAIL)} fill="none" stroke="url(#quest-fill)" strokeWidth="9" strokeLinecap="round" filter="url(#quest-glow)" opacity={0.45}
                initial={{ pathLength: 0 }} animate={{ pathLength: t }} transition={{ duration: 1.2, ease: 'easeOut' }} />
              <motion.path d={d(TRAIL)} fill="none" stroke="url(#quest-fill)" strokeWidth="9" strokeLinecap="round"
                initial={{ pathLength: 0 }} animate={{ pathLength: t }} transition={{ duration: 1.2, ease: 'easeOut' }} />
              {[0.25, 0.5, 0.75].map((c) => {
                const p = at(c)
                const lit = t >= c
                return (
                  <g key={c} transform={`translate(${p.x} ${p.y})`}>
                    <circle r="9.5" fill={lit ? '#FFC85C' : '#FFFFFF'} stroke={lit ? '#FF8A3D' : '#FFD3A8'} strokeWidth="2" />
                    <path d="M0,-4.6 L1.35,-1.4 L4.6,-1.2 L2.1,1 L2.9,4.3 L0,2.5 L-2.9,4.3 L-2.1,1 L-4.6,-1.2 L-1.35,-1.4 Z" fill={lit ? '#FFFFFF' : '#FFC18A'} />
                  </g>
                )
              })}
            </svg>
            <span className="absolute flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
              style={{ left: `${(at(1).x / W) * 100}%`, top: `${(at(1).y / H) * 100}%`, background: q.done ? '#FFC85C' : '#FFF0DC', boxShadow: q.done ? '0 0 16px rgba(255,170,60,.6)' : 'inset 0 0 0 1.5px #FFD3A8' }}>
              <Trophy size={18} color={q.done ? '#FFFFFF' : '#F0A04B'} />
            </span>
            <motion.span className="absolute flex -translate-x-1/2 -translate-y-1/2" initial={{ left: `${(at(0).x / W) * 100}%`, top: `${(at(0).y / H) * 100}%` }}
              animate={{ left: `${(head.x / W) * 100}%`, top: `${(head.y / H) * 100}%` }} transition={{ duration: 1.2, ease: 'easeOut' }}>
              <span className="rounded-full" style={{ boxShadow: '0 0 0 2px var(--clay-surface)' }}><Face p={me} size={26} /></span>
              <span className="-ml-2 rounded-full" style={{ boxShadow: '0 0 0 2px var(--clay-surface)' }}><Face p={person} size={26} /></span>
            </motion.span>
          </div>
          <div className="mt-1 flex items-center gap-4 text-[13px] font-bold" style={{ color: ink }}>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: accent }} />You {mine}</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: FRIEND_DOT }} />{name} {theirs}</span>
          </div>
          {!q.done && !compact && (
            <div className="mt-3 flex items-center gap-2.5 rounded-xl px-3 py-2.5" style={{ background: 'var(--clay-accent-soft)' }}>
              <Femata mood="focused" size={40} />
              <p className="flex-1 text-[13px] leading-snug" style={{ color: 'var(--clay-accent-ink)' }}>About <b>{Math.ceil(Math.max(0, q.goal - total) / Math.max(1, left + 1))} min a day</b> between you finishes it by Sunday.</p>
            </div>
          )}
        </>
      ) : (
        <div className="mt-2 flex items-center gap-3">
          <Femata mood="excited" size={64} />
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-bold leading-tight" style={{ color: ink }}>A goal for you and {name}</p>
            <p className="mt-0.5 text-[12.5px]" style={{ color: dim }}>A week’s minutes together. Everything you both play counts.</p>
          </div>
        </div>
      )}
      {!q && !compact && (dow > 2
        ? <p className="mt-3 text-[13px]" style={{ color: dim }}>Quests start Monday to Wednesday. Come back on Monday!</p>
        : <div className="mt-3"><BigButton onClick={begin} disabled={busy}>Start this week’s quest</BigButton></div>)}
      {error && <p className="mt-2 text-[13px]" style={{ color: 'var(--clay-danger-fg)' }}>{error}</p>}
    </div>
  )
}
