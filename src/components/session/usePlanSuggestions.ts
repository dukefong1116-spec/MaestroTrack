import { useMemo } from 'react'
import { format } from 'date-fns'
import { usePracticeStore } from '@/stores/practiceStore'
import { useAssignments } from '@/hooks/useAssignments'
import { awaitingStudent } from '@/lib/utils/assignments'
import { suggestSteps, PLAN_CATEGORIES, type PlanName } from '@/lib/plan/suggest'
import type { PlanItem } from '@/types'

/** Suggestions for a plan, from the pieces, the categories and the teacher's open work. */
export function usePlanSuggestions(items: PlanItem[]) {
  const pieces = usePracticeStore((s) => s.pieces)
  const sessions = usePracticeStore((s) => s.sessions)
  const { open } = useAssignments()
  const taken = items.map((i) => i.text).join('\n')
  return useMemo(() => suggestSteps({
    pieces, sessions,
    assignments: open.map((x) => x.assignment).filter(awaitingStudent),
    taken: taken ? taken.split('\n') : [],
    today: format(new Date(), 'yyyy-MM-dd'),
  }), [pieces, sessions, open, taken])
}

/** Every name a step can be completed to: pieces first, then the teacher's work, then categories. */
export function usePlanNames(): PlanName[] {
  const pieces = usePracticeStore((s) => s.pieces)
  const { open } = useAssignments()
  return useMemo(() => [
    ...[...pieces.filter((p) => p.status === 'active'), ...pieces.filter((p) => p.status === 'mastered')]
      .map((p): PlanName => ({ text: p.title, source: 'piece', ref: p.id })),
    ...open.map((x) => x.assignment).filter(awaitingStudent)
      .map((a): PlanName => ({ text: a.title, source: 'assignment', ref: a.id })),
    ...PLAN_CATEGORIES.map((c): PlanName => ({ text: c, source: 'category' })),
  ].filter((n) => n.text.trim()), [pieces, open])
}
