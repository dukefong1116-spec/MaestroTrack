import { useEffect, useMemo } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useStreak } from '@/hooks/useStreak'
import { usePracticeStore } from '@/stores/practiceStore'
import { usePlanStore } from '@/stores/planStore'
import { useTeacherStore } from '@/stores/teacherStore'
import { useCalendar, useMembers } from '@/hooks/useStudioData'
import { addDays, dayKey } from '@/lib/studio/dates'
import { needsReview } from '@/lib/utils/assignments'
import { isNativeApp } from '@/lib/native'
import type { LessonSlot } from '@/types'
import { updateWidgets } from '@/lib/nativeWidgets'
import { firstName, lockTitle, minutesOn, pieceToPractice, tasksFor } from '@/lib/widgetData'
import { nextOccurrence } from '@/lib/utils/notifications'
import { teacherCallName } from '@/lib/utils/names'

/** Monday of the week `day` is in, and which weekday it is (0 = Monday). */
function weekOf(day: string): { monday: string; index: number } {
  const d = new Date(`${day}T12:00:00`)
  const index = (d.getDay() + 6) % 7
  return { monday: addDays(day, -index), index }
}

/** More than any widget lists, so they stay right as lessons go by. */
const AGENDA = 6
/** A teacher's whole week and the two after it. */
const STUDIO_AGENDA = 200

/** A student's coming lessons (weekly slots and one-offs), for the widgets. */
function lessonsAhead(lessons: LessonSlot[], teacherName: string | undefined) {
  const now = new Date()
  const horizon = now.getTime() + 14 * 86_400_000
  const title = teacherCallName(teacherName) ?? 'Lesson'
  const agenda = lessons
    .flatMap((l) => {
      // A weekly slot comes round twice in two weeks.
      const first = nextOccurrence(l, now)
      const second = l.date ? null : nextOccurrence(l, new Date(first.getTime() + 60_000))
      return [first, second].filter((d): d is Date => !!d && d.getTime() <= horizon).map((d) => ({ title, start: d.getTime(), minutes: l.durationMinutes }))
    })
    .sort((a, b) => a.start - b.start)
    .slice(0, AGENDA)
  return agenda.length ? { agenda, nextLessonTitle: title, nextLessonStart: agenda[0].start } : { agenda }
}

/** Keeps the student's widgets current: streak, today, the week, the goal. */
export function useStudentWidgets(enabled: boolean) {
  const { profile } = useAuth()
  const live = useStreak()
  const sessions = usePracticeStore((s) => s.sessions)
  const lessons = usePracticeStore((s) => s.lessons)
  const pieces = usePracticeStore((s) => s.pieces)
  const assignments = usePracticeStore((s) => s.assignments)
  const plan = usePlanStore((s) => s.next)
  const on = enabled && isNativeApp && !!profile

  const practiced = useMemo(() => new Set(sessions.map((s) => s.date)), [sessions])
  useEffect(() => {
    if (!on || !profile) return
    const { monday, index } = weekOf(live.today)
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
    const week = days.map((d, i) => (i === index ? live.todayLit : practiced.has(d)))
    const nextPiece = pieceToPractice(plan, pieces, sessions)
    updateWidgets({
      role: 'student',
      day: live.today,
      name: (profile.displayName ?? '').trim().split(/\s+/)[0] ?? '',
      streak: live.current,
      todayLit: live.todayLit,
      todayMinutes: Math.round(live.todayMinutes),
      goalMinutes: Math.round((profile.weeklyGoalMinutes ?? 300) / 7),
      week,
      todayIndex: index,
      streakGoal: profile.streakGoal ?? 0,
      streakMin: live.todayRule.min,
      frozen: live.flameFrozen,
      toReview: 0,
      ...lessonsAhead(lessons, profile.teacherName),
      weekMinutes: minutesOn(days, sessions),
      ...tasksFor(assignments),
      ...(nextPiece ? { nextPiece } : {}),
    })
  }, [on, profile, live, practiced, lessons, sessions, pieces, assignments, plan])
}

/** Keeps the teacher's widgets current: the next lesson and what's waiting. */
export function useTeacherWidgets(enabled: boolean) {
  const { profile } = useAuth()
  const toReview = useTeacherStore((s) => s.assignments.filter(needsReview).length)
  const students = useTeacherStore((s) => s.students)
  const studentSessions = useTeacherStore((s) => s.studentSessions)
  const looked = useTeacherStore((s) => s.live.studentSessions)
  /** When that arrived: the widget says what time its count is from. */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lookedAt = useMemo(() => Date.now(), [studentSessions, looked])
  const members = useMembers()
  const today = dayKey(new Date())
  const items = useCalendar(weekOf(today).monday, addDays(today, 14))
  const on = enabled && isNativeApp && !!profile

  useEffect(() => {
    if (!on || !profile) return
    const now = Date.now()
    const all = items
      .filter((i) => !i.cancelled)
      .map((i) => ({ i, at: new Date(`${i.date}T${i.startTime}:00`).getTime() }))
      .sort((a, b) => a.at - b.at)
    const next = all.find((x) => x.at > now)
    const byId = new Map(members.map((m) => [m.id, m]))
    const everyone = members.map((m) => m.name)
    updateWidgets({
      role: 'teacher',
      day: today,
      name: (profile.displayName ?? '').trim().split(/\s+/)[0] ?? '',
      streak: 0, todayLit: false, todayMinutes: 0, goalMinutes: 0, week: [], todayIndex: 0, streakGoal: 0,
      ...(next ? { nextLessonTitle: next.i.title, nextLessonStart: next.at } : {}),
      toReview,
      agenda: all.slice(0, STUDIO_AGENDA).map(({ i, at }) => {
        const who = i.rosterIds.map((id) => byId.get(id))
        const lesson = i.rosterIds.length > 0 || i.studentUids.length > 0
        const detail = who.length === 1 ? who[0]?.instrument : undefined
        return {
          title: i.title, start: at, minutes: i.durationMinutes,
          lockTitle: lockTitle(i.title, lesson ? who.map((m) => m?.name ?? '') : null, everyone),
          ...(detail ? { detail: detail.charAt(0).toUpperCase() + detail.slice(1) } : {}),
          ...(lesson ? {} : { event: true }),
        }
      }),
      // Only once it has really arrived: the saved copy may be yesterday's.
      ...(looked ? {
        students: students.length,
        practiced: students.filter((s) => studentSessions[s.uid]?.some((x) => x.date === today && x.durationMinutes > 0)).map((s) => firstName(s.displayName) || 'A student'),
        practicedAt: lookedAt,
      } : {}),
    })
  }, [on, profile, items, toReview, today, members, students, studentSessions, looked, lookedAt])
}
