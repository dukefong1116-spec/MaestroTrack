import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import Confetti from '@/components/celebration/Confetti'
import Femata from '@/components/femata/Femata'
import { lookFor, UNLIT, FLAME_PATH, CORE_PATH } from '@/lib/streak/looks'
import { roadStops, roadLayout, labelSpot, ROAD_W, ROAD_H } from '@/lib/streak/road'
import { haptic } from '@/lib/haptics'
import { playBadgeCharge, playBadgeFanfare, playSubmitChime } from '@/lib/utils/sound'

/**
 * The flame road: a streak goal as a road from where you started to the
 * goal, a flame at each stop. Three moments:
 *
 *  - set:  the goal is locked in. Flames rise onto the road, today lights,
 *          the trail draws to the goal, Femata hops, "7-day goal set!".
 *  - stop: a stop on the way (10 of 50). The trail reaches today's stop and
 *          it lights; the stops ahead hop, leading to the goal.
 *  - done: the goal itself. A wave of light runs along the road, the goal
 *          flame lights big, ✓ DONE, the biggest confetti.
 *
 * Light comes from above-left: soft shadows fall down-right, lit flames
 * glow and throw light on the road. Labels are kept clear of the road.
 */
export type RoadKind = 'set' | 'stop' | 'done'

type Look = { outer: string; mid: string; core: string }
const SPRING = { type: 'spring' as const, stiffness: 260, damping: 14 }
const EASE = [0.2, 0.8, 0.3, 1] as const

export default function FlameRoad({ kind, from, goal, at, title, line }: {
  kind: RoadKind
  /** The day the road starts on, and the goal. */
  from: number
  goal: number
  /** Today's stop, for 'stop'. */
  at?: number
  title: string
  line: string
}) {
  const uid = useId().replace(/:/g, '')
  const days = useMemo(() => roadStops(from, goal), [from, goal])
  const road = useMemo(() => roadLayout(days.length), [days.length])
  const N = days.length
  const lit = kind !== 'set'
  // The stop being celebrated: today's flame when a goal is set, the
  // stop reached, or the goal.
  const hotI = kind === 'set' ? 0 : kind === 'done' ? N - 1 : Math.max(1, days.indexOf(at ?? -1))
  const litLook: Look = lookFor(kind === 'set' ? from : days[hotI])
  const goalLook: Look = lookFor(goal)
  const { points, d, size, goalSize, samples } = road

  // Timeline, in seconds.
  const stag = lit ? Math.min(0.04, 0.3 / N) : Math.min(0.07, 0.6 / N)
  const wave = Math.min(0.06, 0.5 / N)
  const ignite = kind === 'done' ? 1.05 + (N - 1) * wave + 0.08 : kind === 'stop' ? 1.1 : 0.85
  const femataAt = kind === 'done' ? ignite + 0.2 : kind === 'stop' ? 1.3 : 1.35
  const titleAt = kind === 'done' ? ignite + 0.6 : kind === 'stop' ? 1.7 : 2.05
  const trailFrom = kind === 'set' ? 0 : road.at[hotI - 1]
  const trailTo = kind === 'set' ? 1 : road.at[hotI]

  // Sound and touch, timed to what they belong to.
  useEffect(() => {
    const t: ReturnType<typeof setTimeout>[] = []
    const at = (s: number, f: () => void) => t.push(setTimeout(() => { try { f() } catch { /* no audio */ } }, s * 1000))
    if (kind === 'set') {
      // The charge climbs while the trail draws; its bell rings as it reaches the goal.
      at(0.35, () => playBadgeCharge('commit'))
      at(titleAt, () => haptic('celebrate'))
    } else if (kind === 'stop') {
      at(ignite, () => playSubmitChime('streakLit'))
    } else {
      at(1.05, () => haptic('climb'))
      at(ignite, () => playBadgeFanfare())
      at(ignite + 0.1, () => haptic('celebrate'))
    }
    return () => t.forEach(clearTimeout)
  }, [kind, ignite, titleAt])

  // Confetti from today's stop needs its place on screen.
  const svgRef = useRef<SVGSVGElement>(null)
  const [pop, setPop] = useState<{ x: number; y: number } | null>(null)
  useEffect(() => {
    if (kind !== 'stop' || !svgRef.current) return
    const r = svgRef.current.getBoundingClientRect(), k = r.width / ROAD_W
    setPop({ x: r.left + points[hotI][0] * k, y: r.top + (points[hotI][1] - 20) * k })
  }, [kind, hotI, points])

  const roadIn = { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { delay: lit ? 0 : 0.05, duration: lit ? 0.35 : 0.6, ease: 'easeOut' as const } }

  return (
    <div className="flex w-full flex-col items-center">
      <svg ref={svgRef} viewBox={`0 0 ${ROAD_W} ${ROAD_H}`} className="w-full max-w-[380px] overflow-visible" aria-hidden>
        <defs>
          <filter id={`${uid}b6`} x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="6" /></filter>
          <filter id={`${uid}b3`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" /></filter>
          <Pool id={`${uid}pa`} color={litLook.mid} strength={0.42} />
          <Pool id={`${uid}pb`} color={goalLook.mid} strength={0.32} />
          <mask id={`${uid}rm`}><path d={d} fill="none" stroke="#fff" strokeWidth={42} strokeLinecap="round" /></mask>
          <mask id={`${uid}tm`}>
            <motion.path d={d} fill="none" stroke="#fff" strokeWidth={16} strokeLinecap="round"
              initial={{ pathLength: trailFrom, opacity: trailFrom ? 1 : 0 }}
              animate={{ pathLength: trailTo, opacity: 1 }}
              transition={{ delay: lit ? 0.5 : 1.05, duration: lit ? 0.6 : 0.75, ease: 'easeInOut' }} />
          </mask>
        </defs>

        {/* The road: shadow, underside, surface, highlight on top. */}
        <motion.path d={d} fill="none" stroke="#C79B7A" strokeWidth={42} strokeLinecap="round" opacity={0.16} transform="translate(3 7)" filter={`url(#${uid}b6)`} {...roadIn} />
        <motion.path d={d} fill="none" stroke="#F1CDAF" strokeWidth={43} strokeLinecap="round" transform="translate(0 3)" {...roadIn} />
        <motion.path d={d} fill="none" stroke="#FFE6D3" strokeWidth={42} strokeLinecap="round" {...roadIn} />
        <motion.path d={d} fill="none" stroke="#FFF6EE" strokeWidth={16} strokeLinecap="round" transform="translate(-1 -9)" opacity={0.85} {...roadIn} />

        {/* Firelight on the road, only where the road is. */}
        <g mask={`url(#${uid}rm)`}>
          <motion.ellipse cx={points[hotI][0]} cy={points[hotI][1]} rx={kind === 'done' ? 72 : 52} ry={kind === 'done' ? 44 : 32} fill={`url(#${kind === 'done' ? uid + 'pb' : uid + 'pa'})`}
            initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.85, 1] }} transition={{ delay: ignite, duration: 1.6, times: [0, 0.2, 0.6, 1] }} />
          {kind !== 'done' && (
            <motion.ellipse cx={points[N - 1][0]} cy={points[N - 1][1]} rx={58} ry={36} fill={`url(#${uid}pb)`}
              initial={{ opacity: 0 }} animate={{ opacity: 0.75 }} transition={{ delay: lit ? 0.3 : 1.75, duration: 0.6 }} />
          )}
        </g>
        <path d={d} fill="none" stroke={litLook.mid} strokeWidth={7} strokeLinecap="round" strokeDasharray="12 14" mask={`url(#${uid}tm)`} />

        {points.map(([x, y], i) => {
          const isGoal = i === N - 1
          const sz = isGoal ? goalSize : size
          const hot = i === hotI
          const passed = lit && i < hotI
          const look = isGoal ? goalLook : litLook
          // The goal glows faintly ahead of time; it lights fully only when done.
          const litTo = hot ? 1 : passed ? 1 : isGoal ? 0.45 : 0
          const litAt = hot ? ignite : isGoal ? (lit ? 0.3 : 1.75) : 0
          return (
            <g key={days[i]}>
              <motion.ellipse cx={x + 2} cy={y + 3} rx={sz * 0.32} ry={sz * 0.09} fill="#7A4A2A" filter={`url(#${uid}b3)`}
                initial={{ opacity: 0 }} animate={{ opacity: passed || hot ? 0.08 : 0.14 }} transition={{ delay: 0.1 + i * stag, duration: 0.4 }} />
              {(hot || isGoal) && (
                <motion.circle cx={x} cy={y - sz * 0.35} r={sz * 0.7} fill={`url(#${uid}g${i})`}
                  initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: hot ? 1 : 0.8, scale: 1 }} transition={{ delay: litAt, duration: 0.5 }}
                  style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
              )}
              {(hot || isGoal) && <Glow id={`${uid}g${i}`} color={look.mid} />}
              {/* Hops: the wave before the goal lights, or the stops ahead after a stop. */}
              <motion.g
                style={{ transformBox: 'fill-box', transformOrigin: '50% 90%' }}
                initial={{ opacity: 0, scale: lit ? 0.85 : 0.4, y: lit ? 0 : 16 }}
                animate={{
                  opacity: 1,
                  scale: hot ? [lit ? 0.85 : 0.4, 1, 1, kind === 'done' ? 1.6 : 1.5, 1] : kind === 'done' && !isGoal ? [0.85, 1, 1, 1.28, 1] : [lit ? 0.85 : 0.4, 1],
                  y: kind === 'stop' && i > hotI && !isGoal ? [0, 0, 0, -7, 0] : 0,
                }}
                transition={hotOrWave(hot, kind, i, { stag, ignite, wave, hotI, isGoal, lit })}
              >
                <Flame x={x} y={y} sz={sz} look={UNLIT} dim id={`${uid}u${i}`} />
                <motion.g initial={{ opacity: passed ? 1 : 0 }} animate={{ opacity: litTo }} transition={{ delay: litAt, duration: hot ? 0.15 : 0.6 }}>
                  <Flame x={x} y={y} sz={sz} look={look} id={`${uid}l${i}`} />
                </motion.g>
              </motion.g>
              {hot && <Sparks x={x} y={y - sz * 0.4} at={ignite + 0.02} n={kind === 'done' ? 16 : 12} r={kind === 'done' ? 62 : 40} color={look.mid} />}
              {hot && kind === 'done' && (
                <motion.circle cx={x} cy={y - sz * 0.45} r={30} fill="none" stroke={goalLook.mid} strokeWidth={3}
                  initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: [0.3, 3.2], opacity: [0.9, 0] }} transition={{ delay: ignite, duration: 0.7, ease: 'easeOut' }}
                  style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
              )}
              <Label i={i} N={N} x={x} y={y} sz={sz} kind={kind} hot={hot} passed={passed} day={days[i]} goal={goal}
                litLook={litLook} goalLook={goalLook} samples={samples} delay={0.3 + i * stag} ignite={ignite} />
            </g>
          )
        })}
      </svg>

      <motion.div
        className="-mt-6"
        initial={{ opacity: 0, y: 80, scale: 0.5 }}
        animate={kind === 'done'
          ? { opacity: [0, 1, 1, 1, 1, 1], y: [80, -54, -22, 0, -14, 0], rotate: [0, -200, -360, -360, -360, -360], scale: [0.5, 1.05, 1, 1, 1, 1] }
          : { opacity: [0, 1, 1, 1, 1, 1, 1], y: [80, -22, 0, -16, 0, -16, 0], scale: [0.5, 1.04, 1, 1, 1, 1, 1] }}
        transition={{ delay: femataAt, duration: kind === 'done' ? 1.8 : 1.6, ease: 'easeOut',
          times: kind === 'done' ? [0, 0.38, 0.58, 0.72, 0.86, 1] : [0, 0.35, 0.5, 0.62, 0.74, 0.86, 1] }}
      >
        <Femata mood="celebrate" tone="sunrise" size={110} />
      </motion.div>
      <motion.h3
        className="mt-3 text-[28px] font-black leading-tight"
        style={{ color: kind === 'done' ? '#B07A00' : '#F2852A' }}
        initial={{ opacity: 0, y: kind === 'done' ? 0 : 12, scale: kind === 'done' ? 0.6 : 1 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={kind === 'done' ? { delay: titleAt, ...SPRING } : { delay: titleAt, duration: 0.45, ease: EASE }}
      >
        {title}
      </motion.h3>
      <motion.p className="mt-1 max-w-[300px] text-[15px] font-bold" style={{ color: 'var(--clay-dim)' }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: titleAt + 0.3, duration: 0.4 }}>
        {line}
      </motion.p>

      {kind === 'set' && <Confetti delay={titleAt} />}
      {kind === 'done' && <Confetti delay={ignite + 0.1} count={220} />}
      {kind === 'stop' && pop && <Confetti origin={pop} count={50} delay={ignite + 0.05} />}
    </div>
  )
}

function hotOrWave(hot: boolean, kind: RoadKind, i: number, t: { stag: number; ignite: number; wave: number; hotI: number; isGoal: boolean; lit: boolean }) {
  const enter = 0.1 + i * t.stag
  const enterDur = t.lit ? 0.3 : 0.45
  if (hot) {
    // In, rest, then the pop as it lights.
    const end = t.ignite + (kind === 'done' ? 0.6 : 0.45)
    const k = (s: number) => Math.min(1, Math.max(0, (s - enter) / (end - enter)))
    return { scale: { delay: enter, duration: end - enter, times: [0, k(enter + enterDur), k(t.ignite), k(t.ignite + (end - t.ignite) * 0.45), 1] }, opacity: { delay: enter, duration: enterDur }, y: { delay: enter, duration: enterDur } }
  }
  if (kind === 'done' && !t.isGoal) {
    const pulse = 1.05 + i * t.wave
    const end = pulse + 0.32
    const k = (s: number) => (s - enter) / (end - enter)
    return { scale: { delay: enter, duration: end - enter, times: [0, k(enter + enterDur), k(pulse), k(pulse + 0.14), 1] }, opacity: { delay: enter, duration: enterDur } }
  }
  if (kind === 'stop' && i > t.hotI && !t.isGoal) {
    const hop = 1.55 + (i - t.hotI) * 0.06
    const end = hop + 0.35
    const k = (s: number) => (s - enter) / (end - enter)
    return { y: { delay: enter, duration: end - enter, times: [0, k(enter + enterDur), k(hop), k(hop + 0.17), 1] }, scale: { delay: enter, ...SPRING }, opacity: { delay: enter, duration: enterDur } }
  }
  return { scale: { delay: enter, ...SPRING }, y: { delay: enter, ...SPRING }, opacity: { delay: enter, duration: enterDur } }
}

function Flame({ x, y, sz, look, dim, id }: { x: number; y: number; sz: number; look: Look; dim?: boolean; id: string }) {
  return (
    <g transform={`translate(${x - sz / 2} ${y - sz * 0.86}) scale(${sz / 24})`}>
      <defs>
        <linearGradient id={`${id}o`} x1="9" y1="2" x2="15" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={look.mid} /><stop offset=".55" stopColor={look.outer} /><stop offset="1" stopColor={look.outer} />
        </linearGradient>
        <linearGradient id={`${id}c`} x1="12" y1="10" x2="12" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={look.core} /><stop offset="1" stopColor={look.mid} />
        </linearGradient>
        <clipPath id={`${id}k`}><path d={FLAME_PATH} /></clipPath>
      </defs>
      <path d={FLAME_PATH} fill={`url(#${id}o)`} opacity={dim ? 0.7 : 1} />
      {/* Lit from above-left: a bright rim on the left, a touch of shade lower right. */}
      <g clipPath={`url(#${id}k)`}>
        <path d={FLAME_PATH} fill="none" stroke="#fff" strokeWidth={1.4} opacity={dim ? 0.3 : 0.38} transform="translate(1.1 .9)" />
        <ellipse cx="16" cy="18" rx="5" ry="6" fill={dim ? '#8E8A83' : look.outer} opacity={dim ? 0.18 : 0.25} />
      </g>
      <path d={CORE_PATH} fill={`url(#${id}c)`} opacity={dim ? 0.5 : 0.95} />
    </g>
  )
}

function Label({ i, N, x, y, sz, kind, hot, passed, day, goal, litLook, goalLook, samples, delay, ignite }: {
  i: number; N: number; x: number; y: number; sz: number; kind: RoadKind; hot: boolean; passed: boolean; day: number; goal: number
  litLook: Look; goalLook: Look; samples: [number, number][]; delay: number; ignite: number
}) {
  if (i === N - 1) {
    // The goal's pill sits above its flame; when done it turns to a gold ✓ DONE.
    const py = y - sz * 0.86 - 24
    const text = `${goal} DAYS`, w = text.length * 7.6 + 18
    return (
      <>
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: kind === 'done' ? [0, 1, 1, 0] : 1 }}
          transition={kind === 'done' ? { delay, duration: ignite + 0.3 - delay, times: [0, 0.1, 0.9, 1] } : { delay, duration: 0.3 }}>
          <rect x={x - w / 2} y={py} width={w} height={20} rx={10} fill={goalLook.mid} fillOpacity={0.15} />
          <text x={x} y={py + 14.5} textAnchor="middle" fontSize={12} fontWeight={900} letterSpacing=".06em" fill={goalLook.outer}>{text}</text>
        </motion.g>
        {kind === 'done' && (
          <motion.g initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: ignite + 0.2, ...SPRING }}
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
            <rect x={x - 37} y={py} width={74} height={20} rx={10} fill="#FFF1C7" />
            <text x={x} y={py + 14.5} textAnchor="middle" fontSize={12} fontWeight={900} letterSpacing=".06em" fill="#B07A00">✓ DONE</text>
          </motion.g>
        )}
      </>
    )
  }
  const text = hot ? (kind === 'set' ? 'Today' : `Today · ${day}`) : String(day)
  const fs = hot ? 12 : N > 9 ? 11 : 12
  const w = text.length * fs * 0.62, h = fs * 1.25
  const spot = labelSpot(x, y, w, h, samples, sz)
  return (
    <motion.text x={spot.x} y={spot.top + fs} textAnchor="middle" fontSize={fs} fontWeight={hot ? 900 : 800}
      fill={hot ? litLook.outer : passed ? litLook.mid : '#B5B0A8'}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay, duration: 0.3 }}>
      {text}
    </motion.text>
  )
}

function Sparks({ x, y, at, n, r, color }: { x: number; y: number; at: number; n: number; r: number; color: string }) {
  return (
    <>
      {Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2
        return (
          <motion.circle key={k} cx={x} cy={y} r={3} fill={color}
            initial={{ opacity: 0 }} animate={{ opacity: [1, 0], x: [0, Math.cos(a) * r], y: [0, Math.sin(a) * r], scale: [1, 0.3] }}
            transition={{ delay: at, duration: 0.6, ease: 'easeOut' }} />
        )
      })}
    </>
  )
}

function Pool({ id, color, strength }: { id: string; color: string; strength: number }) {
  return (
    <radialGradient id={id}>
      <stop offset="0" stopColor={color} stopOpacity={strength} />
      <stop offset=".5" stopColor={color} stopOpacity={strength * 0.38} />
      <stop offset="1" stopColor={color} stopOpacity={0} />
    </radialGradient>
  )
}

function Glow({ id, color }: { id: string; color: string }) {
  return (
    <defs>
      <radialGradient id={id}>
        <stop offset="0" stopColor={color} stopOpacity={0.27} />
        <stop offset=".6" stopColor={color} stopOpacity={0} />
      </radialGradient>
    </defs>
  )
}
