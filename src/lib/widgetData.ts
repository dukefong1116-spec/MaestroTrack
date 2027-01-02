import { awaitingStudent } from '@/lib/utils/assignments'
import { onPiece } from '@/lib/utils/sessionPieces'
import type { Assignment, NextPlan, Piece, PracticeSession } from '@/types'

/** What the iPhone widgets show that no page already works out. */

/** Assignments waiting for the student, and when the first is due (ms since 1970). */
export function tasksFor(assignments: Assignment[]): { tasksLeft: number; taskDue?: number } {
  const open = assignments.filter(awaitingStudent)
  const first = open.map((a) => a.dueDate?.substring(0, 10)).filter((d): d is string => !!d).sort()[0]
  return { tasksLeft: open.length, ...(first ? { taskDue: new Date(`${first}T12:00:00`).getTime() } : {}) }
}

/**
 * The piece to practice next: the first one in the plan for the next
 * session, or the piece in progress that has waited longest.
 */
export function pieceToPractice(plan: NextPlan | null, pieces: Piece[], sessions: PracticeSession[]): { id: string; title: string; composer?: string } | undefined {
  const active = pieces.filter((p) => p.status === 'active')
  const planned = plan?.items.find((i) => i.source === 'piece' && active.some((p) => p.id === i.ref))?.ref
  const last = (id: string) => sessions.reduce((d, s) => (s.date > d && onPiece(s, id) ? s.date : d), '')
  const pick = active.find((p) => p.id === planned)
    ?? active.map((p) => ({ p, at: last(p.id) })).sort((a, b) => a.at.localeCompare(b.at) || a.p.startedAt.localeCompare(b.p.startedAt))[0]?.p
  return pick && { id: pick.id, title: pick.title, ...(pick.composer ? { composer: pick.composer } : {}) }
}

/** Minutes practiced on each of these days. */
export function minutesOn(days: string[], sessions: PracticeSession[]): number[] {
  return days.map((d) => Math.round(sessions.reduce((n, s) => (s.date === d ? n + s.durationMinutes : n), 0)))
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? ''

/**
 * A lesson as the Lock Screen may show it, where anyone can read it: its
 * students by first name only, whatever the teacher called it. An event
 * with no students keeps its title, with any student's full name shortened.
 */
export function lockTitle(title: string, inLesson: string[] | null, everyone: string[]): string {
  if (inLesson) {
    const names = inLesson.map(firstName).filter(Boolean)
    return names.length > 2 ? `${names[0]} and ${names.length - 1} more` : names.join(' and ') || 'Lesson'
  }
  return everyone.reduce((t, n) => (n.trim().includes(' ') ? t.replaceAll(n.trim(), firstName(n)) : t), title)
}
