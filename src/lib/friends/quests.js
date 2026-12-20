/**
 * Friend quests — the bank, the weekly draw and how far a quest has got.
 *
 * Shared by the app and the server (api/_lib/friends.js, the only thing
 * that writes a quest), like duet.js beside it: plain JavaScript, types in
 * quests.d.ts, no imports but duet.js.
 *
 * A quest runs 7 days from the day it starts, each friend's days by their
 * own calendar. Progress is counted only from timer sessions the league
 * server has checked (creditedSessions), so it cannot be typed in. Frozen
 * days don't count: a freeze saves a duet, not a quest day. Swap a piece
 * is the one quest the app can't check; it is on trust, and pays a badge
 * but no freezes.
 *
 * Three kinds of goal:
 *   sum    — both friends add to one total (minutes together)
 *   each   — each friend has their own goal (goals[uid], or goal)
 *   joint  — one count only the two together make (days both played)
 *   for    — only one friend's count (welcoming a friend back)
 */
import { addDays, DUET_MIN } from './duet.js'

export const QUEST_DAYS = 7
/** Quests one student can run at once, across all their friends. */
export const QUESTS_MAX = 3
/** Freezes quests can earn one student in a calendar month. */
export const QUEST_FREEZES_PER_MONTH = 4
/** A quest done in the last this-many days isn't drawn again. */
export const FRESH_DAYS = 21
/** Hours after starting when either friend can still swap the quest, if nobody has played. */
export const SWAP_HOURS = 24

/** Freezes each, and the badge, by level. */
export const REWARD = {
  easy: { freezes: 1, badge: null },
  medium: { freezes: 1, badge: 'quest' },
  hard: { freezes: 2, badge: 'gold' },
}

/**
 * The bank. `text` is the goal as one line ({n} is the number, {friend}
 * the friend, for a 'for' quest the one coming back).
 */
export const QUESTS = {
  together: { level: 'medium', kind: 'sum', unit: 'min', title: 'Minutes together', text: '{n} min between you' },
  sameday: { level: 'medium', kind: 'joint', unit: 'days', goal: 5, title: 'Same-day streak', text: 'Both play on {n} of the 7 days' },
  samehour: { level: 'hard', kind: 'joint', unit: 'times', goal: 3, title: 'Same hour', text: 'Both start a session within the same hour, {n} times' },
  firstweek: { level: 'easy', kind: 'joint', unit: 'days', goal: 3, title: 'First week', text: 'Both play on {n} of the 7 days' },
  little: { level: 'medium', kind: 'each', unit: 'days', goal: 6, title: 'Little and often', text: 'Each play 10+ minutes on {n} days' },
  weekend: { level: 'easy', kind: 'joint', unit: 'days', goal: 2, title: 'Weekend jam', text: 'Both play on Saturday and Sunday' },
  early: { level: 'hard', kind: 'each', unit: 'days', goal: 3, title: 'Morning club', text: 'Each play before 9 AM on {n} days' },
  ownbest: { level: 'medium', kind: 'each', unit: 'min', title: 'Your own best', text: 'Each beat your own minutes from last week' },
  even: { level: 'easy', kind: 'each', unit: 'min', title: 'Even halves', text: 'Each play 3/4 of your usual week' },
  relight: { level: 'easy', kind: 'joint', unit: 'days', goal: 3, title: 'Light it again', text: 'Both play {n} days in a row' },
  welcome: { level: 'easy', kind: 'for', unit: 'days', goal: 3, title: 'Welcome back', text: '{friend} plays on {n} days' },
  wheel: { level: 'medium', kind: 'joint', unit: 'types', goal: 7, title: 'Fill the wheel', text: 'Between you, practise all {n} types' },
  sight: { level: 'medium', kind: 'sum', unit: 'min', goal: 60, title: 'Sight-reading sprint', text: '{n} min of sight reading between you' },
  scales: { level: 'medium', kind: 'each', unit: 'days', goal: 4, title: 'Scale ladder', text: 'Each do scales on {n} days' },
  improv: { level: 'easy', kind: 'each', unit: 'min', goal: 20, title: 'Make it up', text: 'Each improvise for {n} minutes' },
  polish: { level: 'hard', kind: 'each', unit: 'min', goal: 90, title: 'Polish one piece', text: 'Each put {n} min into one piece' },
  concert: { level: 'hard', kind: 'each', unit: 'days', goal: 5, title: 'Concert week', text: 'Each play your pieces on {n} days' },
  swap: { level: 'hard', kind: 'each', unit: 'done', goal: 1, trust: true, title: 'Swap a piece', text: 'Each learn 8 bars of the other’s piece' },
  deep: { level: 'hard', kind: 'each', unit: 'sessions', goal: 3, title: 'Deep focus', text: 'Each do {n} sessions of 30+ minutes' },
  plan: { level: 'medium', kind: 'each', unit: 'sessions', goal: 3, title: 'Plan it, do it', text: 'Each finish {n} sessions with every plan step ticked' },
}

export const LEVELS = ['easy', 'medium', 'hard']
const CATEGORIES = ['Scales', 'Technique', 'Sight Reading', 'Repertoire', 'Memorization', 'Ear Training', 'Improvisation']

/** The goal as one line, ready to show. */
export function questText(type, goal, friendName = 'Your friend') {
  const q = QUESTS[type]
  if (!q) return ''
  const text = friendName === 'You' ? q.text.replace('{friend} plays', 'You play') : q.text
  return text.replace('{n}', String(goal)).replace('{friend}', friendName)
}

/** Monday of a day's week. */
export function mondayOf(day) {
  const dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7
  return addDays(day, -dow)
}

/* ── facts about the two friends, for the draw and the goals ───────── */

function sumDays(minutes, from, to) {
  let n = 0
  for (const [d, m] of Object.entries(minutes || {})) if (d >= from && d <= to) n += m
  return n
}

/** A friend's usual week: their timer minutes over the last 14 days, halved. */
export function usualWeek(minutes, today) {
  return Math.round(sumDays(minutes, addDays(today, -14), addDays(today, -1)) / 2)
}

/** Minutes together for a week: a bit more than the two usually play, in tens. */
export function togetherGoal(a, b, today) {
  const weekly = Math.round(((usualWeek(a, today) + usualWeek(b, today)) * 1.1) / 10) * 10
  return Math.max(60, Math.min(600, weekly))
}

/**
 * Which quests make sense for these two right now. `ctx`:
 *   today, members [a, b], minutes { uid: { day: min } } (verified),
 *   since (friendship start, ISO), duet { on, count, best },
 *   concert (either has a performance in the next 14 days),
 *   recent [type] (done or started in the last FRESH_DAYS days)
 */
export function eligible(ctx) {
  const { today, members, minutes, since, duet, concert, recent = [] } = ctx
  const ageDays = since ? Math.floor((Date.parse(`${today}T12:00:00Z`) - Date.parse(since)) / 86_400_000) : 99
  const away = members.filter((u) => sumDays(minutes[u], addDays(today, -7), addDays(today, -1)) === 0
    && sumDays(minutes[u], addDays(today, -21), addDays(today, -8)) > 0)
  const ok = {
    firstweek: ageDays < 14,
    relight: Boolean(duet?.on) && (duet.count ?? 0) === 0 && (duet.best ?? 0) >= 2,
    welcome: away.length === 1,
    concert: Boolean(concert),
  }
  return Object.keys(QUESTS).filter((t) => (ok[t] ?? true) && !recent.includes(t))
}

/** A number from a string, the same every time: the week's draw is the same for both friends. */
function seeded(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}

/** This week's three: one of each level, at random, the same for both friends all week. */
export function weeklyDraw(pair, week, types) {
  const rand = seeded(`${pair}:${week}`)
  const out = []
  for (const level of LEVELS) {
    const pool = types.filter((t) => QUESTS[t]?.level === level).sort()
    if (pool.length) out.push(pool[Math.floor(rand() * pool.length)])
  }
  return out
}

/** A new quest's goals. `ctx` as for eligible(), and `type`. */
export function questGoals(type, ctx) {
  const q = QUESTS[type]
  const { today, members, minutes } = ctx
  if (type === 'together') return { goal: togetherGoal(minutes[members[0]], minutes[members[1]], today) }
  if (type === 'ownbest') {
    return { goals: Object.fromEntries(members.map((u) => [u, Math.max(20, sumDays(minutes[u], addDays(today, -7), addDays(today, -1)) + 1)])) }
  }
  if (type === 'even') {
    return { goals: Object.fromEntries(members.map((u) => [u, Math.max(20, Math.round((usualWeek(minutes[u], today) * 0.75) / 5) * 5)])) }
  }
  if (type === 'welcome') {
    const away = members.find((u) => sumDays(minutes[u], addDays(today, -7), addDays(today, -1)) === 0)
    return { goal: q.goal, for: away ?? members[0] }
  }
  return { goal: q.goal }
}

/* ── progress ──────────────────────────────────────────────────────── */

const inWindow = (d, quest) => d >= quest.start && d <= quest.end

/** A session's minutes by practice type, scaled to what was credited. */
function byCategory(s) {
  const raw = s.categoryMinutes && Object.keys(s.categoryMinutes).length ? s.categoryMinutes : { [s.category]: s.durationMinutes ?? s.minutes }
  const total = Object.values(raw).reduce((n, m) => n + (Number(m) || 0), 0) || 1
  const k = Math.min(1, (s.minutes ?? total) / total)
  const out = {}
  for (const [c, m] of Object.entries(raw)) out[c] = (Number(m) || 0) * k
  return out
}

function byPiece(s) {
  const raw = s.pieceMinutes && Object.keys(s.pieceMinutes).length ? s.pieceMinutes : s.pieceName ? { [s.pieceName]: s.durationMinutes ?? s.minutes } : {}
  const total = Object.values(raw).reduce((n, m) => n + (Number(m) || 0), 0) || 1
  const k = Math.min(1, (s.minutes ?? total) / total)
  const out = {}
  for (const [p, m] of Object.entries(raw)) out[p] = (Number(m) || 0) * k
  return out
}

/** Days in the window a friend played DUET_MIN+ timer minutes, by their own calendar. */
function playedDays(p, quest) {
  return Object.entries(p.minutes || {}).filter(([d, m]) => inWindow(d, quest) && m >= DUET_MIN).map(([d]) => d).sort()
}

/** One friend's own count, for 'each', 'sum' and 'for' quests. */
function own(type, p, quest, uid) {
  const sessions = (p.sessions || []).filter((s) => inWindow(s.date, quest))
  const cat = (name) => sessions.reduce((n, s) => n + (byCategory(s)[name] || 0), 0)
  const daysWith = (name) => new Set(sessions.filter((s) => (byCategory(s)[name] || 0) > 0).map((s) => s.date)).size
  switch (type) {
    case 'together': case 'ownbest': case 'even':
      return Object.entries(p.minutes || {}).reduce((n, [d, m]) => (inWindow(d, quest) ? n + m : n), 0)
    case 'little': case 'welcome':
      return playedDays(p, quest).length
    case 'early':
      return new Set(sessions.filter((s) => Number.isFinite(s.start) && new Date(s.start + (p.tz || 0) * 60_000).getUTCHours() < 9).map((s) => s.date)).size
    case 'sight': return Math.round(cat('Sight Reading'))
    case 'scales': return daysWith('Scales')
    case 'improv': return Math.round(cat('Improvisation'))
    case 'concert': return daysWith('Repertoire')
    case 'polish': {
      const pieces = {}
      for (const s of sessions) for (const [k, m] of Object.entries(byPiece(s))) pieces[k] = (pieces[k] || 0) + m
      return Math.round(Math.max(0, ...Object.values(pieces)))
    }
    case 'deep': return sessions.filter((s) => s.minutes >= 30).length
    case 'plan': return sessions.filter((s) => s.plan?.items?.length && s.plan.items.every((i) => i.done)).length
    case 'swap': return quest.marked?.[uid] ? 1 : 0
    default: return 0
  }
}

/** The count only the two together make, for 'joint' quests. */
function joint(type, a, b, quest) {
  const da = playedDays(a, quest), db = new Set(playedDays(b, quest))
  const both = da.filter((d) => db.has(d))
  switch (type) {
    case 'sameday': case 'firstweek': return both.length
    case 'weekend': {
      const sat = both.some((d) => new Date(`${d}T12:00:00Z`).getUTCDay() === 6)
      const sun = both.some((d) => new Date(`${d}T12:00:00Z`).getUTCDay() === 0)
      return (sat ? 1 : 0) + (sun ? 1 : 0)
    }
    case 'relight': {
      let best = 0, run = 0, prev = ''
      for (const d of both) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d }
      return best
    }
    case 'samehour': {
      const sa = (a.sessions || []).filter((s) => inWindow(s.date, quest) && Number.isFinite(s.start))
      const sb = (b.sessions || []).filter((s) => inWindow(s.date, quest) && Number.isFinite(s.start))
      const days = new Set()
      for (const x of sa) if (sb.some((y) => Math.abs(x.start - y.start) <= 3_600_000)) days.add(x.date)
      return days.size
    }
    case 'wheel': {
      const seen = new Set()
      for (const p of [a, b]) for (const s of p.sessions || []) if (inWindow(s.date, quest)) for (const [c, m] of Object.entries(byCategory(s))) if (m > 0 && CATEGORIES.includes(c)) seen.add(c)
      return seen.size
    }
    default: return 0
  }
}

/**
 * Where a quest stands. `practice[uid]` is { minutes: { day: min },
 * sessions: credited timer sessions, tz }. Returns the quest with fresh
 * `score` ({ uid: n }, plus `both` for joint quests) and `done`.
 */
export function questProgress(quest, practice) {
  const q = QUESTS[quest.type]
  if (!q) return quest
  const [a, b] = quest.members
  const pa = practice[a] || {}, pb = practice[b] || {}
  const score = { [a]: own(quest.type, pa, quest, a), [b]: own(quest.type, pb, quest, b) }
  if (q.kind === 'joint') score.both = joint(quest.type, pa, pb, quest)
  return { ...quest, score, done: Boolean(quest.done) || isDone(quest, score) }
}

/** A quest's goal for one friend. */
export const goalFor = (quest, uid) => quest.goals?.[uid] ?? quest.goal ?? 0

export function isDone(quest, score) {
  const q = QUESTS[quest.type]
  if (!q) return false
  const [a, b] = quest.members
  if (q.kind === 'sum') return score[a] + score[b] >= quest.goal
  if (q.kind === 'joint') return (score.both ?? 0) >= quest.goal
  if (q.kind === 'for') return (score[quest.for] ?? 0) >= quest.goal
  return score[a] >= goalFor(quest, a) && score[b] >= goalFor(quest, b)
}

/**
 * How far along, 0 to 1, and each friend's share of the ring: for a sum,
 * their minutes over the goal; for each, their part of both goals; for
 * joint and for, the one count.
 */
export function questShares(quest, uid, friend) {
  const q = QUESTS[quest.type]
  const s = quest.score || {}
  const c = (n) => Math.max(0, Math.min(1, n))
  if (!q) return { mine: 0, theirs: 0, total: 0 }
  if (q.kind === 'sum') { const g = Math.max(1, quest.goal); const m = c((s[uid] || 0) / g); const t = c(Math.min(1 - m, (s[friend] || 0) / g)); return { mine: m, theirs: t, total: m + t } }
  if (q.kind === 'each') { const m = c((s[uid] || 0) / Math.max(1, goalFor(quest, uid))) / 2; const t = c((s[friend] || 0) / Math.max(1, goalFor(quest, friend))) / 2; return { mine: m, theirs: t, total: m + t } }
  const n = q.kind === 'joint' ? s.both || 0 : s[quest.for] || 0
  const total = c(n / Math.max(1, quest.goal))
  return { mine: total / 2, theirs: total / 2, total }
}

/**
 * One friend's row on the quest card: their count, the goal it fills
 * toward, and how full, 0 to 1. A joint quest only has the count the two
 * make together, so both rows show it; null when the quest isn't theirs.
 */
export function questRow(quest, who) {
  const q = QUESTS[quest.type]
  if (!q || (q.kind === 'for' && quest.for !== who)) return null
  const n = (q.kind === 'joint' ? quest.score?.both : quest.score?.[who]) ?? 0
  const goal = goalFor(quest, who)
  return { n, goal, fill: Math.max(0, Math.min(1, n / Math.max(1, goal))) }
}

/** Is a quest still running on `today` (the caller's own day)? */
export const questRunning = (quest, today) => Boolean(quest?.type) && today <= quest.end

/** A friendship's quest in today's shape: one from before the bank was a week of minutes together. */
export function questOf(f) {
  const q = f?.quest
  if (!q) return null
  if (q.type) return q
  if (!q.week) return null
  const m = q.minutes || {}
  return { type: 'together', level: 'medium', start: q.week, end: addDays(q.week, 6), goal: q.goal, members: f.members, score: { ...m }, done: Boolean(q.done) }
}
