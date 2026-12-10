/**
 * Duet streaks — every rule, in one place.
 *
 * Shared by the app (what to show right now) and by the server
 * (api/_lib/friends.js, the only thing that writes a duet's count). One
 * copy, so the number on a phone is the number the server keeps.
 *
 * Plain JavaScript with types beside it (duet.d.ts) and no imports:
 * Vercel's functions load this file as it is, like league/rules.js.
 *
 * A day is a calendar date, 'yyyy-MM-dd', in each friend's own time zone —
 * the same `date` a session carries. A friend covers a day by practising
 * DUET_MIN timer minutes on it, or by a day their own streak holds anyway
 * (a freeze, a lesson day, a comeback). A duet day counts when both have
 * covered the same date.
 */

/** Timer minutes that make a practice day: the league's rule, on purpose. */
export const DUET_MIN = 10
/** Duet streaks one student can run at once. */
export const DUET_MAX = 5
/** Friends one student can have. */
export const FRIENDS_MAX = 50
/** Counts that are celebrated. */
export const MILESTONES = [7, 30, 100]
/** Days of each friend's practice kept on the friendship. */
export const KEEP_DAYS = 14

function noon(day) {
  return new Date(`${day}T12:00:00Z`)
}
function fmt(d) {
  return d.toISOString().slice(0, 10)
}
export function addDays(day, n) {
  const d = noon(day)
  d.setUTCDate(d.getUTCDate() + n)
  return fmt(d)
}
/** The calendar day at `nowMs` for someone `offsetMin` minutes east of UTC. */
export function localDay(nowMs, offsetMin) {
  return fmt(new Date(nowMs + (offsetMin || 0) * 60_000))
}

/** The pair's id: both uids, sorted, joined. Rules rebuild it the same way. */
export function pairOf(a, b) {
  return a < b ? `${a}_${b}` : `${b}_${a}`
}

/** Days from `from` to `to` (inclusive) a friend covered, oldest first. */
export function coveredDays(minutes, holds, from, to) {
  const out = new Set()
  for (const [day, m] of Object.entries(minutes || {})) if (day >= from && day <= to && m >= DUET_MIN) out.add(day)
  for (const day of holds || []) if (day >= from && day <= to) out.add(day)
  return [...out].sort()
}

/**
 * The duet's length: walking back from the later of the two friends'
 * todays. A day still open for a friend who hasn't covered it yet (their
 * today, or later) neither counts nor breaks; the first day both have had
 * the chance to cover and one didn't ends the walk. Nothing before
 * `startedAt` counts.
 *
 * The server keeps only a few weeks of practice, so a long duet builds on
 * the count it stored before (`prev`): reaching the last day that count
 * went up to, unbroken, adds it on instead of walking further.
 */
export function duetCount(a, b, startedAt, todayA, todayB, prev) {
  const A = new Set(a || []), B = new Set(b || [])
  const latest = todayA > todayB ? todayA : todayB
  let count = 0, through
  for (let d = latest; !startedAt || d >= startedAt; d = addDays(d, -1)) {
    const hasA = A.has(d), hasB = B.has(d)
    if (hasA && hasB) {
      if (prev?.through === d && prev.count > 0) {
        count += prev.count
        if (!through) through = d
        break
      }
      count++
      if (!through) through = d
      continue
    }
    const openA = !hasA && d >= todayA
    const openB = !hasB && d >= todayB
    if ((hasA || openA) && (hasB || openB)) continue
    break
  }
  return { count, through }
}

/** Where today stands, seen from one friend: who has covered `day`. */
export function duetToday(mine, theirs, day) {
  const me = (mine || []).includes(day), them = (theirs || []).includes(day)
  return me && them ? 'both' : me ? 'me' : them ? 'them' : 'neither'
}

/** The highest milestone a count has reached, or 0. */
export function milestoneFor(count) {
  let m = 0
  for (const x of MILESTONES) if (count >= x) m = x
  return m
}

/**
 * The server's update to a friendship after either friend practised.
 * `practice[uid]` is { covered: string[], today: string, tz: number }.
 */
export function duetAfter(f, practice) {
  const [a, b] = f.members
  const pa = practice[a], pb = practice[b]
  const days = { ...(f.days || {}) }
  const tz = { ...(f.tz || {}) }
  for (const [uid, p] of [[a, pa], [b, pb]]) {
    if (!p) continue
    const from = addDays(p.today, -(KEEP_DAYS - 1))
    days[uid] = (p.covered || []).filter((d) => d >= from && d <= p.today)
    tz[uid] = p.tz
  }
  const duet = { ...(f.duet || { on: false, count: 0, best: 0 }) }
  if (duet.on && pa && pb) {
    const { count, through } = duetCount(pa.covered, pb.covered, duet.startedAt, pa.today, pb.today, duet)
    duet.count = count
    duet.best = Math.max(duet.best || 0, count)
    if (through) duet.through = through
    else delete duet.through
    const m = milestoneFor(count)
    if (m) duet.milestone = m
    else delete duet.milestone
  }
  return { days, tz, duet }
}
