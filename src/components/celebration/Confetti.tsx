import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

function prefersReducedMotion(): boolean {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/**
 * Canvas confetti over the whole screen, on top of the moment it belongs
 * to. Renders nothing under prefers-reduced-motion.
 *
 * Two cannons fire from the bottom corners the moment the card lands, and
 * a moment later a lighter shower drifts down from the top. Pieces rise
 * fast, then flutter down slowly, flipping like paper: ribbons, dots and
 * little stars in Femata's colours. With `origin`, instead, one burst
 * flies out from that point (tap-to-commit).
 *
 * Portalled to <body>: drawn inside a moment it sat behind the card (or
 * was clipped to the card's size), so it was only seen once it fell out
 * underneath, a second after the moment appeared.
 *
 * Canvas rather than DOM nodes — 150 animated elements in the React tree
 * would thrash layout on every frame. Movement is scaled by the frame
 * time, so it is the same speed at 60 Hz and 120 Hz.
 */

interface ConfettiProps {
  /** Extra colours mixed into Femata's palette. */
  colors?: string[]
  count?: number
  /** Seconds before the cannons fire, to land with the card. */
  delay?: number
  /** Burst from this point (viewport px) instead of the corner cannons. */
  origin?: { x: number; y: number }
}

type Shape = 'ribbon' | 'dot' | 'star'

interface Piece {
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  vr: number
  /** Flip phase and speed: a ribbon turns edge-on and back as it falls. */
  flip: number
  vf: number
  /** Side-to-side flutter once falling. */
  sway: number
  swayAmp: number
  fall: number
  size: number
  color: string
  shape: Shape
  born: number
}

const PALETTE = ['#4BB6EC', '#FFC83D', '#FF7AA2', '#6FD38F', '#9B8CFF', '#FF9F45']
const LIFE = 3600 // ms a piece lives before it fades
const FADE = 700

function star(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r
    const a = (i * Math.PI) / 5 - Math.PI / 2
    ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad)
  }
  ctx.closePath()
  ctx.fill()
}

export default function Confetti({ colors = [], count = 150, delay = 0.12, origin }: ConfettiProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  // Read once at mount so the canvas is never even created for a viewer
  // who has asked for reduced motion.
  const [reduced] = useState(prefersReducedMotion)
  const colorKey = colors.join(',')

  useEffect(() => {
    if (reduced) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = window.innerWidth
    const h = window.innerHeight
    canvas.width = w * dpr
    canvas.height = h * dpr
    ctx.scale(dpr, dpr)

    const palette = [...PALETTE, ...colorKey.split(',').filter(Boolean)]
    const pick = () => palette[Math.floor(Math.random() * palette.length)]
    const shape = (): Shape => { const r = Math.random(); return r < 0.62 ? 'ribbon' : r < 0.86 ? 'dot' : 'star' }
    const pieces: Piece[] = []
    const make = (x: number, y: number, vx: number, vy: number, born: number): Piece => ({
      x, y, vx, vy, born,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.25,
      flip: Math.random() * Math.PI * 2,
      vf: 0.08 + Math.random() * 0.14,
      sway: Math.random() * Math.PI * 2,
      swayAmp: 0.6 + Math.random() * 1.2,
      // Terminal speed, px per 60 Hz frame: quick enough that it's gone in
      // about two seconds, varied so pieces never fall as one line.
      fall: 3 + Math.random() * 3.5,
      size: 6 + Math.random() * 6,
      color: pick(),
      shape: shape(),
    })

    const t0 = performance.now() + delay * 1000
    if (origin) {
      // One burst from a point that fills the whole screen: each piece is
      // aimed at a random spot anywhere on it and launched just hard enough
      // to get there (rising under gravity, slowed by air), so no corner or
      // edge is left empty.
      for (let i = 0; i < count; i++) {
        // Aim only above the burst: what's below fills as they fall, and
        // nothing shoots out sideways at her height in a flat line.
        const top = h * 0.02, low = Math.max(top + 40, origin.y - 80)
        const tx = Math.random() * w, ty = top + Math.random() * (low - top)
        const vy = -Math.sqrt(2 * 0.3 * Math.max(60, origin.y - ty + 20)) * 1.12
        const frames = -vy / 0.3
        const vx = ((tx - origin.x) * 0.015) / (1 - Math.pow(0.985, frames))
        pieces.push(make(origin.x, origin.y, vx, vy, t0 + Math.random() * 120))
      }
    } else {
    // Cannons: up and inward from both bottom corners, hard enough to reach
    // the top third of any screen.
    const cannon = Math.round(count * 0.65)
    const reach = Math.sqrt(2 * 0.3 * h * 0.78)
    for (let i = 0; i < cannon; i++) {
      const left = i % 2 === 0
      pieces.push(make(
        left ? -6 : w + 6,
        h + 8,
        (left ? 1 : -1) * (2.5 + Math.random() * (w / 90)),
        -(reach * (0.75 + Math.random() * 0.45)),
        t0 + Math.random() * 120,
      ))
    }
    // Shower: a beat later, drifting in from above.
    for (let i = cannon; i < count; i++) {
      pieces.push(make(Math.random() * w, -20 - Math.random() * 80, (Math.random() - 0.5) * 1.5, 1 + Math.random() * 2, t0 + 380 + Math.random() * 500))
    }
    }

    let raf = 0
    let last = performance.now()
    function frame(now: number) {
      const k = Math.min(3, (now - last) / (1000 / 60)) // 1 = one 60 Hz frame
      last = now
      ctx!.clearRect(0, 0, w, h)
      let alive = 0
      for (const p of pieces) {
        const age = now - p.born
        if (age < 0) { alive++; continue }
        if (age > LIFE + FADE || p.y > h + 40) continue
        alive++
        if (p.vy < 0) {
          // Rising: gravity and a little air.
          p.vy += 0.3 * k
          p.vx *= Math.pow(0.985, k)
          p.vy *= Math.pow(0.99, k)
        } else {
          // Falling: paper reaches its slow drift almost at once.
          p.vy = p.vy > p.fall ? p.fall + (p.vy - p.fall) * Math.pow(0.9, k) : Math.min(p.fall, p.vy + 0.22 * k)
          p.vx *= Math.pow(0.95, k)
          p.sway += 0.05 * k
        }
        p.x += (p.vx + (p.vy > 0 ? Math.sin(p.sway) * p.swayAmp : 0)) * k
        p.y += p.vy * k
        p.rot += p.vr * k
        p.flip += p.vf * k

        ctx!.save()
        ctx!.globalAlpha = age > LIFE ? Math.max(0, 1 - (age - LIFE) / FADE) : 1
        ctx!.translate(p.x, p.y)
        ctx!.rotate(p.rot)
        ctx!.fillStyle = p.color
        if (p.shape === 'ribbon') {
          ctx!.scale(1, Math.cos(p.flip))
          ctx!.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64)
        } else if (p.shape === 'dot') {
          ctx!.beginPath()
          ctx!.arc(0, 0, p.size * 0.36, 0, Math.PI * 2)
          ctx!.fill()
        } else {
          ctx!.scale(Math.cos(p.flip * 0.6), 1)
          star(ctx!, p.size * 0.62)
        }
        ctx!.restore()
      }
      if (alive) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [colorKey, count, delay, reduced, origin?.x, origin?.y])

  if (reduced) return null
  return createPortal(
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 h-full w-full"
      style={{ zIndex: 95 }}
    />,
    document.body,
  )
}
