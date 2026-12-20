import { motion } from 'framer-motion'
import type { ToolId } from '@/stores/sessionPlanStore'

export const TOOL_ICONS: Record<ToolId, string> = {
  metronome: 'M9 3h6l4 18H5L9 3z M12 15l5-8',
  tuner: 'M4 14a8 8 0 0 1 16 0 M12 14l4-6 M3 18h18',
  notes: 'M5 3h10l4 4v14H5z M9 11h6 M9 15h6',
  recordings: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z M6 11a6 6 0 0 0 12 0 M12 17v4',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M10 2h4 M12 9v4l2.5 1.5',
  counter: 'M17 2l3 3-3 3 M4 11V9a4 4 0 0 1 4-4h12 M7 22l-3-3 3-3 M20 13v2a4 4 0 0 1-4 4H4',
}

const TOOLS: { id: ToolId; name: string }[] = [
  { id: 'metronome', name: 'Metronome' }, { id: 'tuner', name: 'Tuner' }, { id: 'notes', name: 'Notes' },
  { id: 'recordings', name: 'Record' }, { id: 'timer', name: 'Timer' }, { id: 'counter', name: 'Counter' },
]

/**
 * Which way the fan opens: away from whichever edges Femata is near — a
 * half circle beside an edge, a quarter in a corner.
 */
export function fanShape(cx: number, cy: number, w: number, h: number): { a0: number; a1: number; r: number } {
  const x = cx > w - 120 ? 'right' : cx < 120 ? 'left' : null
  const y = cy > h - 170 ? 'bottom' : cy < 170 ? 'top' : null
  if (x && y) {
    const a0 = x === 'right' ? (y === 'bottom' ? 180 : 90) : (y === 'bottom' ? 270 : 0)
    // Six tools on a quarter turn need the wider radius to sit ~54px apart.
    return { a0, a1: a0 + 90, r: 205 }
  }
  if (x === 'right') return { a0: 90, a1: 270, r: 118 }
  if (x === 'left') return { a0: -90, a1: 90, r: 118 }
  if (y === 'top') return { a0: 0, a1: 180, r: 118 }
  return { a0: 180, a1: 360, r: 118 }
}

// The buttons' size in px, never rem: they are placed by their centre, and a
// browser set to larger text would grow them off the bar.
const BTN = 44

/**
 * Femata's tools, in a light curved bar around it. The page behind is not
 * dimmed; a tap anywhere else closes it. Open tools are lit blue.
 */
export default function ToolFan({ cx, cy, open, onToggle, onClose }: {
  cx: number
  cy: number
  open: ToolId[]
  onToggle: (id: ToolId) => void
  onClose: () => void
}) {
  const w = window.innerWidth
  const h = window.innerHeight
  const { a0, a1, r } = fanShape(cx, cy, w, h)
  const rad = (a: number) => (a * Math.PI) / 180
  const span = a1 - a0
  const pad = span / 12
  const pt = (a: number) => `${(cx + r * Math.cos(rad(a))).toFixed(1)} ${(cy + r * Math.sin(rad(a))).toFixed(1)}`
  const path = `M${pt(a0 + pad)} A${r} ${r} 0 0 1 ${pt(a1 - pad)}`

  return (
    <div className="fixed inset-0 z-[58]" onClick={onClose}>
      <motion.svg initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}
        width={w} height={h} className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden
        style={{ transformOrigin: `${cx}px ${cy}px`, filter: 'drop-shadow(0 8px 22px rgba(16,19,26,.14))' }}>
        <path d={path} fill="none" stroke="var(--clay-surface)" strokeWidth={64} strokeLinecap="round" />
      </motion.svg>
      {TOOLS.map((t, i) => {
        const a = rad(a0 + ((i + 0.5) * span) / TOOLS.length)
        const on = open.includes(t.id)
        return (
          <motion.button
            key={t.id}
            type="button"
            aria-label={`${on ? 'Close' : 'Open'} ${t.name}`}
            aria-pressed={on}
            initial={{ opacity: 0, x: cx - BTN / 2, y: cy - BTN / 2 }}
            animate={{ opacity: 1, x: cx + r * Math.cos(a) - BTN / 2, y: cy + r * Math.sin(a) - BTN / 2 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30, delay: i * 0.02 }}
            onClick={(e) => { e.stopPropagation(); onToggle(t.id) }}
            className="absolute left-0 top-0 grid place-items-center"
            style={{ width: BTN, height: BTN, color: on ? 'var(--clay-accent)' : 'var(--clay-ink)' }}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d={TOOL_ICONS[t.id]} />
            </svg>
            <span className="absolute bottom-[2px] h-[5px] w-[5px] rounded-full" style={{ background: on ? 'var(--clay-accent)' : 'transparent' }} />
          </motion.button>
        )
      })}
    </div>
  )
}
