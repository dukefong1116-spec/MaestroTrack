import type { FemataMood } from '@/components/femata/Femata'
import type { AppNotification } from '@/lib/utils/notifications'
import type { SessionReward } from '@/lib/utils/gamification'
import { LINES, type Topic } from './lines'

/**
 * What Femata says: the topic that matters most right now, then a line
 * from that topic in src/lib/femata/lines.ts that has not been said lately.
 */
export interface Speech {
  text: string
  mood: FemataMood
  /** A button in the bubble: "Open it" and where it goes. */
  action?: { label: string; to: string }
}

export type Vars = Partial<Record<'name' | 'instrument' | 'streak' | 'next' | 'minutes' | 'goal' | 'left' | 'best'
  | 'milestone' | 'toMilestone' | 'teacher' | 'title' | 'time' | 'student' | 'count', string | number>>

const TALKS_KEY = 'femata_talks'
const RECENT_KEY = 'femata_said'
const ANNOUNCED_KEY = 'femata_announced'

/** Settings › Appearance › Femata talks. On unless switched off, per device. */
export function femataTalks(): boolean {
  try { return localStorage.getItem(TALKS_KEY) !== 'off' } catch { return true }
}
export function setFemataTalks(on: boolean): void {
  try { localStorage.setItem(TALKS_KEY, on ? 'on' : 'off') } catch { /* this visit only */ }
}

function readList(key: string): string[] {
  try { const v = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}
function writeList(key: string, list: string[], keep: number) {
  try { localStorage.setItem(key, JSON.stringify(list.slice(-keep))) } catch { /* fine */ }
}

/** Fills the blanks; null when one of them has nothing to fill it. */
export function fill(line: string, vars: Vars): string | null {
  let missing = false
  const out = line.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = vars[k as keyof Vars]
    if (v === undefined || v === null || v === '') { missing = true; return '' }
    return String(v)
  })
  return missing ? null : out
}

/** A line from the topic, skipping the last 60 said on this device; null if none fits. */
export function line(topic: Topic, vars: Vars, random = Math.random): string | null {
  const all = LINES[topic] as readonly string[]
  const recent = readList(RECENT_KEY)
  const fits = all.map((l, i) => ({ id: `${topic}:${i}`, text: fill(l, vars) })).filter((c): c is { id: string; text: string } => c.text !== null)
  if (!fits.length) return null
  const fresh = fits.filter((c) => !recent.includes(c.id))
  const pool = fresh.length ? fresh : fits
  const pick = pool[Math.floor(random() * pool.length)]
  writeList(RECENT_KEY, [...recent.filter((r) => r !== pick.id), pick.id], 60)
  return pick.text
}

function say(topic: Topic, vars: Vars, mood: FemataMood, action?: Speech['action']): Speech | null {
  const text = line(topic, vars)
  return text ? { text, mood, ...(action ? { action } : {}) } : null
}

const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365, 500, 1000]

/* ── studio news: said once, by itself, when Today opens ──────────── */

const NEWS: Partial<Record<AppNotification['kind'], { topic: Topic; label: string; mood: FemataMood }>> = {
  'assignment-new': { topic: 'assignment', label: 'Open it', mood: 'excited' },
  'message-new': { topic: 'message', label: 'Read it', mood: 'surprised' },
  'piece-from-teacher': { topic: 'piece', label: 'See it', mood: 'happy' },
  'lesson-soon': { topic: 'lessonSoon', label: 'Calendar', mood: 'excited' },
  'lesson-tomorrow': { topic: 'lessonTomorrow', label: 'Calendar', mood: 'wink' },
  'league-passed': { topic: 'leaguePassed', label: 'League', mood: 'surprised' },
  'league-results': { topic: 'leagueResults', label: 'See results', mood: 'excited' },
  'league-last-day': { topic: 'leagueLastDay', label: 'League', mood: 'focused' },
  'submission-received': { topic: 'tSubmission', label: 'Review', mood: 'happy' },
  'join-request': { topic: 'tJoin', label: 'Students', mood: 'surprised' },
  'lesson-note-due': { topic: 'tNoteDue', label: 'Notes', mood: 'thinking' },
}

/** "3:30 PM" from a notification line that has a time in it. */
function timeIn(n: AppNotification): string | undefined {
  return `${n.title} ${n.body ?? ''}`.match(/\d{1,2}:\d{2}\s?(AM|PM|am|pm)?/)?.[0]
}

function newsSpeech(n: AppNotification, base: Vars, teacher = false): Speech | null {
  const how = NEWS[n.kind]
  if (!how) return null
  const topic: Topic = teacher && n.kind === 'message-new' ? 'tMessage' : how.topic
  const title = n.kind === 'assignment-new' || n.kind === 'piece-from-teacher' ? n.body : n.title
  return say(topic, { ...base, title, time: timeIn(n), student: n.title.split(' ')[0] }, how.mood, { label: how.label, to: n.to })
}

/**
 * Studio news from the last few days that Femata has not mentioned yet
 * on this device: the most important one, once. Remembered as said.
 */
export function announce(items: AppNotification[], base: Vars, teacher = false, now = Date.now()): Speech | null {
  const said = readList(ANNOUNCED_KEY)
  const fresh = items
    .filter((n) => NEWS[n.kind] && !said.includes(n.id) && now - Date.parse(n.at) < 3 * 86_400_000)
    .sort((a, b) => b.priority - a.priority)
  for (const n of fresh) {
    const s = newsSpeech(n, base, teacher)
    writeList(ANNOUNCED_KEY, [...readList(ANNOUNCED_KEY), n.id], 200)
    if (s) return s
  }
  return null
}

/** True the first time it is asked after the app opens, then false: Femata says hello once per launch. */
let greeted = false
export function firstLook(): boolean {
  if (greeted) return false
  greeted = true
  return true
}

/* ── a tap: the most important thing first, then something else ──── */

export interface StudentState {
  vars: Vars
  streak: number
  best: number
  todayLit: boolean
  frozen: boolean
  todayMinutes: number
  goal: number
  news: AppNotification[]
  hour?: number
}

function greeting(hour: number): Topic {
  return hour < 5 ? 'lateNight' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : hour < 23 ? 'evening' : 'lateNight'
}

/** What a student hears on the nth tap (0 = the first since the page opened). */
export function studentTalk(s: StudentState, tap: number, random = Math.random): Speech {
  const hour = s.hour ?? new Date().getHours()
  const left = Math.max(1, s.goal - s.todayMinutes)
  const milestone = MILESTONES.find((m) => m > s.streak)
  const vars: Vars = {
    ...s.vars, streak: s.streak, next: s.streak + 1, minutes: s.todayMinutes, goal: s.goal, left,
    best: s.best > 0 ? s.best : undefined,
    milestone, toMilestone: milestone ? milestone - s.streak : undefined,
  }

  // In order of importance: what matters right now.
  const important: (Speech | null)[] = [
    ...s.news.slice(0, 2).map((n) => newsSpeech(n, vars)),
    s.frozen && !s.todayLit ? say('frozen', vars, 'cool') : null,
    !s.todayLit && s.streak > 0 && hour >= 19 ? say('atRisk', vars, 'sad') : null,
    !s.todayLit && s.streak === 0 ? say('startStreak', vars, 'happy') : null,
    !s.todayLit && s.streak > 0 ? say('notYet', vars, 'wink') : null,
    s.todayLit && s.todayMinutes >= s.goal ? say('goalDone', vars, 'celebrate') : null,
    s.todayLit && s.todayMinutes < s.goal ? say('litToday', vars, 'proud') : null,
  ]
  const first = important.find((x): x is Speech => !!x)
  if (tap === 0 && first) return first

  // Later taps: a mix of the day, the streak, and some fun.
  const extras: Topic[] = [greeting(hour), 'tips', 'facts', 'jokes', 'pat']
  if (milestone && milestone - s.streak <= 5 && s.streak > 0) extras.push('milestoneNear')
  if (s.best > s.streak && s.streak > 0) extras.push('bestStreak')
  const moods: FemataMood[] = ['happy', 'wink', 'cool', 'in-love', 'excited']
  for (let tries = 0; tries < 6; tries++) {
    const topic = extras[Math.floor(random() * extras.length)]
    const out = say(topic, vars, moods[Math.floor(random() * moods.length)])
    if (out) return out
  }
  return first ?? { text: 'Hi!', mood: 'happy' }
}

/* ── the practice session screen ──────────────────────────────────── */

export function sessionTalk(o: { running: boolean; minutes: number; todayBefore: number; goal: number; name?: string }): Speech {
  const today = o.todayBefore + o.minutes
  const vars: Vars = { name: o.name, minutes: o.minutes, left: Math.max(1, o.goal - today), goal: o.goal }
  if (!o.running) return say('sessionPaused', vars, 'sleepy') ?? { text: 'Paused.', mood: 'sleepy' }
  if (today >= o.goal && o.todayBefore < o.goal) return say('sessionGoal', vars, 'celebrate') ?? { text: 'Goal!', mood: 'celebrate' }
  if (today >= o.goal / 2 && today < o.goal && Math.random() < 0.4) return say('sessionHalfway', vars, 'focused') ?? { text: 'Keep going!', mood: 'focused' }
  const pool: Topic[] = ['sessionRunning', 'sessionRunning', 'tips']
  return say(pool[Math.floor(Math.random() * pool.length)], vars, 'focused') ?? { text: "You've got this!", mood: 'focused' }
}

/* ── right after a session is saved ───────────────────────────────── */

export function afterSessionSpeech(r: SessionReward, vars: Vars): Speech | null {
  const v: Vars = { ...vars, streak: r.streakAfter, minutes: r.minutes }
  if (r.isFirstEver) return say('afterFirst', v, 'excited')
  if (r.thawed) return say('afterThawed', v, 'celebrate')
  if (r.milestone) return say('afterMilestone', { ...v, streak: r.milestone }, 'celebrate')
  if (r.isLongestStreak && r.streakAfter > 2) return say('afterLongest', v, 'celebrate')
  if (r.hitDailyGoal) return say('afterGoal', v, 'proud')
  if (r.minutes >= 45) return say('afterLong', v, 'in-love')
  if (r.minutes < 10) return say('afterShort', v, 'happy')
  if (r.streakAfter > 1) return say('afterStreak', v, 'proud')
  return say('afterShort', v, 'happy')
}

/* ── teachers ─────────────────────────────────────────────────────── */

export function teacherTalk(o: { vars: Vars; news: AppNotification[] }, tap: number, random = Math.random): Speech {
  if (tap === 0) {
    for (const n of o.news.slice(0, 3)) {
      const s = newsSpeech(n, o.vars, true)
      if (s) return s
    }
  }
  const pool: Topic[] = ['tGreeting', 'facts', 'jokes', 'pat']
  return say(pool[Math.floor(random() * pool.length)], o.vars, 'happy') ?? { text: 'Hi!', mood: 'happy' }
}
