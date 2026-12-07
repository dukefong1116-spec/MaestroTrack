import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft, Megaphone } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useMembers } from '@/hooks/useStudioData'
import MessageThread from '@/components/messages/MessageThread'
import AnnouncementSheet from '@/components/teacher/AnnouncementSheet'
import { ConversationList } from '@/components/teacher/layout/MessageDock'
import { useThreadData } from '@/hooks/useTeacherMessages'
import { StudioPage, Avatar } from '@/components/teacher/studio/ui'
import { colorFor } from '@/components/teacher/studio/tokens'
import { useWide } from '@/hooks/useWide'

/**
 * Messages on a phone: the list of conversations, then one, full screen.
 * (A desktop has the dock instead, but this page works there too.)
 */
export default function MessagesPage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const members = useMembers()
  const [params, setParams] = useSearchParams()
  const withId = params.get('with')
  const [announcing, setAnnouncing] = useState(false)
  const member = members.find((m) => m.uid === withId)
  const { thread, mine, recordings } = useThreadData(withId)
  const wide = useWide()

  // iPad and Mac: the conversations on the left, the open one beside them.
  if (wide && profile) {
    const name = member?.name ?? 'Student'
    return (
      <StudioPage>
        <div className="grid h-[calc(100dvh-64px)] min-h-[480px] grid-cols-[320px_minmax(0,1fr)]">
          <div className="flex min-h-0 flex-col" style={{ borderRight: '1px solid var(--clay-line)' }}>
            <div className="flex items-center gap-2 py-3 pl-4 pr-3" style={{ borderBottom: '1px solid var(--clay-line)' }}>
              <h1 className="flex-1 text-[19px] font-bold" style={{ color: 'var(--clay-ink)' }}>Messages</h1>
              <button type="button" onClick={() => setAnnouncing(true)} aria-label="Announcement to every student" title="Announcement to everyone" className="flex h-9 w-9 items-center justify-center rounded-[10px]" style={{ background: 'var(--clay-bg)', color: 'var(--clay-ink)' }}><Megaphone size={17} /></button>
            </div>
            <ConversationList selected={withId} onOpen={(id) => setParams({ with: id }, { replace: true })} />
          </div>
          {withId ? (
            <div className="flex min-h-0 flex-col">
              <div className="flex shrink-0 items-center gap-3 px-5 py-3" style={{ borderBottom: '1px solid var(--clay-line)' }}>
                <Avatar name={name} color={colorFor(member?.id ?? withId)} size={38} src={member?.profile?.avatar} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-bold" style={{ color: 'var(--clay-ink)' }}>{name}</span>
                  <span className="block text-[12px]" style={{ color: 'var(--clay-dim)' }}>{member?.instrument ? `${member.instrument} · ` : ''}On the app</span>
                </span>
                {member && <button type="button" onClick={() => navigate(`/teacher/students/${encodeURIComponent(member.id)}`)} className="rounded-[10px] px-3 py-1.5 text-[12.5px] font-semibold" style={{ background: 'var(--clay-bg)', color: 'var(--clay-ink)' }}>Open profile</button>}
              </div>
              <div className="flex min-h-0 flex-1 flex-col">
                <MessageThread key={withId} full me="teacher" teacherId={profile.uid} studentId={withId} otherName={name.split(' ')[0]} messages={thread} recordings={recordings} assignments={mine}
                  onOpenAssignment={(a) => navigate(`/teacher/review?open=${encodeURIComponent(a.id)}`)} canSend={member?.profile?.teacherId === profile.uid} />
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center p-8 text-center text-[14px]" style={{ color: 'var(--clay-dim)' }}>
              Pick a conversation to read it here.
            </div>
          )}
        </div>
        <AnnouncementSheet open={announcing} onClose={() => setAnnouncing(false)} />
      </StudioPage>
    )
  }

  if (withId && profile) {
    const name = member?.name ?? 'Student'
    return (
      // A conversation is the whole screen on a phone: over the tab bar, the
      // header below the clock, only the messages scrolling and the box to
      // type in on the bottom edge. On a computer it sits in the page.
      <div
        className="fixed inset-0 z-50 flex flex-col lg:static lg:z-auto lg:h-[calc(100dvh-40px)]"
        style={{ background: 'var(--clay-surface)', paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="flex shrink-0 items-center gap-2 px-2 py-2.5" style={{ borderBottom: '1px solid var(--clay-line)' }}>
          <button type="button" onClick={() => setParams({})} aria-label="All messages" className="flex h-10 w-10 items-center justify-center" style={{ color: 'var(--clay-accent-ink)' }}><ChevronLeft size={24} /></button>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[16px] font-bold" style={{ color: 'var(--clay-ink)' }}>{name}</span>
            <span className="block text-[12px]" style={{ color: 'var(--clay-dim)' }}>On the app</span>
          </span>
          {member && <button type="button" onClick={() => navigate(`/teacher/students/${encodeURIComponent(member.id)}`)} className="rounded-[10px] px-3 py-1.5 text-[12.5px] font-semibold" style={{ background: 'var(--clay-bg)', color: 'var(--clay-ink)' }}>Record</button>}
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          <MessageThread full me="teacher" teacherId={profile.uid} studentId={withId} otherName={name.split(' ')[0]} messages={thread} recordings={recordings} assignments={mine}
            onOpenAssignment={(a) => navigate(`/teacher/review?open=${encodeURIComponent(a.id)}`)} canSend={member?.profile?.teacherId === profile.uid} />
        </div>
      </div>
    )
  }

  return (
    <StudioPage
      back={{ to: '/teacher/more', label: 'More', phoneOnly: true }}
      title="Messages"
      actions={<button type="button" onClick={() => setAnnouncing(true)} aria-label="Announcement to every student" className="flex h-10 w-10 items-center justify-center rounded-full" style={{ background: 'var(--clay-bg)', color: 'var(--clay-ink)' }}><Megaphone size={18} /></button>}
    >
      <ConversationList onOpen={(id) => setParams({ with: id })} />
      <AnnouncementSheet open={announcing} onClose={() => setAnnouncing(false)} />
    </StudioPage>
  )
}
