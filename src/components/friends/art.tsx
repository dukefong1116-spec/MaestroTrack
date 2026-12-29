import { useId, type CSSProperties } from 'react'
import StreakFlame from '@/components/icons/StreakFlame'

/**
 * The friends pages' drawings: the duet's split flame, the quest's chest
 * and ring, flat stat icons, and the texture behind them (a fine grain and
 * a stave of notes). Blue is you, pink is your friend, everywhere.
 */

export const YOU = '#4BB6EC'
export const THEM = '#EC7FAE'

/** A card's surface: the app's own, with a hairline and a soft lift. */
export const card: CSSProperties = {
  position: 'relative',
  borderRadius: 26,
  background: 'var(--clay-surface)',
  boxShadow: '0 0 0 1px var(--clay-line)',
  overflow: 'hidden',
}

/** The pages' wash: a little of the app's blue at the top, fading to the page. */
export const WASH = 'linear-gradient(180deg, color-mix(in srgb, var(--clay-accent) 16%, var(--clay-page)) 0%, color-mix(in srgb, var(--clay-accent) 6%, var(--clay-page)) 42%, var(--clay-page) 78%)'

const NOISE = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`

/** A fine paper grain over a surface. */
export function Grain({ o = 0.07, blend = 'multiply' }: { o?: number; blend?: CSSProperties['mixBlendMode'] }) {
  return <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: NOISE, opacity: o, mixBlendMode: blend, borderRadius: 'inherit' }} />
}

/** A stave sweeping across, with a few notes riding it. */
export function Staff({ color, top = 0, o = 0.3, notes = true }: { color: string; top?: number | string; o?: number; notes?: boolean }) {
  const d = (k: number) => `M-10 ${40 + k} C 100 ${5 + k}, 230 ${95 + k}, 400 ${35 + k}`
  return (
    <svg aria-hidden className="pointer-events-none absolute left-0 w-full" style={{ top, opacity: o }} height="160" viewBox="0 0 390 160" preserveAspectRatio="none" fill="none">
      {[0, 10, 20, 30, 40].map((k) => <path key={k} d={d(k)} stroke={color} strokeWidth="1.1" />)}
      {notes && [[58, 34], [94, 44], [300, 58]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <ellipse rx="6.5" ry="4.6" transform="rotate(-22)" fill={color} />
          <path d="M5.6 -2 V -30" stroke={color} strokeWidth="1.6" />
          {i === 1 && <path d="M5.6 -30 C 14 -26, 15 -18, 10 -12" stroke={color} strokeWidth="1.6" />}
        </g>
      ))}
    </svg>
  )
}

/** The app's own flame, split: the left half is your friend's day, the right half yours. */
export function SplitFlame({ left, right, size = 120, streak = 12, still = true }: { left: boolean; right: boolean; size?: number; streak?: number; still?: boolean }) {
  const half = (lit: boolean, side: 'l' | 'r') => (
    <span className="absolute inset-0" style={{ clipPath: side === 'l' ? 'inset(0 50% 0 0)' : 'inset(0 0 0 50%)' }}>
      <StreakFlame streak={Math.max(1, streak)} size={size} state={lit ? 'lit' : 'unlit'} still={still} />
    </span>
  )
  return <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>{half(left, 'l')}{half(right, 'r')}</span>
}

/** Dots for what's left: filled is still yours to use. */
export function Pips({ left, of = 2, color = YOU }: { left: number; of?: number; color?: string }) {
  return (
    <span className="inline-flex gap-1" aria-hidden>
      {Array.from({ length: of }, (_, i) => <span key={i} className="h-[7px] w-[7px] rounded-full" style={{ background: i < left ? color : 'var(--clay-line)' }} />)}
    </span>
  )
}

/** A quest's chest: shut while you work toward it, open with gold once it's done. */
export function Chest({ open, size = 120 }: { open?: boolean; size?: number }) {
  const id = useId().replace(/:/g, '')
  const g = (n: string) => `url(#${n}${id})`
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden>
      <defs>
        <linearGradient id={`wood${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#C77B3B" /><stop offset="1" stopColor="#8E4E1E" /></linearGradient>
        <linearGradient id={`lid${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#DB9050" /><stop offset="1" stopColor="#A65E26" /></linearGradient>
        <linearGradient id={`gold${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFE08A" /><stop offset="1" stopColor="#E9A92E" /></linearGradient>
        <linearGradient id={`beam${id}`} x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#FFE9A8" /><stop offset="1" stopColor="#FFE9A8" stopOpacity="0" /></linearGradient>
      </defs>
      <ellipse cx="60" cy="108" rx="44" ry="7" fill="rgba(90,50,10,.18)" />
      {open && <path d="M28 52 L60 6 L92 52Z" fill={g('beam')} opacity=".9" />}
      <rect x="18" y="56" width="84" height="48" rx="8" fill={g('wood')} />
      {open
        ? <><path d="M18 56 C 18 36, 102 36, 102 56Z" fill="#6E3A14" /><path d="M22 30 C 24 12, 96 12, 98 30 L 98 40 L 22 40Z" fill={g('lid')} transform="rotate(-8 60 40)" /><circle cx="44" cy="52" r="6" fill={g('gold')} /><circle cx="58" cy="48" r="7" fill={g('gold')} /><circle cx="74" cy="52" r="6" fill={g('gold')} /></>
        : <path d="M18 56 C 18 30, 102 30, 102 56Z" fill={g('lid')} />}
      <rect x="18" y="56" width="84" height="7" fill={g('gold')} />
      <rect x="34" y="40" width="7" height="64" fill={g('gold')} opacity=".95" /><rect x="79" y="40" width="7" height="64" fill={g('gold')} opacity=".95" />
      {!open && <><rect x="51" y="60" width="18" height="20" rx="4" fill={g('gold')} /><circle cx="60" cy="68" r="3" fill="#8E4E1E" /><rect x="59" y="69" width="2" height="6" fill="#8E4E1E" /></>}
    </svg>
  )
}

/** A quest as one ring: your part in blue, theirs in pink after it (each 0 to 1 of the whole). */
export function QuestRing({ mine, theirs, size = 150 }: { mine: number; theirs: number; size?: number }) {
  const r = 62, c = 2 * Math.PI * r
  const a = Math.max(0, Math.min(1, mine)) * c
  const b = Math.max(0, Math.min(1 - mine, theirs)) * c
  return (
    <svg width={size} height={size} viewBox="0 0 150 150" aria-hidden>
      <circle cx="75" cy="75" r={r} stroke="var(--clay-line)" strokeWidth="14" fill="none" />
      {a > 0 && <circle cx="75" cy="75" r={r} stroke={YOU} strokeWidth="14" fill="none" strokeLinecap="round" strokeDasharray={`${a} ${c}`} transform="rotate(-90 75 75)" />}
      {b > 0 && <circle cx="75" cy="75" r={r} stroke={THEM} strokeWidth="14" fill="none" strokeLinecap="round" strokeDasharray={`${b} ${c}`} transform={`rotate(${-90 + (a / c) * 360} 75 75)`} />}
    </svg>
  )
}

/* ── flat stat icons: filled shapes in the app's colours, no outlines ── */

export function Stopwatch({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <rect x="16" y="3" width="8" height="4.5" rx="2.2" fill="#3791BE" />
      <rect x="18.5" y="6" width="3" height="4" fill="#3791BE" />
      <rect x="29" y="8.5" width="5" height="4" rx="2" transform="rotate(45 31.5 10.5)" fill="#3791BE" />
      <circle cx="20" cy="23" r="14" fill="#4BB6EC" />
      <circle cx="20" cy="23" r="10.5" fill="#fff" />
      <path d="M20 23V12.5A10.5 10.5 0 0 1 30.2 20.6Z" fill="#C7E9F0" />
      <rect x="18.8" y="15" width="2.4" height="9" rx="1.2" fill="#16658F" />
      <rect x="18.8" y="21.8" width="2.4" height="6.5" rx="1.2" transform="rotate(-60 20 23)" fill="#16658F" />
      <circle cx="20" cy="23" r="2" fill="#16658F" />
    </svg>
  )
}

export function TrophyArt({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <path d="M11 9H6.5a3 3 0 0 0-3 3.3C4 17 7.4 20 11.6 20.4l.4-3.4C9.2 16.6 7.4 15 7 12.5h4Z" fill="#F2B632" />
      <path d="M29 9h4.5a3 3 0 0 1 3 3.3C36 17 32.6 20 28.4 20.4l-.4-3.4c2.8-.4 4.6-2 5-4.5h-4Z" fill="#F2B632" />
      <path d="M10.5 5h19v10.5a9.5 9.5 0 0 1-19 0Z" fill="#FFC93C" />
      <path d="M20 5h9.5v10.5A9.5 9.5 0 0 1 20 25Z" fill="#F2B632" />
      <path d="M20 9.5l1.6 3.3 3.6.5-2.6 2.5.6 3.6L20 17.7l-3.2 1.7.6-3.6-2.6-2.5 3.6-.5Z" fill="#FFF3C4" />
      <rect x="17.5" y="24" width="5" height="6" fill="#E3A02A" />
      <rect x="11" y="29.5" width="18" height="7" rx="2.5" fill="#4BB6EC" />
      <rect x="11" y="33.5" width="18" height="3" rx="1.5" fill="#3791BE" />
    </svg>
  )
}

export function FreezeArt({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <path d="M20 3l14.5 8.4v17.2L20 37 5.5 28.6V11.4Z" fill="#7CCBF5" />
      <path d="M20 3l14.5 8.4v17.2L20 37Z" fill="#4BB6EC" />
      <g stroke="#fff" strokeWidth="2.6" strokeLinecap="round" fill="none">
        <path d="M20 11v18M12.2 15.5l15.6 9M27.8 15.5l-15.6 9" />
        <path d="M17.6 12.8 20 15.2l2.4-2.4M17.6 27.2 20 24.8l2.4 2.4" />
      </g>
    </svg>
  )
}
