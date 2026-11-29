import { beforeEach, describe, expect, it } from 'vitest'
import { LINES } from '../lines'
import { afterSessionSpeech, announce, fill, line, studentTalk, type StudentState } from '../talk'
import type { AppNotification } from '@/lib/utils/notifications'
import type { SessionReward } from '@/lib/utils/gamification'

const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v) },
    removeItem: (k: string) => { store.delete(k) },
  }
})

const base: StudentState = {
  vars: { name: 'Ana', instrument: 'cello', teacher: 'Emma' },
  streak: 16, best: 20, todayLit: false, frozen: false, todayMinutes: 0, goal: 30, news: [], hour: 15,
}

describe('the line collection', () => {
  it('has lines in every topic, and only known blanks', () => {
    const known = new Set(['name', 'instrument', 'streak', 'next', 'minutes', 'goal', 'left', 'best', 'milestone', 'toMilestone', 'teacher', 'title', 'time', 'student', 'count'])
    for (const [topic, lines] of Object.entries(LINES)) {
      expect(lines.length, topic).toBeGreaterThan(0)
      for (const l of lines) for (const m of l.matchAll(/\{(\w+)\}/g)) expect(known.has(m[1]), `${topic}: ${l}`).toBe(true)
    }
  })
})

describe('fill and line', () => {
  it('skips a line whose blank has nothing to fill it', () => {
    expect(fill('Hi {name}', {})).toBeNull()
    expect(fill('Hi {name}', { name: 'Ana' })).toBe('Hi Ana')
  })
  it('does not repeat a line until the topic has run out', () => {
    const seen = new Set<string>()
    for (let i = 0; i < LINES.jokes.length; i++) seen.add(line('jokes', {})!)
    expect(seen.size).toBe(LINES.jokes.length)
  })
})

describe('what a tap says first', () => {
  it('a frozen streak comes first', () => {
    expect(studentTalk({ ...base, frozen: true }, 0).mood).toBe('cool')
  })
  it('in the evening, a streak at risk', () => {
    const s = studentTalk({ ...base, hour: 20 }, 0)
    expect(s.text).toMatch(/30|16/)
  })
  it('goal done once today is lit and the goal reached', () => {
    expect(studentTalk({ ...base, todayLit: true, todayMinutes: 40 }, 0).mood).toBe('celebrate')
  })
  it('studio news before everything else', () => {
    const n: AppNotification = { id: 'assignment:a1:new', kind: 'assignment-new', title: 'New assignment', body: 'Minuet, bars 1-16', at: new Date().toISOString(), to: '/x', priority: 60, sticker: 'book' }
    const s = studentTalk({ ...base, frozen: true, news: [n] }, 0)
    expect(s.text).toContain('Minuet')
    expect(s.action?.to).toBe('/x')
  })
  it('later taps say something else, never nothing', () => {
    for (let i = 1; i < 30; i++) expect(studentTalk(base, i).text.length).toBeGreaterThan(0)
  })
})

describe('studio news is announced once', () => {
  it('says it, then not again', () => {
    const n: AppNotification = { id: 'message:m1', kind: 'message-new', title: 'Emma sent a message', at: new Date().toISOString(), to: '/m', priority: 80, sticker: 'message' }
    expect(announce([n], base.vars)).not.toBeNull()
    expect(announce([n], base.vars)).toBeNull()
  })
})

describe('after a session', () => {
  const r: SessionReward = {
    minutes: 25, streakBefore: 16, streakAfter: 17, streakState: 'extended', sessionsToday: 1, minutesToday: 25, isFirstEver: false,
    hitDailyGoal: false, milestone: null, isLongestStreak: false, minutesToLight: 0, thawed: false, stillFrozen: false,
    freezeEarned: null, comeback: null, restored: null,
  } as SessionReward
  it('names the streak', () => {
    expect(afterSessionSpeech(r, { name: 'Ana' })?.text).toMatch(/17/)
  })
  it('celebrates a milestone', () => {
    expect(afterSessionSpeech({ ...r, milestone: 30, streakAfter: 30 }, {})?.text).toMatch(/30/)
  })
})
