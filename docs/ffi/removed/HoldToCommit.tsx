// Removed 2026-12-30: replaced by TapToCommit (src/components/onboarding/stage.tsx).
// Was in stage.tsx; used by SetupPage and TeacherSetupPage's commit step.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft } from 'lucide-react'

/**
 * Press and hold to commit: the ring fills while held and drains back if
 * let go early. Keyboard: hold Space or Enter.
 */
export function HoldToCommit({ onDone, children, ms = 1600 }: { onDone: () => void; children: ReactNode; ms?: number }) {
  const [p, setP] = useState(0)
  const [pressed, setPressed] = useState(false)
  const dir = useRef(0)
  const done = useRef(false)
  const pRef = useRef(0)
  const raf = useRef(0)
  const last = useRef(0)
  const quarter = useRef(0)
  const finish = useRef(onDone)
  finish.current = onDone

  const loop = (t: number) => {
    const dt = last.current ? t - last.current : 16
    last.current = t
    const next = Math.max(0, Math.min(1, pRef.current + dir.current * dt / (dir.current > 0 ? ms : 450)))
    pRef.current = next
    setP(next)
    const q = Math.floor(next * 4)
    if (q > quarter.current && dir.current > 0) { try { navigator.vibrate?.(12) } catch { /* not on this device */ } }
    quarter.current = q
    if (next >= 1 && !done.current) {
      done.current = true
      dir.current = 0
      setPressed(false)
      try { navigator.vibrate?.(40) } catch { /* not on this device */ }
      finish.current()
    }
    if ((dir.current > 0 && next < 1) || (dir.current < 0 && next > 0)) raf.current = requestAnimationFrame(loop)
    else { raf.current = 0; last.current = 0 }
  }
  const go = (d: number) => {
    if (done.current) return
    dir.current = d
    setPressed(d > 0)
    if (!raf.current) raf.current = requestAnimationFrame(loop)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const R = 76, LEN = 2 * Math.PI * R
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Press and hold to commit"
      className="relative h-[190px] w-[190px] cursor-pointer select-none outline-none [touch-action:none] [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-[#3DB5F5] focus-visible:ring-offset-4 focus-visible:ring-offset-[#0E1626] rounded-full"
      onPointerDown={(e) => { e.preventDefault(); go(1) }}
      onPointerUp={() => go(-1)}
      onPointerLeave={() => go(-1)}
      onPointerCancel={() => go(-1)}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); go(1) } }}
      onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') go(-1) }}
    >
      <svg viewBox="0 0 170 170" className="absolute inset-0 h-full w-full -rotate-90">
        <circle cx="85" cy="85" r={R} fill="none" stroke={STAGE.ink3} strokeWidth="14" />
        <circle cx="85" cy="85" r={R} fill="none" stroke={STAGE.sky} strokeWidth="14" strokeLinecap="round" strokeDasharray={LEN} strokeDashoffset={LEN * (1 - p)} />
      </svg>
      <div
        className="absolute inset-[24px] grid place-items-center rounded-full transition-transform duration-200"
        style={{ background: STAGE.ink2, transform: pressed ? 'scale(.94)' : 'none' }}
      >
        {children}
      </div>
    </div>
  )
}

