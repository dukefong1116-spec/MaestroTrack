import { describe, expect, it } from 'vitest'
import { lockTitle, minutesOn, pieceToPractice, tasksFor } from '@/lib/widgetData'
import { routeForLink } from '@/lib/nativeWidgets'
import type { Assignment, NextPlan, Piece, PracticeSession } from '@/types'

const piece = (id: string, over: Partial<Piece> = {}) => ({ id, title: id, status: 'active', startedAt: '2026-12-01', ...over }) as Piece
const session = (date: string, durationMinutes: number, pieceName?: string) => ({ id: date + pieceName, date, durationMinutes, pieceName }) as PracticeSession
const task = (status: string, dueDate?: string) => ({ id: status + dueDate, status, dueDate }) as Assignment

describe('widget data', () => {
  it('counts only work waiting for the student, due soonest first', () => {
    const t = tasksFor([task('assigned', '2027-01-08'), task('returned', '2027-01-04'), task('submitted', '2027-01-02'), task('approved', '2027-01-01'), task('active')])
    expect(t.tasksLeft).toBe(3)
    expect(new Date(t.taskDue!).getDate()).toBe(4)
    expect(tasksFor([])).toEqual({ tasksLeft: 0 })
  })

  it('suggests the planned piece, else the one that has waited longest', () => {
    const pieces = [piece('a'), piece('b'), piece('c', { status: 'mastered' })]
    const sessions = [session('2026-12-30', 20, 'a'), session('2026-12-20', 20, 'b')]
    expect(pieceToPractice(null, pieces, sessions)?.id).toBe('b')
    const plan = { items: [{ id: '1', text: 'C', source: 'piece', ref: 'c' }, { id: '2', text: 'A', source: 'piece', ref: 'a' }] } as NextPlan
    expect(pieceToPractice(plan, pieces, sessions)?.id).toBe('a')
    expect(pieceToPractice(null, [pieces[2]], sessions)).toBeUndefined()
  })

  it('adds up minutes by day', () => {
    expect(minutesOn(['2026-12-28', '2026-12-29'], [session('2026-12-28', 20), session('2026-12-28', 15), session('2026-12-27', 9)])).toEqual([35, 0])
  })

  it('never puts a surname on the Lock Screen', () => {
    const all = ['Emma Chen', 'Noah Patel', 'Ava']
    expect(lockTitle('Emma Chen', ['Emma Chen'], all)).toBe('Emma')
    expect(lockTitle('Chen sisters', ['Emma Chen', 'Lily Chen'], all)).toBe('Emma and Lily')
    expect(lockTitle('Group', ['Emma Chen', 'Noah Patel', 'Ava'], all)).toBe('Emma and 2 more')
    expect(lockTitle('Someone Gone', [''], all)).toBe('Lesson')
    expect(lockTitle('Recital with Noah Patel', null, all)).toBe('Recital with Noah')
  })

  it('opens a session on the piece the widget names', () => {
    expect(routeForLink('femata://go?to=/student/session?piece%3DaB3_x-9')).toBe('/student/session?piece=aB3_x-9')
    expect(routeForLink('femata://go?to=/student/session?piece=abc')).toBe('/student/session?piece=abc')
  })
})
