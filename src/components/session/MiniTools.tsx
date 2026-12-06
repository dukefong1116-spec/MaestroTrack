import { useEffect, useRef, useState } from 'react'
import { haptic } from '@/lib/haptics'
import { playSessionChime } from '@/lib/utils/sound'

const LAST_KEY = 'femata_small_timer'

function readLast(): number {
  try { const n = Number(localStorage.getItem(LAST_KEY)); return n >= 5 && n <= 5 * 3600 ? n : 300 } catch { return 300 }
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
export function SmallTimer() {
  const [length, setLength] = useState(readLast)
  const [left, setLeft] = useState(length)
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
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
  const commit = () => {
    setEditing(false)
    const [m, s] = draft.split(':').map((x) => Number(x))
    const sec = Math.round((Number.isFinite(m) ? m : 0) * 60 + (Number.isFinite(s) ? s : 0))
    if (sec < 5 || sec > 5 * 3600) return
    setLength(sec)
    setLeft(sec)
    setEndsAt(null)
    try { localStorage.setItem(LAST_KEY, String(sec)) } catch { /* not remembered */ }
  }

  return (
    <div className="flex h-[46px] items-center gap-2 rounded-[14px] pl-3.5 pr-2.5" style={{ boxShadow: 'inset 0 0 0 2px var(--clay-ink)', background: 'var(--clay-page)' }}>
      {editing ? (
        <input autoFocus inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false) }}
          aria-label="Set the small timer, minutes" placeholder="min"
          className="w-[64px] bg-transparent text-[22px] font-extrabold tabular-nums outline-none" style={{ color: 'var(--clay-ink)' }} />
      ) : (
        <button type="button" aria-label="Small timer — tap the time to set it" onClick={() => { setDraft(String(Math.round(length / 60))); setEditing(true) }}
          className="text-[22px] font-extrabold tabular-nums" style={{ color: shown <= 0 ? 'var(--clay-accent-ink)' : 'var(--clay-ink)' }}>
          {mmss(shown)}
        </button>
      )}
      <button type="button" onClick={toggle} aria-label={endsAt !== null ? 'Pause the small timer' : 'Start the small timer'}
        className="grid h-7 w-7 place-items-center rounded-full" style={{ color: 'var(--clay-dim)' }}>
        <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden>
          {endsAt !== null ? <path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" /> : <path d="M8 5v14l11-7z" fill="currentColor" />}
        </svg>
      </button>
    </div>
  )
}

/**
 * A counter for repetitions: tap to add one, hold to start again. A buzz
 * on every tap. Nothing is saved.
 */
export function Counter() {
  const [n, setN] = useState(0)
  const hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const held = useRef(false)
  useEffect(() => () => clearTimeout(hold.current), [])
  return (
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
      className="grid h-14 w-14 select-none place-items-center rounded-full text-[21px] font-black tabular-nums"
      style={{ background: 'var(--clay-page)', border: '5px solid #8C8AD6', boxShadow: '0 0 0 6px color-mix(in srgb, #8C8AD6 25%, transparent)', color: 'var(--clay-ink)', WebkitTouchCallout: 'none' }}
    >
      {n}
    </button>
  )
}
