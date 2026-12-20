import { describe, expect, it } from 'vitest'
import {
  QUESTS, LEVELS, eligible, weeklyDraw, questGoals, questProgress, questShares, questOf, questRow, questText, togetherGoal, type Quest, type QuestCtx,
} from '../quests'

const A = 'a', B = 'b'
const base: QuestCtx = { today: '2026-12-17', members: [A, B], minutes: { a: {}, b: {} }, since: '2026-10-01T00:00:00Z', duet: { on: true, count: 4, best: 4 } }
const quest = (type: Quest['type'], extra: Partial<Quest> = {}): Quest => ({
  type, level: QUESTS[type].level, start: '2026-12-14', end: '2026-12-20', members: [A, B], goal: QUESTS[type].goal, done: false, ...extra,
})
const sess = (date: string, minutes: number, more: Record<string, unknown> = {}) => ({ date, minutes, durationMinutes: minutes, category: 'Repertoire', start: Date.parse(`${date}T17:00:00Z`), ...more })

describe('the bank', () => {
  it('has 20 quests, every one with a level, a kind and a title', () => {
    expect(Object.keys(QUESTS)).toHaveLength(20)
    for (const q of Object.values(QUESTS)) {
      expect(LEVELS).toContain(q.level)
      expect(['sum', 'each', 'joint', 'for']).toContain(q.kind)
      expect(q.title.length).toBeGreaterThan(3)
    }
  })
})

describe('the weekly draw', () => {
  it('is one easy, one medium, one hard', () => {
    const d = weeklyDraw('a_b', '2026-12-14', eligible(base))
    expect(d.map((t) => QUESTS[t].level)).toEqual(['easy', 'medium', 'hard'])
  })
  it('is the same for both friends all week, and changes week to week', () => {
    const e = eligible(base)
    expect(weeklyDraw('a_b', '2026-12-14', e)).toEqual(weeklyDraw('a_b', '2026-12-14', e))
    const weeks = new Set(['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04'].map((w) => weeklyDraw('a_b', w, e).join()))
    expect(weeks.size).toBeGreaterThan(1)
  })
  it('leaves out quests that do not fit, and recent ones', () => {
    const e = eligible({ ...base, recent: ['together'] })
    for (const t of ['firstweek', 'relight', 'welcome', 'concert', 'together']) expect(e).not.toContain(t)
    expect(eligible({ ...base, since: '2026-12-10T00:00:00Z' })).toContain('firstweek')
    expect(eligible({ ...base, duet: { on: true, count: 0, best: 9 } })).toContain('relight')
    expect(eligible({ ...base, concert: true })).toContain('concert')
    expect(eligible({ ...base, minutes: { a: { '2026-12-02': 20 }, b: { '2026-12-16': 20 } } })).toContain('welcome')
  })
})

describe('goals', () => {
  it('sets minutes together from the usual weeks, within 60 to 600', () => {
    expect(togetherGoal({}, {}, '2026-12-17')).toBe(60)
    expect(togetherGoal({ '2026-12-10': 200 }, { '2026-12-12': 200 }, '2026-12-17')).toBe(220)
  })
  it('gives each friend their own goal for ownbest and even', () => {
    const ctx = { ...base, minutes: { a: { '2026-12-12': 100 }, b: {} } }
    expect(questGoals('ownbest', ctx).goals).toEqual({ a: 101, b: 20 })
    expect(questGoals('welcome', { ...base, minutes: { a: {}, b: { '2026-12-16': 30 } } }).for).toBe(A)
  })
})

describe('progress', () => {
  it('adds both friends’ minutes for minutes together', () => {
    const q = questProgress(quest('together', { goal: 60 }), { a: { minutes: { '2026-12-14': 30, '2026-12-01': 99 } }, b: { minutes: { '2026-12-15': 30 } } })
    expect(q.score).toMatchObject({ a: 30, b: 30 })
    expect(q.done).toBe(true)
    expect(questShares(q, A, B)).toEqual({ mine: 0.5, theirs: 0.5, total: 1 })
  })
  it('counts only days both played 10+ minutes for same-day streak', () => {
    const q = questProgress(quest('sameday'), { a: { minutes: { '2026-12-14': 20, '2026-12-15': 20, '2026-12-16': 5 } }, b: { minutes: { '2026-12-14': 20, '2026-12-16': 20 } } })
    expect(q.score?.both).toBe(1)
    expect(q.done).toBe(false)
  })
  it('needs both friends to reach their own goal for each-quests', () => {
    const p = { a: { minutes: {}, sessions: [sess('2026-12-14', 35), sess('2026-12-15', 30), sess('2026-12-16', 40)] }, b: { minutes: {}, sessions: [sess('2026-12-14', 45)] } }
    const q = questProgress(quest('deep'), p)
    expect(q.score).toMatchObject({ a: 3, b: 1 })
    expect(q.done).toBe(false)
  })
  it('reads time of day in each friend’s own zone for the morning club', () => {
    const early = (d: string) => sess(d, 20, { start: Date.parse(`${d}T07:30:00Z`) })
    const q = questProgress(quest('early'), { a: { sessions: [early('2026-12-14'), early('2026-12-15'), early('2026-12-16')], tz: 0 }, b: { sessions: [early('2026-12-14')], tz: 120 } })
    expect(q.score).toMatchObject({ a: 3, b: 0 })
  })
  it('counts practice types between both for fill the wheel', () => {
    const p = { a: { sessions: [sess('2026-12-14', 30, { categoryMinutes: { Scales: 10, Technique: 10, 'Sight Reading': 10 } })] }, b: { sessions: [sess('2026-12-15', 20, { category: 'Improvisation' })] } }
    expect(questProgress(quest('wheel'), p).score?.both).toBe(4)
  })
  it('finds sessions started within the same hour', () => {
    const at = (d: string, h: string) => sess(d, 20, { start: Date.parse(`${d}T${h}:00Z`) })
    const p = { a: { sessions: [at('2026-12-14', '17:00'), at('2026-12-15', '09:00')] }, b: { sessions: [at('2026-12-14', '17:40'), at('2026-12-15', '12:00')] } }
    expect(questProgress(quest('samehour'), p).score?.both).toBe(1)
  })
  it('takes swap a piece on trust', () => {
    const q = questProgress(quest('swap', { marked: { a: true, b: true } }), { a: {}, b: {} })
    expect(q.done).toBe(true)
  })
  it('ignores days outside the quest', () => {
    const q = questProgress(quest('little'), { a: { minutes: { '2026-12-13': 30, '2026-12-21': 30 } }, b: { minutes: {} } })
    expect(q.score?.a).toBe(0)
  })
})

it('reads a quest from before the bank as minutes together', () => {
  const q = questOf({ members: [A, B], quest: { week: '2026-12-14', goal: 200, minutes: { a: 40 }, done: false } })
  expect(q).toMatchObject({ type: 'together', start: '2026-12-14', end: '2026-12-20', goal: 200, score: { a: 40 } })
})

it('puts a quest in words, for either friend', () => {
  expect(questText('sameday', 5)).toBe('Both play on 5 of the 7 days')
  expect(questText('welcome', 3, 'Mia')).toBe('Mia plays on 3 days')
  expect(questText('welcome', 3, 'You')).toBe('You play on 3 days')
})

describe('each friend’s row', () => {
  it('fills with their own part of an each-quest, and stops at full', () => {
    const q = quest('deep', { score: { a: 2, b: 5 } })
    expect(questRow(q, A)).toEqual({ n: 2, goal: 3, fill: 2 / 3 })
    expect(questRow(q, B)?.fill).toBe(1)
  })
  it('shows the shared count on both rows of a joint quest', () => {
    const q = quest('sameday', { score: { a: 0, b: 0, both: 2 } })
    expect(questRow(q, A)).toEqual({ n: 2, goal: 5, fill: 0.4 })
    expect(questRow(q, B)).toEqual(questRow(q, A))
  })
  it('is empty for the friend a welcome-back quest isn’t about', () => {
    const q = quest('welcome', { for: B, score: { a: 4, b: 1 } })
    expect(questRow(q, A)).toBeNull()
    expect(questRow(q, B)?.n).toBe(1)
  })
})
