import { useMemo, useState, type PointerEvent as PE } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronLeft, Maximize2, Megaphone, MessageCircle, X } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useTeacherStore } from '@/stores/teacherStore'
import { useMembers, type Member } from '@/hooks/useStudioData'
import { useDock, useThreadData, useUnreadThreads } from '@/hooks/useTeacherMessages'
import MessageThread from '@/components/messages/MessageThread'
import { Avatar } from '@/components/teacher/studio/ui'
import { colorFor } from '@/components/teacher/studio/tokens'
import AnnouncementSheet from '@/components/teacher/AnnouncementSheet'

/**
 * Messages, docked bottom-right on a desktop: a list of every student,
 * then one conversation, without leaving the page you are on. A student
 * not on the app has no conversation here — their family is written to
 * by email instead.
 */
export default function MessageDock() {
  const { open, studentId, show, close, back } = useDock()
  const unread = useUnreadThreads()
  const [announcing, setAnnouncing] = useState(false)
  const [size, setSize] = useState(readSize)
  // The Messages page is the same thing, full size: no dock over it.
  const onPage = useLocation().pathname.startsWith('/teacher/messages')
  if (onPage) return null

  return (
    <div className="hidden lg:block">
      {!open ? (
        <button
          type="button"
          onClick={() => show(null)}
          className="glass fixed bottom-6 right-6 z-40 flex items-center gap-3 rounded-full py-2 pl-2 pr-5 transition-transform active:scale-95"
          style={{ color: 'var(--clay-ink)' }}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full text-white" style={{ background: 'var(--clay-accent)' }}>
            <MessageCircle size={16} aria-hidden="true" />
          </span>
          <span className="text-[15px] font-bold">Messages</span>
          {unread.size > 0 && (
            <span className="rounded-full px-2 py-0.5 text-[12px] font-bold text-white" style={{ background: 'var(--clay-accent-ink)' }}>{unread.size}</span>
          )}
        </button>
      ) : (
        <section
          aria-label="Messages"
          className="fixed bottom-6 right-6 z-40 flex max-h-[calc(100dvh-48px)] max-w-[calc(100vw-120px)] flex-col overflow-hidden"
          style={{ width: size.w, height: size.h, background: 'var(--clay-surface)', border: '1px solid var(--clay-line)', borderRadius: 18, boxShadow: '0 24px 60px -16px rgba(30,40,70,.45)' }}
        >
          <ResizeGrip size={size} onSize={setSize} />
          {studentId
            ? <DockThread studentId={studentId} onBack={back} onClose={close} />
            : <DockList onOpen={(id) => show(id)} onClose={close} onAnnounce={() => setAnnouncing(true)} />}
        </section>
      )}
      <AnnouncementSheet open={announcing} onClose={() => setAnnouncing(false)} />
    </div>
  )
}

// The chat's size, remembered on this device. It sits in the bottom-right
// corner, so the grip is its top-left corner.
const SIZE_KEY = 'femata_dock_size'
const MIN = { w: 320, h: 380 }
function readSize() {
  try {
    const v = JSON.parse(localStorage.getItem(SIZE_KEY) ?? '')
    if (v.w >= MIN.w && v.h >= MIN.h) return { w: v.w as number, h: v.h as number }
  } catch { /* default size */ }
  return { w: 380, h: 560 }
}

function ResizeGrip({ size, onSize }: { size: { w: number; h: number }; onSize: (s: { w: number; h: number }) => void }) {
  function start(e: PE<HTMLDivElement>) {
    e.preventDefault()
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    // Screen pixels per CSS pixel: the display size setting zooms the app.
    const k = box.width / size.w || 1
    const x0 = e.clientX, y0 = e.clientY, w0 = box.width / k, h0 = box.height / k
    let last = size
    const move = (ev: PointerEvent) => {
      last = {
        w: Math.round(Math.min(Math.max(w0 + (x0 - ev.clientX) / k, MIN.w), window.innerWidth / k - 120)),
        h: Math.round(Math.min(Math.max(h0 + (y0 - ev.clientY) / k, MIN.h), window.innerHeight / k - 48)),
      }
      onSize(last)
    }
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      try { localStorage.setItem(SIZE_KEY, JSON.stringify(last)) } catch { /* not remembered */ }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
  }
  return (
    <div
      onPointerDown={start}
      onDoubleClick={() => { onSize({ w: 380, h: 560 }); try { localStorage.removeItem(SIZE_KEY) } catch { /* fine */ } }}
      title="Drag to resize · double-click to reset"
      aria-hidden="true"
      className="absolute left-0 top-0 z-10 h-4 w-4 cursor-nwse-resize touch-none"
    >
      <span className="absolute left-[5px] top-[5px] h-[7px] w-[7px] rounded-tl-[3px]" style={{ borderLeft: '2px solid var(--clay-dim)', borderTop: '2px solid var(--clay-dim)', opacity: 0.5 }} />
    </div>
  )
}

export function ConversationList({ onOpen, selected }: { onOpen: (studentId: string) => void; selected?: string | null }) {
  const members = useMembers()
  const messages = useTeacherStore((s) => s.messages)
  const unread = useUnreadThreads()
  const rows = useMemo(() => {
    const last = new Map<string, (typeof messages)[number]>()
    for (const m of messages) last.set(m.studentId, m)
    return members
      .filter((m) => m.onApp)
      .map((m) => ({ m, last: last.get(m.uid as string), unread: unread.has(m.uid as string) }))
      .sort((a, b) => Number(b.unread) - Number(a.unread) || (b.last?.createdAt ?? '').localeCompare(a.last?.createdAt ?? '') || a.m.name.localeCompare(b.m.name))
  }, [members, messages, unread])
  const offline = members.filter((m) => !m.onApp)

  return (
    <div className="flex-1 overflow-y-auto">
      {rows.map(({ m, last, unread: isNew }) => (
        <button
          key={m.id}
          type="button"
          onClick={() => onOpen(m.uid as string)}
          className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--clay-bg)]"
          style={selected === m.uid ? { background: 'var(--clay-accent-soft)' } : undefined}
          aria-current={selected === m.uid || undefined}
        >
          <Avatar name={m.name} color={colorFor(m.id)} size={44} src={m.profile?.avatar} />
          <span className="min-w-0 flex-1">
            <span className="block text-[14.5px]" style={{ color: 'var(--clay-ink)', fontWeight: isNew ? 800 : 600 }}>{m.name}</span>
            <span className="block truncate text-[13px]" style={{ color: 'var(--clay-dim)' }}>
              {last ? `${last.from === 'teacher' ? 'You: ' : ''}${last.text || (last.attachment ? 'Shared an item' : '')}` : 'Say hello'}
            </span>
          </span>
          {isNew && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: 'var(--clay-accent)' }} aria-label="Unread" />}
        </button>
      ))}
      {rows.length === 0 && (
        <p className="px-4 py-6 text-[13.5px]" style={{ color: 'var(--clay-dim)' }}>
          Conversations appear here once a student joins your studio on the app.
        </p>
      )}
      {offline.length > 0 && (
        <p className="px-4 pb-4 pt-2 text-[12.5px]" style={{ color: 'var(--clay-dim)' }}>
          Not on the app: {offline.map((m) => m.name).join(', ')} — write to their family from their record.
        </p>
      )}
    </div>
  )
}

function DockList({ onOpen, onClose, onAnnounce }: { onOpen: (id: string) => void; onClose: () => void; onAnnounce: () => void }) {
  const navigate = useNavigate()
  return (
    <>
      <div className="flex items-center gap-2 py-3 pl-4 pr-3" style={{ borderBottom: '1px solid var(--clay-line)' }}>
        <h2 className="flex-1 text-[18px] font-bold" style={{ color: 'var(--clay-ink)' }}>Messages</h2>
        <button type="button" onClick={onAnnounce} aria-label="Announcement to every student" title="Announcement to everyone" className="flex h-9 w-9 items-center justify-center rounded-[10px]" style={{ background: 'var(--clay-bg)', color: 'var(--clay-ink)' }}>
          <Megaphone size={17} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => { onClose(); navigate('/teacher/messages') }} aria-label="Open messages full page" title="Open as a page" className="flex h-9 w-9 items-center justify-center rounded-[10px]" style={{ background: 'var(--clay-bg)', color: 'var(--clay-ink)' }}>
          <Maximize2 size={16} aria-hidden="true" />
        </button>
        <button type="button" onClick={onClose} aria-label="Close messages" className="flex h-9 w-9 items-center justify-center rounded-[10px]" style={{ background: 'var(--clay-bg)', color: 'var(--clay-ink)' }}>
          <X size={17} aria-hidden="true" />
        </button>
      </div>
      <ConversationList onOpen={onOpen} />
    </>
  )
}

function DockThread({ studentId, onBack, onClose }: { studentId: string; onBack: () => void; onClose: () => void }) {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const members = useMembers()
  const member: Member | undefined = members.find((m) => m.uid === studentId)
  const { thread, mine, recordings } = useThreadData(studentId)
  const name = member?.name ?? 'Student'

  return (
    <>
      <div className="flex items-center gap-2.5 py-2.5 pl-2 pr-3" style={{ borderBottom: '1px solid var(--clay-line)' }}>
        <button type="button" onClick={onBack} aria-label="All messages" className="flex h-9 w-9 items-center justify-center rounded-[10px]" style={{ color: 'var(--clay-ink)' }}>
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <Avatar name={name} color={colorFor(member?.id ?? studentId)} size={34} src={member?.profile?.avatar} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold" style={{ color: 'var(--clay-ink)' }}>{name}</span>
          <span className="block text-[12px]" style={{ color: 'var(--clay-dim)' }}>{member?.instrument ?? ''} · on the app</span>
        </span>
        {member && (
          <button type="button" onClick={() => navigate(`/teacher/students/${member.id}`)} className="rounded-[10px] px-2.5 py-1.5 text-[12px] font-semibold" style={{ background: 'var(--clay-bg)', color: 'var(--clay-ink)' }}>
            Record
          </button>
        )}
        <button type="button" onClick={onClose} aria-label="Close messages" className="flex h-9 w-9 items-center justify-center rounded-[10px]" style={{ background: 'var(--clay-bg)', color: 'var(--clay-ink)' }}>
          <X size={17} aria-hidden="true" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col pb-3">
        {profile && (
          <MessageThread
            me="teacher"
            teacherId={profile.uid}
            studentId={studentId}
            otherName={name.split(' ')[0]}
            messages={thread}
            recordings={recordings}
            assignments={mine}
            onOpenAssignment={() => navigate(`/teacher/review`)}
            canSend={member?.profile?.teacherId === profile.uid}
            full
          />
        )}
      </div>
    </>
  )
}
