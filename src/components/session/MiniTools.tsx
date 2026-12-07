import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { motion, useMotionValue } from 'framer-motion'
import { haptic } from '@/lib/haptics'
import { playSessionChime } from '@/lib/utils/sound'

const LAST_KEY = 'femata_small_timer'

function readLast(): number {
  try { const n = Number(localStorage.getItem(LAST_KEY)); return n >= 5 && n <= 5 * 3600 ? n : 300 } catch { return 300 }
}

const SPOT_KEY = 'femata_float_'

function readSpot(id: string): { x: number; y: number } {
  try {
    const p = JSON.parse(localStorage.getItem(SPOT_KEY + id) ?? 'null') as { x: number; y: number } | null
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) return p
  } catch { /* storage unavailable: where it starts */ }
  return { x: 0, y: 0 }
}

/**
 * Lets a small tool be dragged anywhere on the screen, like Femata, and
 * remembers where it was left. A drag never counts as a tap on it.
 */
function Floating({ id, place, onDragStart, children }: { id: string; place: CSSProperties; onDragStart?: () => void; children: ReactNode }) {
  const start = useRef(readSpot(id)).current
  const x = useMotionValue(start.x)
  const y = useMotionValue(start.y)
  const bounds = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  return (
    <>
      <div ref={bounds} aria-hidden className="pointer-events-none fixed inset-0" style={{ zIndex: -1 }} />
      <motion.div
        drag
        dragConstraints={bounds}
        dragElastic={0.12}
        dragMomentum={false}
        onPointerDownCapture={() => { moved.current = false }}
        onDragStart={() => { moved.current = true; haptic('pick'); onDragStart?.() }}
        onDragEnd={() => {
          haptic('drop')
          try { localStorage.setItem(SPOT_KEY + id, JSON.stringify({ x: x.get(), y: y.get() })) } catch { /* not remembered */ }
        }}
        onClickCapture={(e) => { if (moved.current) { e.stopPropagation(); e.preventDefault() } }}
        whileDrag={{ scale: 1.08 }}
        className="fixed z-20 touch-none"
        style={{ x, y, ...place }}
      >
        {children}
      </motion.div>
    </>
  )
}

/** Paper grain, faint, for the timer's note and the counter's clay. */
const GRAIN = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .09 0'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)'/%3E%3C/svg%3E\")"

/** The timer's look: a blue sticky note with paper grain. */
const STICKY: CSSProperties = {
  backgroundColor: 'color-mix(in srgb, var(--clay-accent) 42%, white)',
  backgroundImage: GRAIN,
  color: 'var(--clay-ink)',
  boxShadow: '0 6px 14px -6px color-mix(in srgb, var(--clay-accent-ink) 55%, transparent), inset 0 1px 0 rgba(255,255,255,.6)',
}

/** The counter's look: a squishy jelly button of blue clay. */
const JELLY: CSSProperties = {
  backgroundColor: 'var(--clay-accent)',
  backgroundImage: GRAIN,
  color: 'var(--clay-on-accent)',
  boxShadow: 'inset 0 -6px 10px rgba(0,0,0,.12), inset 0 4px 8px rgba(255,255,255,.5), 0 8px 16px -6px color-mix(in srgb, var(--clay-accent) 60%, transparent)',
  WebkitTouchCallout: 'none',
}

function mmss(sec: number) {
  const s = Math.max(0, Math.ceil(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * A small countdown beside the session clock: 5 minutes the first time,
 * then whatever was set last. Tap the time to set it; the button starts
 * and pauses. Chimes and buzzes at zero. Nothing is saved but the length.
 */
export function SmallTimer({ place }: { place: CSSProperties }) {
  const [length, setLength] = useState(readLast)
  const [left, setLeft] = useState(length)
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [editing, setEditing] = useState(false)
  const [mins, setMins] = useState('')
  const [secs, setSecs] = useState('')
  const [, tick] = useState(0)

  useEffect(() => {
    if (endsAt === null) return
    const id = setInterval(() => {
      const rest = (endsAt - Date.now()) / 1000
      if (rest <= 0) {
        setEndsAt(null)
        setLeft(0)
        haptic('success')
        try { navigator.vibrate?.([200, 100, 200]) } catch { /* no vibration */ }
        playSessionChime(undefined, 1)
      } else tick((n) => n + 1)
    }, 250)
    return () => clearInterval(id)
  }, [endsAt])

  const shown = endsAt !== null ? (endsAt - Date.now()) / 1000 : left
  const toggle = () => {
    haptic('tap')
    if (endsAt !== null) { setLeft((endsAt - Date.now()) / 1000); setEndsAt(null); return }
    const from = left > 0 ? left : length
    setLeft(from)
    setEndsAt(Date.now() + from * 1000)
  }
  const edit = () => {
    setMins(String(Math.floor(length / 60)))
    setSecs(String(length % 60).padStart(2, '0'))
    setEditing(true)
  }
  const commit = () => {
    setEditing(false)
    const sec = Math.round((Number(mins) || 0) * 60 + Math.min(59, Number(secs) || 0))
    if (sec < 5 || sec > 5 * 3600) return
    setLength(sec)
    setLeft(sec)
    setEndsAt(null)
    try { localStorage.setItem(LAST_KEY, String(sec)) } catch { /* not remembered */ }
  }

  const field = 'w-[38px] bg-transparent text-center text-[22px] font-semibold tabular-nums outline-none'
  const keys = (e: React.KeyboardEvent) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false) }
  return (
    <Floating id="timer" place={place}>
      <div className="flex h-[48px] items-center gap-2 rounded-[var(--clay-r-md)] pl-3.5 pr-2.5" style={STICKY}>
        {editing ? (
          <>
            <input autoFocus type="number" inputMode="numeric" min={0} max={300} value={mins} onChange={(e) => setMins(e.target.value.slice(0, 3))}
              onFocus={(e) => e.target.select()} onKeyDown={keys} aria-label="Minutes" className={field} style={{ color: 'var(--clay-ink)' }} />
            <span className="-mx-1.5 text-[22px] font-semibold" style={{ color: 'var(--clay-accent-ink)' }}>:</span>
            <input type="number" inputMode="numeric" min={0} max={59} value={secs} onChange={(e) => setSecs(e.target.value.slice(0, 2))}
              onFocus={(e) => e.target.select()} onKeyDown={keys} aria-label="Seconds" className={field} style={{ color: 'var(--clay-ink)' }} />
            <button type="button" onClick={commit} aria-label="Set the small timer"
              className="grid h-8 w-8 place-items-center rounded-full" style={{ background: 'var(--clay-accent)', color: 'var(--clay-on-accent)' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12l5 5L20 7" /></svg>
            </button>
          </>
        ) : (
          <>
            <button type="button" aria-label="Small timer — tap the time to set it" onClick={edit}
              className="text-[22px] font-semibold tabular-nums" style={{ color: shown <= 0 ? 'var(--clay-accent-ink)' : 'var(--clay-ink)' }}>
              {mmss(shown)}
            </button>
            <button type="button" onClick={toggle} aria-label={endsAt !== null ? 'Pause the small timer' : 'Start the small timer'}
              className="grid h-7 w-7 place-items-center rounded-full" style={{ color: 'var(--clay-accent-ink)' }}>
              <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden>
                {endsAt !== null ? <path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" /> : <path d="M8 5v14l11-7z" fill="currentColor" />}
              </svg>
            </button>
          </>
        )}
      </div>
    </Floating>
  )
}

/**
 * A counter for repetitions: tap to add one, hold to start again. A buzz
 * on every tap. Nothing is saved.
 */
export function Counter({ place }: { place: CSSProperties }) {
  const [n, setN] = useState(0)
  const hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const held = useRef(false)
  useEffect(() => () => clearTimeout(hold.current), [])
  return (
    <Floating id="counter" place={place} onDragStart={() => clearTimeout(hold.current)}>
    <button
      type="button"
      aria-label={`Counter, ${n}. Tap to count, hold to reset`}
      onPointerDown={() => {
        held.current = false
        clearTimeout(hold.current)
        hold.current = setTimeout(() => { held.current = true; setN(0); haptic('pause') }, 550)
      }}
      onPointerUp={() => clearTimeout(hold.current)}
      onPointerLeave={() => clearTimeout(hold.current)}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (held.current) return; setN((x) => x + 1); haptic('tap') }}
      className="grid h-16 w-16 select-none place-items-center rounded-full text-[22px] font-semibold tabular-nums transition-transform active:scale-[.92]"
      style={JELLY}
    >
      {n}
    </button>
    </Floating>
  )
}
