import { describe, expect, it } from 'vitest'
import { suggestSteps } from '../suggest'
import type { Assignment, Piece, PracticeSession } from '@/types'

const piece = (id: string, status = 'active') => ({ id, title: `Piece ${id}`, status }) as unknown as Piece
const sess = (date: string, pieceName?: string, category = 'Scales') =>
  ({ id: date + pieceName, userId: 'u', date, durationMinutes: 20, category, pieceName }) as unknown as PracticeSession

describe('plan suggestions', () => {
  const pieces = [piece('a'), piece('b'), piece('c'), piece('d'), piece('z', 'completed')]
  const sessions = [sess('2026-12-05', 'a'), sess('2026-12-01', 'b'), sess('2026-11-20', 'c')]
  const assignments = [{ id: 'x', title: 'Scale of D' }] as unknown as Assignment[]

  it('teacher work first, then the pieces gone longest, then the quietest categories', () => {
    const out = suggestSteps({ pieces, sessions, assignments, taken: [], today: '2026-12-06' })
    expect(out[0]).toMatchObject({ source: 'assignment', text: 'Scale of D', fromTeacher: true })
    expect(out.filter((s) => s.source === 'piece').map((s) => s.ref)).toEqual(['d', 'c', 'b'])
    const cats = out.filter((s) => s.source === 'category').map((s) => s.text)
    expect(cats).toHaveLength(2)
    expect(cats).not.toContain('Scales')
  })

  it('leaves out what the plan already holds and finished pieces', () => {
    const out = suggestSteps({ pieces, sessions, assignments, taken: ['scale of d', 'Piece d'], today: '2026-12-06', max: 10 })
    expect(out.map((s) => s.text)).not.toContain('Scale of D')
    expect(out.map((s) => s.ref)).not.toContain('d')
    expect(out.map((s) => s.ref)).not.toContain('z')
  })
})
