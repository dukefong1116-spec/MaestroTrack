import { useEffect, useRef, useState } from 'react'
import {
  motion, useAnimationControls, useMotionValue, useReducedMotion, useSpring, useTransform, useVelocity,
} from 'framer-motion'
import { AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import Femata, { type FemataMood, type FemataTone } from './Femata'
import { haptic } from '@/lib/haptics'
import { femataTalks, type Speech } from '@/lib/femata/talk'

interface Props {
  /** How Femata feels right now; a pat swaps it for a moment. */
  mood: FemataMood
  tone?: FemataTone
  size?: number
  /** Remembers where Femata was dropped, one place per page. */
  spot?: string
  /** Distance from the bottom of the screen; above the tab bar by default. */
  bottom?: string
  /** What Femata says when tapped (tap = how many times before, on this page). */
  talk?: (tap: number) => Speech | null
  /** Said once, by itself, when it arrives: studio news. */
  announce?: Speech | null
  /** Patted: where Femata's middle is on screen (the session opens its tools there). */
  onPat?: (at: { x: number; y: number }) => void
  /** Picked up to be moved. */
  onPick?: () => void
  /** A tour target, as data-coach. */
  coach?: string
}

const SPOT_KEY = 'femata_spot_'

function readSpot(spot: string): { x: number; y: number } {
  try {
    const raw = localStorage.getItem(SPOT_KEY + spot)
    if (raw) {
      const p = JSON.parse(raw) as { x: number; y: number }
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) return p
    }
  } catch { /* storage unavailable: the corner it is */ }
  return { x: 0, y: 0 }
}

/**
 * Femata floating near the bottom-right corner of a page, above the tab bar.
 *
 * Tap it and it wiggles and squishes like a patted cat, with heart eyes for
 * a moment. Drag it anywhere: it leans into the direction it is pulled,
 * stretches with the speed, looks thrilled about the ride, and lands with
 * a squash and a bounce where it is let go — and stays there next time.
 */
export default function FemataBuddy({ mood, tone = 'sky', size = 78, spot = 'today', bottom, talk, announce, onPat, onPick, coach }: Props) {
  const controls = useAnimationControls()
  const reduced = useReducedMotion()
  const [patted, setPatted] = useState(false)
  const [dragging, setDragging] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  // What it is saying, if anything: a bubble beside it, for a few seconds.
  const navigate = useNavigate()
  const [speech, setSpeech] = useState<Speech | null>(null)
  const taps = useRef(0)
  const hush = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(hush.current), [])
  function speak(s: Speech | null, ms = 6000) {
    if (!s || !femataTalks()) return
    setSpeech(s)
    clearTimeout(hush.current)
    hush.current = setTimeout(() => setSpeech(null), ms)
  }
  // A tap anywhere else puts the bubble away (Femata and the bubble itself
  // handle their own taps).
  const bubbleRef = useRef<HTMLDivElement>(null)
  const buddyRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!speech) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (bubbleRef.current?.contains(t) || buddyRef.current?.contains(t)) return
      clearTimeout(hush.current)
      setSpeech(null)
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [speech])
  // Each announcement once: the iPhone app keeps Today alive in the
  // background and re-runs this when it comes back into view.
  const said = useRef<Speech | null>(null)
  useEffect(() => {
    if (!announce || said.current === announce) return
    const t = setTimeout(() => { said.current = announce; speak(announce, 9000) }, 900)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [announce])

  // Where it was left, as an offset from its corner.
  const start = useRef(readSpot(spot)).current
  const x = useMotionValue(start.x)
  const y = useMotionValue(start.y)
  // Leaning and stretching with the drag, sprung so it lags a touch behind
  // the finger like something with a bit of weight.
  const vx = useVelocity(x)
  const vy = useVelocity(y)
  const lean = useSpring(useTransform(vx, [-1500, 0, 1500], [-24, 0, 24]), { stiffness: 300, damping: 18 })
  const stretch = useSpring(useTransform(vy, [-1500, 0, 1500], [1.12, 1, 0.9]), { stiffness: 300, damping: 18 })
  const squash = useTransform(stretch, (s) => 2 - s)

  // Kept on screen: the whole window is the bounds.
  const bounds = useRef<HTMLDivElement>(null)

  function pat() {
    if (talk) speak(talk(taps.current++))
    const r = buddyRef.current?.getBoundingClientRect()
    if (onPat && r) onPat({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
    setPatted(true)
    haptic('pat')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setPatted(false), 1400)
    if (reduced) return
    void controls.start({
      rotate: [0, -14, 11, -8, 5, -2, 0],
      scaleX: [1, 1.12, 0.94, 1.06, 0.98, 1],
      scaleY: [1, 0.86, 1.08, 0.95, 1.02, 1],
      y: [0, 4, -10, 0, -3, 0],
      transition: { duration: 0.8, ease: 'easeOut' },
    })
  }

  function land() {
    setDragging(false)
    haptic('drop')
    try { localStorage.setItem(SPOT_KEY + spot, JSON.stringify({ x: x.get(), y: y.get() })) } catch { /* not remembered */ }
    if (reduced) return
    void controls.start({
      scaleX: [1, 1.18, 0.94, 1.04, 1],
      scaleY: [1, 0.8, 1.08, 0.97, 1],
      y: [0, 3, -8, 0, 0],
      transition: { duration: 0.55, ease: 'easeOut' },
    })
  }

  return (
    <>
      <div ref={bounds} aria-hidden className="pointer-events-none fixed inset-0" style={{ zIndex: -1 }} />
      {/* The bubble rides along with Femata (same offsets), above it and to
          its left, or to its right when Femata has been dragged to the left
          half of the screen, so it never runs off the edge. */}
      <motion.div
        aria-hidden={!speech}
        className="pointer-events-none fixed z-20"
        style={{
          x, y, width: size, height: 0,
          right: 'max(14px, env(safe-area-inset-right))',
          bottom: `calc(${bottom ?? 'calc(var(--tab-room, 104px) - 6px)'} + ${size * 0.82}px)`,
        }}
      >
      <AnimatePresence>
        {speech && !dragging && (() => {
          const w = window.innerWidth
          const edge = w - 14 + x.get() // Femata's right edge
          const flip = edge - size / 2 < w / 2
          const room = Math.min(250, flip ? w - (edge - size + size * 0.62) - 12 : edge - size * 0.62 - 12)
          // Near the top of the screen there is no room above: open downward.
          const down = (buddyRef.current?.getBoundingClientRect().top ?? 999) < 180
          return (
          <motion.div
            key={speech.text}
            ref={bubbleRef}
            role="status"
            initial={reduced ? false : { opacity: 0, scale: 0.85, y: down ? -6 : 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            onClick={() => { clearTimeout(hush.current); setSpeech(null) }}
            className={`pointer-events-auto absolute w-max rounded-[18px] ${down ? (flip ? 'rounded-tl-[5px]' : 'rounded-tr-[5px]') : flip ? 'rounded-bl-[5px]' : 'rounded-br-[5px]'} px-3.5 py-2.5 text-[14px] font-semibold leading-snug`}
            style={{
              ...(flip ? { left: size * 0.62 } : { right: size * 0.62 }),
              ...(down ? { top: size * 0.82 + 6 } : { bottom: 0 }),
              maxWidth: room,
              transformOrigin: `${flip ? '0%' : '100%'} ${down ? '0%' : '100%'}`,
              background: 'var(--clay-surface)',
              color: 'var(--clay-ink)',
              border: '1px solid var(--clay-line)',
              boxShadow: '0 8px 24px rgba(20,30,60,.14)',
            }}
          >
            {speech.text}
            {speech.action && (
              <button type="button" onClick={(e) => { e.stopPropagation(); setSpeech(null); navigate(speech.action!.to) }}
                className="mt-1.5 block rounded-full px-3 py-1 text-[12.5px] font-bold"
                style={{ background: 'var(--clay-accent-soft)', color: 'var(--clay-accent-ink)' }}>
                {speech.action.label}
              </button>
            )}
          </motion.div>
          )
        })()}
      </AnimatePresence>
      </motion.div>
      <motion.button
        ref={buddyRef}
        type="button"
        onTap={() => { if (!dragging) pat() }}
        aria-label="Pat Femata"
        drag
        dragConstraints={bounds}
        dragElastic={0.12}
        dragMomentum={false}
        onDragStart={() => { setDragging(true); haptic('pick'); onPick?.() }}
        data-coach={coach}
        onDragEnd={land}
        whileDrag={reduced ? undefined : { scale: 1.14 }}
        className="fixed z-20 touch-none rounded-full p-1"
        style={{
          x, y,
          right: 'max(14px, env(safe-area-inset-right))',
          bottom: bottom ?? 'calc(var(--tab-room, 104px) - 6px)',
          WebkitTapHighlightColor: 'transparent',
          cursor: dragging ? 'grabbing' : 'grab',
        }}
      >
        {/* A slow idle bob, so it looks alive before anyone touches it —
            still while it is being carried. */}
        {/* Each layer is its own composited layer (will-change), so the phone
            paints Femata once and only moves it; and the faces are drawn up
            front, so a pat or a drag swaps which one shows instead of
            building a new drawing mid-animation. */}
        <motion.span
          className="block"
          animate={reduced || dragging ? { y: 0 } : { y: [0, -4, 0] }}
          transition={dragging ? { duration: 0.2 } : { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
          style={{ willChange: 'transform' }}
        >
          <motion.span
            className="block"
            style={reduced ? undefined : { rotate: lean, scaleY: stretch, scaleX: squash, transformOrigin: '50% 80%', willChange: 'transform' }}
          >
            <motion.span className="relative block" animate={controls} style={{ transformOrigin: '30% 90%', willChange: 'transform' }}>
              <span className="block" style={{ opacity: patted || dragging ? 0 : 1 }}>
                <Femata mood={speech?.mood ?? mood} tone={tone} size={size} />
              </span>
              <span className="absolute inset-0 block" style={{ opacity: patted && !dragging ? 1 : 0 }} aria-hidden="true">
                <Femata mood="in-love" tone="sunrise" size={size} />
              </span>
              <span className="absolute inset-0 block" style={{ opacity: dragging ? 1 : 0 }} aria-hidden="true">
                <Femata mood="excited" tone="pop" size={size} />
              </span>
            </motion.span>
          </motion.span>
        </motion.span>
      </motion.button>
    </>
  )
}
