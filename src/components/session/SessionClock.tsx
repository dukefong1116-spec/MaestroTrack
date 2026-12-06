import { useId } from 'react'
import { motion } from 'framer-motion'

/** One colour per hour-long lap of free practice. */
const LAPS = ['var(--clay-accent)', '#7F9CF5', 'var(--clay-mint)', '#F5A15B', '#E98BC1']

function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${String(m).padStart(2, '0')}:${r}`
}

/** What the clock shows: the time, its caption, and how far round the light has come. */
export function clockFace(elapsedSec: number, mode: 'free' | 'timed', goalMin: number) {
  if (mode === 'timed' && goalMin > 0) {
    const goal = goalMin * 60
    if (elapsedSec < goal) {
      return { time: clock(goal - elapsedSec), sub: `left of ${goalMin} min`, p: elapsedSec / goal, color: 'var(--clay-accent)', base: null as string | null, over: false }
    }
    return { time: `+${clock(elapsedSec - goal)}`, sub: `${goalMin} min done · overtime`, p: 1, color: 'var(--clay-success-fg)', base: null, over: true }
  }
  const lap = Math.floor(elapsedSec / 3600)
  return {
    time: clock(elapsedSec),
    sub: lap > 0 ? `Free practice · lap ${lap + 1}` : 'Free practice',
    p: (elapsedSec % 3600) / 3600,
    color: LAPS[lap % LAPS.length],
    base: lap > 0 ? LAPS[(lap - 1) % LAPS.length] : null,
    over: false,
  }
}

/**
 * A thin circle around the time, with the time done glowing softly just
 * outside it. The glow is a blurred arc under a disc the colour of the
 * page, so only the outside shows. Progress is rounded so the (blurred)
 * arc is only redrawn when it has visibly moved.
 */
function Ring({ size, p, color, base, line }: { size: number; p: number; color: string; base: string | null; line: number }) {
  const id = useId().replace(/:/g, '')
  const q = Math.min(100, Math.round(p * 400) / 4)
  const lw = (line / size) * 100
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'visible', transform: 'rotate(-90deg)' }}>
      <defs>
        <filter id={`g${id}`} x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation={size < 100 ? 4 : 5} /></filter>
      </defs>
      {base && <circle cx="50" cy="50" r="49" fill="none" stroke={base} strokeWidth={size < 100 ? 14 : 10} filter={`url(#g${id})`} opacity=".55" />}
      {q > 0 && (
        <circle cx="50" cy="50" r="49" fill="none" stroke={color} strokeWidth={size < 100 ? 14 : 10} pathLength={100}
          strokeDasharray={`${q} 100`} strokeLinecap="round" filter={`url(#g${id})`} opacity=".9" />
      )}
      <circle cx="50" cy="50" r={49.4} fill="var(--clay-page)" stroke="var(--clay-ink)" strokeWidth={lw} />
    </svg>
  )
}

export default function SessionClock({
  elapsedSec, mode, goalMin, running, size, compact, onToggle,
}: {
  elapsedSec: number
  mode: 'free' | 'timed'
  goalMin: number
  running: boolean
  /** The ring's diameter, when not compact. */
  size: number
  /** A row with a small ring, when three or more tools need the room. */
  compact: boolean
  onToggle: () => void
}) {
  const f = clockFace(elapsedSec, mode, goalMin)
  const timeColor = f.over ? 'var(--clay-success-fg)' : 'var(--clay-ink)'
  if (compact) {
    return (
      <motion.button type="button" onClick={onToggle} whileTap={{ scale: 0.97 }} aria-label={running ? 'Pause the session' : 'Resume the session'}
        className="flex w-full items-center gap-4 rounded-[20px] px-3.5 py-2.5 text-left" style={{ background: 'var(--clay-bg-deep)' }}>
        <span className="relative block shrink-0" style={{ width: 54, height: 54 }}>
          <Ring size={54} p={f.p} color={f.color} base={f.base} line={1.5} />
        </span>
        <span className="flex flex-col">
          <span className="text-[32px] font-extrabold leading-none tabular-nums" style={{ letterSpacing: '-.02em', color: timeColor }}>{f.time}</span>
          <span className="mt-1 text-[12px] font-semibold" style={{ color: 'var(--clay-dim)' }}>{f.sub} · {running ? 'tap to pause' : 'paused'}</span>
        </span>
      </motion.button>
    )
  }
  return (
    <div className="flex justify-center">
      <motion.button type="button" onClick={onToggle} whileTap={{ scale: 0.97 }} aria-label={running ? 'Pause the session' : 'Resume the session'}
        className="relative" style={{ width: size, height: size }}>
        <Ring size={size} p={f.p} color={f.color} base={f.base} line={2} />
        <span className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-extrabold leading-none tabular-nums" style={{ fontSize: size >= 230 ? 54 : size >= 190 ? 44 : 36, letterSpacing: '-.02em', color: timeColor }}>{f.time}</span>
          <span className="mt-1.5 text-[12px] font-semibold" style={{ color: 'var(--clay-dim)' }}>{f.sub}</span>
          <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[.12em]" style={{ color: 'var(--clay-faint)' }}>{running ? 'tap to pause' : 'tap to resume'}</span>
        </span>
      </motion.button>
    </div>
  )
}
