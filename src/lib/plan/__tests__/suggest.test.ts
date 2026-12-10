import { describe, expect, it } from 'vitest'
import { suggestSteps, completeName, linkStep, type PlanName } from '../suggest'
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

describe('typing a step', () => {
  const names: PlanName[] = [
    { text: 'Chopin Ballade No 3', source: 'piece', ref: 'p1' },
    { text: 'Scales', source: 'category' },
  ]
  it('completes the name being typed, after any words before it', () => {
    expect(completeName('c', names)).toMatchObject({ rest: 'hopin Ballade No 3', start: 0 })
    expect(completeName('Work on the ch', names)).toMatchObject({ rest: 'opin Ballade No 3', start: 12 })
    expect(completeName('Chopin Ba', names)?.rest).toBe('llade No 3')
    expect(completeName('Work on ', names)).toBeNull()
    expect(completeName('Chopin Ballade No 3', names)).toBeNull()
    expect(completeName('xyz', names)).toBeNull()
  })
  it('links a step to the piece it names, with words before or after', () => {
    expect(linkStep('s', 'Slow practice on Chopin Ballade No 3 coda', names)).toEqual({ id: 's', text: 'Slow practice on Chopin Ballade No 3 coda', source: 'piece', ref: 'p1' })
    expect(linkStep('s', 'scales in thirds', names)).toEqual({ id: 's', text: 'scales in thirds', source: 'category' })
    expect(linkStep('s', 'Memorise the concerto', names)).toEqual({ id: 's', text: 'Memorise the concerto', source: 'own' })
  })
})
