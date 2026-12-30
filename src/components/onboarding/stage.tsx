import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft } from 'lucide-react'
import Femata, { type FemataMood, type FemataTone } from '@/components/femata/Femata'
import { haptic } from '@/lib/haptics'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'

/**
 * The first-run screens' own world: a navy stage with blue stave lines
 * glowing behind Femata ("Night stave"). Fixed colours on purpose — these
 * screens look the same whatever theme the app is later set to.
 */
export const STAGE = {
  ink: '#0E1626', ink2: '#18233A', ink3: '#25324D', sky: '#3DB5F5', skyDeep: '#1F8FD1',
  cream: '#F5F7FB', muted: '#9AA8C0',
}

export function Stage({ children, staff = false }: { children: ReactNode; staff?: boolean }) {
  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col overflow-hidden"
      style={{
        background: `radial-gradient(120% 70% at 50% 34%, #1D3B6B 0%, ${STAGE.ink} 62%)`,
        color: STAGE.cream,
        fontFamily: 'var(--clay-font)',
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      <div aria-hidden className="pointer-events-none absolute -left-[120px] -top-[90px] h-[300px] w-[300px] rounded-full" style={{ background: '#1B2F52' }} />
      <div aria-hidden className="pointer-events-none absolute -right-[120px] bottom-[18%] h-[280px] w-[280px] rounded-full" style={{ background: '#1B2F52' }} />
      {staff && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background: 'repeating-linear-gradient(180deg, transparent 0 26px, rgba(61,181,245,.2) 26px 27.5px)',
            WebkitMaskImage: 'linear-gradient(180deg, transparent 12%, #000 30%, #000 52%, transparent 70%)',
            maskImage: 'linear-gradient(180deg, transparent 12%, #000 30%, #000 52%, transparent 70%)',
          }}
        />
      )}
      <div className="relative mx-auto flex w-full max-w-[460px] flex-1 flex-col px-5 pb-4 pt-3 min-h-0">{children}</div>
    </div>
  )
}

/** The back arrow and how far along the setup is. */
export function TopBar({ progress, onBack }: { progress: number; onBack?: () => void }) {
  return (
    <div className="flex items-center gap-3 py-2">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        className="-ml-1 grid h-9 w-9 place-items-center rounded-full transition-opacity active:opacity-60"
        style={{ visibility: onBack ? 'visible' : 'hidden', color: STAGE.cream }}
      >
        <ChevronLeft size={26} />
      </button>
      <div className="h-[10px] flex-1 overflow-hidden rounded-full" style={{ background: STAGE.ink3 }}>
        <div
          className="h-full rounded-full transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${100 - Math.max(4, progress * 100)}%)`, background: STAGE.sky }}
        />
      </div>
      <span className="w-9" />
    </div>
  )
}

/** Femata asking the question, in a speech bubble. */
export function Ask({ mood = 'happy', children }: { mood?: FemataMood; children: ReactNode }) {
  return (
    <div className="mb-5 mt-2 flex items-center gap-2.5">
      <Femata mood={mood} tone="glow" onDark size={66} className="shrink-0" />
      <div
        className="relative flex-1 rounded-[18px] px-4 py-3 text-center text-[16px] font-extrabold leading-snug"
        style={{ border: `2px solid ${STAGE.ink3}`, background: 'rgba(14,22,38,.6)' }}
      >
        <span
          aria-hidden
          className="absolute -left-[9px] top-1/2 -mt-[7px] h-0 w-0"
          style={{ borderTop: '7px solid transparent', borderBottom: '7px solid transparent', borderRight: `8px solid ${STAGE.ink3}` }}
        />
        {children}
      </div>
    </div>
  )
}

export function Choice({ on, onClick, children, right }: { on: boolean; onClick: () => void; children: ReactNode; right?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className="flex w-full items-center justify-between gap-3 rounded-[16px] px-4 py-3.5 text-left text-[16px] font-extrabold transition-[transform,background,color] duration-150 active:scale-[.98]"
      style={on
        ? { background: STAGE.cream, color: STAGE.ink, border: `2px solid ${STAGE.cream}` }
        : { background: 'rgba(14,22,38,.55)', color: STAGE.cream, border: `2px solid ${STAGE.ink3}` }}
    >
      <span className="flex min-w-0 items-center gap-3">{children}</span>
      {right}
    </button>
  )
}

export function BigButton({ children, onClick, disabled, kind = 'primary', type = 'button' }: {
  children: ReactNode; onClick?: () => void; disabled?: boolean; kind?: 'primary' | 'ghost'; type?: 'button' | 'submit'
}) {
  const primary = kind === 'primary'
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="w-full rounded-[16px] py-4 text-[14px] font-black tracking-[.12em] transition-[transform,opacity] duration-100 active:translate-y-[2px] disabled:active:translate-y-0"
      style={primary
        ? disabled
          ? { background: STAGE.ink3, color: STAGE.muted }
          : { background: STAGE.sky, color: '#04223A', boxShadow: `0 4px 0 ${STAGE.skyDeep}` }
        : { background: 'transparent', color: STAGE.cream, opacity: 0.85 }}
    >
      {children}
    </button>
  )
}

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

/** Femata's face as she fills: focused, excited, then (warm) excited and surprised. */
const FILL_LOOKS: [FemataMood, FemataTone][] = [['focused', 'glow'], ['excited', 'glow'], ['excited', 'sunrise'], ['surprised', 'sunrise']]
const FILL_HINTS = ['Tap, tap, tap to commit', 'Keep tapping!', 'Faster!', 'Faster, faster!', 'Almost…', 'Now!']

/**
 * Tap to commit: every tap swells Femata, quick taps more than slow ones,
 * and she shrinks back if you stop. Full, she squashes, bursts, and
 * `onBurst` gets the point she burst from (for the confetti), then
 * `onDone` follows. Keyboard: tap Space or Enter.
 *
 * Smooth at any refresh rate: her size and shake are written straight to
 * a transform each frame (no React render), timed by the clock; React
 * renders only when her face or the hint changes. The loop sleeps when
 * she's at rest.
 */
export function TapToCommit({ onBurst, onDone, size = 150 }: { onBurst: (at: { x: number; y: number }) => void; onDone: () => void; size?: number }) {
  const reduced = usePrefersReducedMotion()
  const [look, setLook] = useState(0)
  const [hint, setHint] = useState(0)
  const [flash, setFlash] = useState(false)
  const el = useRef<HTMLDivElement>(null)
  const sparks = useRef<HTMLDivElement>(null)
  const st = useRef({ e: 0, last: -1e9, kick: 0, done: false, raf: 0, prev: 0 })
  const cb = useRef({ onBurst, onDone })
  cb.current = { onBurst, onDone }

  const lookOf = (e: number) => (e < 0.4 ? 0 : e < 0.6 ? 1 : e < 0.8 ? 2 : 3)
  const hintOf = (e: number) => (e <= 0 ? 0 : e < 0.2 ? 1 : e < 0.45 ? 2 : e < 0.7 ? 3 : e < 0.9 ? 4 : 5)

  const frame = (t: number) => {
    const s = st.current
    const dt = Math.min(0.05, (t - s.prev) / 1000)
    s.prev = t
    if (s.done) { s.raf = 0; return }
    if (t - s.last > 500) s.e = Math.max(0, s.e - dt * 0.3)
    s.kick = Math.max(0, s.kick - dt * 8)
    const shake = reduced ? 0 : Math.max(0, s.e - 0.4) * 10
    if (el.current) el.current.style.transform = `translate3d(${(Math.random() - 0.5) * shake}px,${(Math.random() - 0.5) * shake}px,0) scale(${1 + s.e * 0.7 + s.kick * 0.08})`
    setLook(lookOf(s.e))
    setHint(hintOf(s.e))
    s.raf = s.e > 0 || s.kick > 0 ? requestAnimationFrame(frame) : 0
  }
  useEffect(() => () => cancelAnimationFrame(st.current.raf), [])

  function spark(n: number, reach: number) {
    const box = sparks.current
    if (!box || reduced) return
    for (let k = 0; k < n; k++) {
      const dot = document.createElement('i')
      const a = Math.random() * Math.PI * 2, d = reach * (0.5 + Math.random() * 0.7), w = 5 + Math.random() * 4
      dot.style.cssText = `position:absolute;left:${-w / 2}px;top:${-w / 2}px;width:${w}px;height:${w}px;border-radius:50%;background:${CONFETTI_COLS[k % CONFETTI_COLS.length]}`
      box.appendChild(dot)
      dot.animate([{ transform: 'translate3d(0,0,0) scale(1)', opacity: 1 }, { transform: `translate3d(${Math.cos(a) * d}px,${Math.sin(a) * d}px,0) scale(.4)`, opacity: 0 }],
        { duration: 420 + Math.random() * 220, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => dot.remove()
    }
  }

  function burst() {
    const s = st.current
    s.done = true
    haptic('buzz')
    const node = el.current
    if (!node) return cb.current.onDone()
    node.style.transition = 'transform .16s ease-in'
    node.style.transform = 'scale(1.75,1.35)'
    setTimeout(() => {
      const r = node.getBoundingClientRect()
      cb.current.onBurst({ x: r.left + r.width * 0.37, y: r.top + r.height * 0.72 })
      node.style.transition = 'none'
      node.style.transform = 'scale(0)'
      haptic('burst')
      if (!reduced) setFlash(true)
      setTimeout(() => cb.current.onDone(), 380)
    }, 170)
  }

  function hit() {
    const s = st.current
    if (s.done) return
    const now = performance.now(), gap = now - s.last
    s.last = now
    s.e = Math.min(1, s.e + (reduced ? 0.1 : 0.02) + (gap < 200 ? 0.02 : gap < 320 ? 0.01 : 0))
    s.kick = 1
    haptic(s.e < 0.35 ? 'pump1' : s.e < 0.7 ? 'pump2' : 'pump3')
    spark(2 + Math.round(s.e * 6), 55 + s.e * 70)
    setLook(lookOf(s.e))
    setHint(hintOf(s.e))
    if (s.e >= 1) return burst()
    if (!s.raf) { s.prev = now; s.raf = requestAnimationFrame(frame) }
  }

  const [mood, tone] = FILL_LOOKS[look]
  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        <div
          ref={el}
          role="button"
          tabIndex={0}
          aria-label="Tap to commit"
          className="relative h-full w-full cursor-pointer select-none outline-none [touch-action:manipulation] [-webkit-touch-callout:none] [-webkit-tap-highlight-color:transparent] focus-visible:rounded-2xl focus-visible:ring-2 focus-visible:ring-[#3DB5F5]"
          style={{ willChange: 'transform' }}
          onPointerDown={(e) => { e.preventDefault(); hit() }}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); hit() } }}
        >
          <Femata mood={mood} tone={tone} onDark size={size} />
        </div>
        <div ref={sparks} aria-hidden className="pointer-events-none absolute" style={{ left: size * 0.37, top: size * 0.62 }} />
      </div>
      <p aria-live="polite" className="mt-6 text-[16px] font-extrabold" style={{ color: STAGE.sky }}>{FILL_HINTS[hint]}</p>
      {/* On <body>: inside the sliding step, "fixed" would only cover the step. */}
      {flash && createPortal(
        <div aria-hidden className="pointer-events-none fixed inset-0 z-[96] bg-white"
          style={{ animation: 'tapflash .4s ease-out forwards' }} />,
        document.body,
      )}
      <style>{'@keyframes tapflash{from{opacity:.75}to{opacity:0}}'}</style>
    </div>
  )
}

const CONFETTI_COLS = ['#4BB6EC', '#FFC83D', '#FF7AA2', '#6FD38F', '#9B8CFF', '#FF9F45']
