import { describe, expect, it } from 'vitest'
import { addDays, coveredDays, duetAfter, duetCount, duetToday, localDay, milestoneFor, pairOf } from '../duet'

const run = (end: string, n: number) => Array.from({ length: n }, (_, i) => addDays(end, -(n - 1 - i)))

describe('duet streaks', () => {
  it('pairs the same way whichever friend asks', () => {
    expect(pairOf('b', 'a')).toBe('a_b')
    expect(pairOf('a', 'b')).toBe('a_b')
  })

  it('counts the days both friends covered', () => {
    const days = run('2026-12-09', 5)
    expect(duetCount(days, days, '2026-12-01', '2026-12-09', '2026-12-09')).toEqual({ count: 5, through: '2026-12-09' })
  })

  it('does not break on today while a friend still has time', () => {
    const me = run('2026-12-09', 4)
    const them = run('2026-12-08', 3)
    expect(duetCount(me, them, '2026-12-01', '2026-12-09', '2026-12-09').count).toBe(3)
  })

  it('breaks on a past day someone missed', () => {
    const me = run('2026-12-09', 6)
    const them = [...run('2026-12-05', 3), '2026-12-07', '2026-12-08', '2026-12-09']
    expect(duetCount(me, them, '2026-12-01', '2026-12-09', '2026-12-09').count).toBe(3)
  })

  it('never counts days before the duet started', () => {
    const days = run('2026-12-09', 10)
    expect(duetCount(days, days, '2026-12-07', '2026-12-09', '2026-12-09').count).toBe(3)
  })

  it('judges each friend by their own calendar', () => {
    // Ana is already on the 10th; Mia, 15 hours behind, is still on the 9th.
    const ana = run('2026-12-10', 3)
    const mia = run('2026-12-09', 2)
    expect(duetCount(ana, mia, '2026-12-01', '2026-12-10', '2026-12-09').count).toBe(2)
    // Once Mia's 10th is over without practice, the duet ends there.
    expect(duetCount(ana, mia, '2026-12-01', '2026-12-11', '2026-12-11').count).toBe(0)
  })

  it('counts freezes and lesson days as covered', () => {
    const covered = coveredDays({ '2026-12-07': 12, '2026-12-08': 4 }, ['2026-12-08'], '2026-12-01', '2026-12-09')
    expect(covered).toEqual(['2026-12-07', '2026-12-08'])
  })

  it('ignores short sessions', () => {
    expect(coveredDays({ '2026-12-07': 9 }, [], '2026-12-01', '2026-12-09')).toEqual([])
  })

  it('says where today stands', () => {
    expect(duetToday(['2026-12-09'], [], '2026-12-09')).toBe('me')
    expect(duetToday(['2026-12-09'], ['2026-12-09'], '2026-12-09')).toBe('both')
    expect(duetToday([], ['2026-12-09'], '2026-12-09')).toBe('them')
    expect(duetToday(undefined, undefined, '2026-12-09')).toBe('neither')
  })

  it('names the milestone reached', () => {
    expect(milestoneFor(6)).toBe(0)
    expect(milestoneFor(7)).toBe(7)
    expect(milestoneFor(45)).toBe(30)
    expect(milestoneFor(100)).toBe(100)
  })

  it('works across a daylight-saving change', () => {
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09')
    expect(addDays('2026-11-01', -1)).toBe('2026-10-31')
    expect(localDay(Date.UTC(2026, 11, 9, 23, 30), 60)).toBe('2026-12-10')
  })

  it('updates a friendship: days kept, count, best and milestone', () => {
    const f = { members: ['a', 'b'] as [string, string], duet: { on: true, startedAt: '2026-11-01', count: 2, best: 9 } }
    const days = run('2026-12-09', 8)
    const next = duetAfter(f, { a: { covered: days, today: '2026-12-09', tz: 0 }, b: { covered: days, today: '2026-12-09', tz: -480 } })
    expect(next.duet).toMatchObject({ on: true, count: 8, best: 9, through: '2026-12-09', milestone: 7 })
    expect(next.tz).toEqual({ a: 0, b: -480 })
    expect(next.days.a).toHaveLength(8)
  })

  it('builds a long duet on the count it stored', () => {
    const days = run('2026-12-09', 14)
    const prev = { count: 120, through: '2026-12-07' }
    expect(duetCount(days, days, '2026-01-01', '2026-12-09', '2026-12-09', prev)).toEqual({ count: 122, through: '2026-12-09' })
    // A miss after the stored day still ends it.
    const gap = days.filter((d) => d !== '2026-12-08')
    expect(duetCount(gap, days, '2026-01-01', '2026-12-09', '2026-12-09', prev).count).toBe(1)
  })

  it('keeps only the last two weeks of days', () => {
    const f = { members: ['a', 'b'] as [string, string], duet: { on: false, count: 0, best: 0 } }
    const next = duetAfter(f, { a: { covered: run('2026-12-09', 30), today: '2026-12-09', tz: 0 } })
    expect(next.days.a[0]).toBe('2026-11-26')
    expect(next.duet.count).toBe(0)
  })
})
