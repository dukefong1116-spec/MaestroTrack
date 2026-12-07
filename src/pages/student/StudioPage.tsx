import { useEffect, useMemo } from 'react'
import MessageThread from '@/components/messages/MessageThread'
import { useAuthStore } from '@/stores/authStore'
import { updateUserProfile } from '@/lib/firebase/teacher'
import { useWide } from '@/hooks/useWide'
import Femata from '@/components/femata/Femata'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import { ChevronRight, Send } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useAssignments } from '@/hooks/useAssignments'
import { useStudio } from '@/hooks/useStudio'
import { usePracticeStore } from '@/stores/practiceStore'
import AssignmentRow from '@/components/assignments/AssignmentRow'
import { nextOccurrence } from '@/lib/utils/notifications'
import { organise } from '@/lib/utils/assignmentGroups'
import FromYourTeacher from '@/components/studio/FromYourTeacher'
import { AnnouncementCard, NextLessonCard, LastLessonNotes } from '@/components/studio/StudioCards'

/**
 * A student's studio, at a glance: one panel, top to bottom — who it is,
 * the conversation with the teacher, and what is most pressing.
 *
 * The conversation shows its last few messages as a little chat, and
 * tapping it (or the box under it) opens the whole thing full-screen.
 * Assignments show the three most pressing; the full, organised list is
 * one tap away. Leaving the studio lives in Settings → Your studio, not
 * here: nobody needs to see it every day.
 *
 * The panel reaches the tab bar however little is in it, so the page never
 * ends in a band of empty background.
 */

const PREVIEW_MESSAGES = 3
const PREVIEW_ASSIGNMENTS = 3

export default function StudioPage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const { unreadMessages } = useStudio()
  const messages = usePracticeStore((s) => s.messages)
  const lessons = usePracticeStore((s) => s.lessons)
  const { all } = useAssignments()

  const teacherId = profile?.role === 'student' ? profile.teacherId : undefined
  const teacher = profile?.teacherName || 'your teacher'

  const thread = useMemo(
    () => (teacherId ? messages.filter((m) => m.teacherId === teacherId) : []),
    [messages, teacherId]
  )
  const mine = useMemo(() => all.filter((x) => x.assignment.teacherId === teacherId), [all, teacherId])
  // The same order as the full list: overdue, today (a daily target is
  // today's work), then soonest due. Work handed in or finished never
  // makes the top three.
  const org = useMemo(() => organise(mine, new Date()), [mine])
  const top = org.mostPressing.slice(0, PREVIEW_ASSIGNMENTS)

  const next = useMemo(() => {
    const now = new Date()
    return lessons
      .map((slot) => ({ slot, when: nextOccurrence(slot, now) }))
      .sort((a, b) => a.when.getTime() - b.when.getTime())[0]
  }, [lessons])

  // iPad and Mac: the conversation sits beside everything else, so reading it here marks it read.
  const wide = useWide()
  const recordings = usePracticeStore((s) => s.recordings)
  const uid = profile?.uid
  const latestFromTeacher = thread.filter((m) => m.from === 'teacher').at(-1)?.createdAt ?? ''
  const readAt = profile?.messagesReadAt ?? ''
  useEffect(() => {
    if (!wide || !uid || !latestFromTeacher || latestFromTeacher <= readAt) return
    const at = new Date().toISOString()
    const live = useAuthStore.getState().profile
    if (live) useAuthStore.getState().setProfile({ ...live, messagesReadAt: at })
    void updateUserProfile(uid, { messagesReadAt: at }).catch(() => {})
  }, [wide, uid, latestFromTeacher, readAt])

  if (!profile) return null
  if (!teacherId) return <Navigate to="/student" replace />

  // iPad and Mac show every assignment to do, and the latest handed in or marked.
  const shown = wide ? org.mostPressing : top
  const earlier = wide ? [...org.tabs.handed, ...org.tabs.done].slice(0, 4) : []
  const realNext = next && next.when.getTime() - Date.now() < 365 * 864e5 ? next : undefined
  const recent = thread.slice(-PREVIEW_MESSAGES)
  const last = thread.at(-1)
  // The studio's own name; failing that, whose studio it is — never a
  // generic "Your studio" when we know the teacher.
  const studioName = profile.studioName || (profile.teacherName ? `${profile.teacherName}’s studio` : 'Your studio')
  const initial = studioName.trim().charAt(0).toUpperCase()

  return (
    <div className="flex min-h-[calc(100dvh-8.5rem)] flex-col lg:min-h-[calc(100dvh-4rem)]">
      <h1 className="mb-4 text-[26px] font-bold lg:hidden" style={{ color: 'var(--clay-ink)' }}>Studio</h1>
      {/* iPad and Mac: the studio and its next lesson as the page's title. */}
      <div className="mb-4 hidden items-center gap-3.5 lg:flex">
        {profile.teacherAvatar
          ? <img src={profile.teacherAvatar} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
          : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[18px] font-bold" style={{ background: 'var(--clay-purple-bg)', color: 'var(--clay-purple-fg)' }}>{initial}</span>}
        <div className="min-w-0">
          <h1 className="truncate text-[26px] font-bold leading-tight" style={{ color: 'var(--clay-ink)' }}>{studioName}</h1>
          <p className="truncate text-[13.5px]" style={{ color: 'var(--clay-dim)' }}>
            {realNext
              ? `Next lesson ${format(realNext.when, 'EEEE h:mm a')} · ${realNext.slot.durationMinutes} min with ${profile.teacherName || 'your teacher'}`
              : profile.teacherName || 'Your teacher'}
          </p>
        </div>
      </div>

      <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:items-stretch lg:gap-5">
      <div className="flex flex-1 flex-col overflow-hidden" style={{ background: 'var(--clay-surface)', borderRadius: 'var(--clay-r-md)', border: '1px solid var(--clay-line)' }}>
        {/* Who */}
        <div className="flex items-center gap-3 px-5 py-4 lg:hidden">
          {/* The teacher's photo, or the studio's initial when they have none. */}
          {profile.teacherAvatar ? (
            <img src={profile.teacherAvatar} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" style={{ background: 'var(--clay-purple-bg)' }} />
          ) : (
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[17px] font-bold"
              style={{ background: 'var(--clay-purple-bg)', color: 'var(--clay-purple-fg)' }}
            >
              {initial}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-[16px] font-bold" style={{ color: 'var(--clay-ink)' }}>{studioName}</p>
            <p className="truncate text-[12.5px]" style={{ color: 'var(--clay-dim)' }}>
              {profile.teacherName || 'Your teacher'}
            </p>
          </div>
        </div>

        {/* What's happening: the latest announcement, the next lesson,
            and what was said at the last one. */}
        <AnnouncementCard />
        <NextLessonCard next={next} />
        <LastLessonNotes />

        {/* The conversation, as a little chat */}
        <Link to="/student/studio/messages" className="block px-5 py-4 lg:hidden" style={{ borderTop: '1px solid var(--clay-line)' }}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold" style={{ color: 'var(--clay-ink)' }}>Messages</h2>
            {/* The arrow says the whole conversation is a tap away. */}
            <span className="flex items-center gap-2 text-[11.5px]" style={{ color: 'var(--clay-faint)' }}>
              {last && formatDistanceToNowStrict(parseISO(last.createdAt), { addSuffix: true })}
              {unreadMessages > 0 && <span className="h-2 w-2 rounded-full" style={{ background: 'var(--clay-accent)' }} />}
              <ChevronRight size={18} aria-hidden="true" style={{ color: 'var(--clay-dim)' }} />
            </span>
          </div>
          {recent.length === 0 ? (
            <p className="py-2 text-[13.5px]" style={{ color: 'var(--clay-dim)' }}>Say hi to {teacher} 👋</p>
          ) : (
            <div className="space-y-1.5">
              {recent.map((m) => {
                const fromMe = m.from === 'student'
                const words = m.text || (m.attachment?.kind === 'recording' ? '🎙️ Shared a recording' : '📋 Shared an assignment')
                return (
                  <div key={m.id} className={`flex ${fromMe ? 'justify-end' : 'justify-start'}`}>
                    <p
                      className="max-w-[80%] truncate px-3 py-1.5 text-[13px]"
                      style={{
                        background: fromMe ? 'var(--clay-accent-soft)' : 'var(--clay-bg-deep)',
                        color: 'var(--clay-ink)',
                        borderRadius: 14,
                        borderBottomRightRadius: fromMe ? 4 : 14,
                        borderBottomLeftRadius: fromMe ? 14 : 4,
                      }}
                    >
                      {m.attachment && m.text ? (m.attachment.kind === 'recording' ? '🎙️ ' : '📋 ') : ''}{words}
                    </p>
                  </div>
                )
              })}
            </div>
          )}
          <span
            className="mt-3 flex h-10 items-center justify-between px-4 text-[13px]"
            style={{ background: 'var(--clay-bg)', color: 'var(--clay-faint)', borderRadius: 20 }}
          >
            Message {teacher}…
            <Send size={15} style={{ color: 'var(--clay-accent)' }} />
          </span>
        </Link>

        {/* A correction to answer, notes from lessons, practice the
            teacher added. Renders nothing when there is none. */}
        <FromYourTeacher />

        {/* What is most pressing; the rest one tap away. Grows to fill. */}
        <div className="flex flex-1 flex-col px-5 pb-2 pt-4" style={{ borderTop: '1px solid var(--clay-line)' }}>
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold" style={{ color: 'var(--clay-ink)' }}>Assignments</h2>
            {mine.length > 0 && (
              <Link to="/student/studio/assignments" className="text-[12.5px] font-semibold" style={{ color: 'var(--clay-accent-ink)' }}>
                See all ({mine.length}) ›
              </Link>
            )}
          </div>
          {shown.length === 0 ? (
            // Nothing to do: said big, in the middle of the space, rather
            // than a line of small print at the top of an empty box.
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
              <Femata mood={mine.length ? 'proud' : 'thinking'} size={110} className="mb-3" />
              <p className="text-[17px] font-bold" style={{ color: 'var(--clay-ink)' }}>
                {mine.length ? 'All caught up' : 'No assignments yet'}
              </p>
              <p className="mt-1 max-w-[260px] text-[13.5px] leading-snug" style={{ color: 'var(--clay-dim)' }}>
                {mine.length ? `Nothing to hand in right now. New work from ${teacher} will show up here.` : `${teacher} will add assignments here.`}
              </p>
            </div>
          ) : (
            <div className="mt-1">
              {shown.map((x, i) => (
                <div key={x.assignment.id} style={i ? { borderTop: '1px solid var(--clay-line)' } : undefined}>
                  <AssignmentRow
                    item={x}
                    onOpen={() => navigate(`/student/studio/assignments?open=${encodeURIComponent(x.assignment.id)}`)}
                  />
                </div>
              ))}
            </div>
          )}
          {earlier.length > 0 && (
            <>
              <h3 className="mt-4 text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--clay-dim)' }}>Earlier</h3>
              <div className="mt-1">
                {earlier.map((x, i) => (
                  <div key={x.assignment.id} style={i ? { borderTop: '1px solid var(--clay-line)' } : undefined}>
                    <AssignmentRow item={x} onOpen={() => navigate(`/student/studio/assignments?open=${encodeURIComponent(x.assignment.id)}`)} />
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {wide && (
        <section aria-label="Messages" className="flex max-h-[calc(100dvh-8rem)] min-h-[520px] flex-col overflow-hidden" style={{ background: 'var(--clay-surface)', borderRadius: 'var(--clay-r-md)', border: '1px solid var(--clay-line)' }}>
          <div className="flex items-center gap-3 px-5 py-3.5" style={{ borderBottom: '1px solid var(--clay-line)' }}>
            {profile.teacherAvatar
              ? <img src={profile.teacherAvatar} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
              : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[15px] font-bold" style={{ background: 'var(--clay-purple-bg)', color: 'var(--clay-purple-fg)' }}>{initial}</span>}
            <p className="min-w-0 flex-1 truncate text-[15px] font-bold" style={{ color: 'var(--clay-ink)' }}>{profile.teacherName || 'Your teacher'}</p>
          </div>
          <div className="flex min-h-0 flex-1 flex-col">
            <MessageThread full me="student" teacherId={teacherId} studentId={profile.uid} otherName={teacher} messages={thread} recordings={recordings}
              assignments={mine.map((x) => x.assignment)}
              onOpenAssignment={(a) => navigate(`/student/studio/assignments?open=${encodeURIComponent(a.id)}`)} />
          </div>
        </section>
      )}
      </div>
    </div>
  )
}
