import type { Assignment, Piece, PlanItem, PracticeCategory, PracticeSession } from '@/types'
import { piecesOf } from '@/lib/utils/sessionPieces'
import { minutesByCategory } from '@/lib/utils/categories'

export type Suggestion = PlanItem & { fromTeacher?: boolean }

export const PLAN_CATEGORIES: PracticeCategory[] = ['Scales', 'Technique', 'Sight Reading', 'Repertoire', 'Memorization', 'Ear Training', 'Improvisation']

/** A fresh id for a plan step. */
export function stepId(): string {
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

/**
 * What the plan could hold next, offered as chips: the teacher's open work
 * first, then the pieces gone longest without practice, then the categories
 * least practised this week. Anything already in the plan is left out.
 */
export function suggestSteps(input: {
  pieces: Piece[]
  sessions: PracticeSession[]
  assignments: Assignment[]
  taken: string[]
  today: string
  max?: number
}): Suggestion[] {
  const taken = new Set(input.taken.map((t) => t.trim().toLowerCase()))
  const out: Suggestion[] = []
  const add = (s: Suggestion) => {
    if (taken.has(s.text.trim().toLowerCase())) return
    taken.add(s.text.trim().toLowerCase())
    out.push(s)
  }

  for (const a of input.assignments) add({ id: `a-${a.id}`, text: a.title, source: 'assignment', ref: a.id, fromTeacher: true })

  const last = new Map<string, string>()
  for (const s of input.sessions) for (const id of piecesOf(s)) if ((last.get(id) ?? '') < s.date) last.set(id, s.date)
  const pieces = input.pieces.filter((p) => p.status === 'active')
    .sort((a, b) => (last.get(a.id) ?? '').localeCompare(last.get(b.id) ?? ''))
  for (const p of pieces.slice(0, 3)) add({ id: `p-${p.id}`, text: p.title, source: 'piece', ref: p.id })

  const weekAgo = new Date(`${input.today}T12:00:00`)
  weekAgo.setDate(weekAgo.getDate() - 7)
  const since = weekAgo.toISOString().slice(0, 10)
  const mins = new Map<PracticeCategory, number>(PLAN_CATEGORIES.map((c) => [c, 0]))
  for (const s of input.sessions) {
    if (s.date.slice(0, 10) < since) continue
    for (const [c, m] of Object.entries(minutesByCategory(s))) mins.set(c as PracticeCategory, (mins.get(c as PracticeCategory) ?? 0) + (m ?? 0))
  }
  const quiet = [...mins.entries()].sort((a, b) => a[1] - b[1]).slice(0, 2)
  for (const [c] of quiet) add({ id: `c-${c}`, text: c, source: 'category' })

  return out.slice(0, input.max ?? 6)
}
