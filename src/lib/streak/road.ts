/**
 * The flame road: the streak goal drawn as a road climbing from where you
 * started to the goal, with a flame at each stop.
 *
 * Pure geometry here (no DOM), so it can be tested and the component only
 * draws. Coordinates are in a fixed 360 × 340 box the SVG scales to fit.
 */

export const ROAD_W = 360
export const ROAD_H = 340
/** Half the road's width, and how far a label keeps from the road's middle. */
export const ROAD_HALF = 21
const LABEL_CLEAR = 32

/**
 * The stops: the start, then round numbers an even step apart, then the
 * goal. 2s up to 14 days, 5s after that, 10s across a 50-day stretch.
 * A round number too close to the start is skipped (14 → 30: 14, 20, 25, 30).
 */
export function roadStops(from: number, goal: number): number[] {
  const span = goal - from
  const step = span <= 7 ? 1 : span <= 14 ? 2 : span >= 40 ? 10 : 5
  const out = [from]
  for (let d = Math.ceil((from + step / 2) / step) * step; d < goal; d += step) out.push(d)
  out.push(goal)
  return out
}

export interface RoadLayout {
  /** Where each stop's flame stands, on the road's middle line. */
  points: [number, number][]
  /** SVG path along the road's middle. */
  d: string
  /** Flame sizes: the stops, and the bigger goal. */
  size: number
  goalSize: number
  /** How far along the road (0–1) each stop is. */
  at: number[]
  /** Points along the road, for keeping labels off it. */
  samples: [number, number][]
}

/**
 * Stops evenly spaced, climbing from bottom-left to top-right, with a
 * little extra room before the goal so its bigger flame never touches the
 * one before it.
 */
export function roadLayout(count: number): RoadLayout {
  const n = Math.max(2, count)
  const units = n - 2 + 1.6
  const gap = 274 / units
  // The flame drawing fills only about half its box's width, so these
  // sizes leave clear road between flames.
  const size = Math.min(46, Math.round(gap * 1.05))
  const goalSize = Math.min(64, Math.round(size * 1.45))
  const points: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const t = i === n - 1 ? 1 : i / units
    points.push([38 + t * 274, 290 - 190 * Math.sin((t * Math.PI) / 2)])
  }
  // Each leg is a curve that leaves and arrives level, so every flame
  // stands on a flat bit of road.
  let d = `M${points[0][0]} ${points[0][1]}`
  const samples: [number, number][] = [points[0]]
  const lens = [0]
  let total = 0
  for (let i = 1; i < n; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i], mx = (x0 + x1) / 2
    d += ` C${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`
    let [px, py] = points[i - 1]
    for (let k = 1; k <= 24; k++) {
      const t = k / 24, u = 1 - t
      const x = u * u * u * x0 + 3 * u * u * t * mx + 3 * u * t * t * mx + t * t * t * x1
      const y = u * u * u * y0 + 3 * u * u * t * y0 + 3 * u * t * t * y1 + t * t * t * y1
      total += Math.hypot(x - px, y - py)
      samples.push([x, y])
      px = x; py = y
    }
    lens.push(total)
  }
  return { points, d, size, goalSize, at: lens.map((l) => l / total), samples }
}

/**
 * Where a label for the flame at (x, y) goes: just above the flame when that
 * is clear of the road; otherwise under it, moved away from the road, straight
 * down or down-right (whichever is the shorter move), until the whole label
 * is clear of it, the steep part included. Returns its centre x and top.
 */
export function labelSpot(x: number, y: number, w: number, h: number, samples: [number, number][], flame = 0): { x: number; top: number } {
  const clear = (cx: number, top: number, gap = LABEL_CLEAR) => samples.every(([sx, sy]) =>
    Math.hypot(Math.max(cx - w / 2 - sx, 0, sx - cx - w / 2), Math.max(top - sy, 0, sy - top - h)) >= gap)
  // Best: just above its flame (up and a little left where the road climbs
  // close). Above the road there is no shadow, so a smaller gap is enough.
  if (flame) {
    for (let k = 0; k <= 8; k++) {
      const cx = x - 1.2 * k, top = y - flame * 0.86 - h - 2 - 1.6 * k
      if (clear(cx, top, ROAD_HALF + 5)) return { x: cx, top }
    }
  }
  let best = { x, top: y + 22 }, bestMove = Infinity
  for (const [dx, dy] of [[0, 1], [0.6, 0.8]]) {
    for (let k = 0; k <= 60; k++) {
      const cx = x + dx * 2 * k, top = y + 22 + dy * 2 * k
      if (clear(cx, top)) { if (k < bestMove) { bestMove = k; best = { x: cx, top } } break }
    }
  }
  return best
}
