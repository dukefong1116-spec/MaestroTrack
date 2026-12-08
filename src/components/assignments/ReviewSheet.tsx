import { useState } from 'react'
import { takeLabel, takeNamesByDay } from '@/lib/utils/takeNames'
import { format, parseISO } from 'date-fns'
import Modal from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import Textarea from '@/components/ui/Textarea'
import Sticker from '@/components/stickers/Sticker'
import TakePlayer from '@/components/recordings/TakePlayer'
import AttachmentList from './AttachmentList'
import { reviewAssignment } from '@/lib/firebase/assignments'
import { recordingAudio } from '@/lib/firebase/recordings'
import { uploadVoiceNote } from '@/lib/firebase/studio'
import { useVoiceNote } from '@/hooks/useVoiceNote'
import { latestSubmission } from '@/lib/utils/assignments'
import type { Assignment, Recording } from '@/types'

/**
 * A teacher's response to handed-in work.
 *
 * Two outcomes, both ending the wait: approve it, or hand it back with a
 * note. Returning without a note is allowed but discouraged by the copy —
 * "do it again" with no reason is the least useful thing a teacher can say.
 */
export default function ReviewSheet({
  assignment, studentName, recordings, open, onClose,
}: {
  assignment: Assignment | null
  studentName: string
  /** Recordings belonging to the submitting student. */
  recordings: Recording[]
  open: boolean
  onClose: () => void
}) {
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState<'approved' | 'returned' | null>(null)
  const [error, setError] = useState('')
  // Where the last take played up to, for "+ 0:31" in the feedback.
  const [at, setAt] = useState<number | null>(null)
  const voice = useVoiceNote()

  if (!open || !assignment) return null
  const stamp = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`

  const submission = latestSubmission(assignment)
  const attached = (submission?.recordingIds ?? [])
    .map((id) => recordings.find((r) => r.id === id))
    .filter((r): r is Recording => !!r)
  // Numbered across the takes this teacher can see. Usually the student
  // sees the same name, but not always: a take they kept to themselves
  // earlier that day counts on their side and not on this one. A name
  // they chose themselves is the same everywhere.
  const takeNames = takeNamesByDay(recordings)

  async function respond(verdict: 'approved' | 'returned') {
    if (!assignment) return
    setSaving(verdict)
    setError('')
    try {
      const spoken = voice.clip
        ? { storagePath: await uploadVoiceNote(assignment.teacherId, voice.clip.blob), seconds: voice.clip.seconds }
        : undefined
      await reviewAssignment(assignment.id, verdict, note.trim() || undefined, spoken)
      setNote('')
      voice.discard()
      setAt(null)
      onClose()
    } catch {
      setError('Could not save your response. Check your connection and try again.')
    } finally {
      setSaving(null)
    }
  }

  return (
    <Modal open onClose={onClose} title={assignment.title}>
      <div style={{ fontFamily: 'var(--clay-font)', color: 'var(--clay-ink)' }}>

        <p className="text-[12.5px]" style={{ color: 'var(--clay-dim)' }}>
          {studentName}
          {submission && ` · handed in ${format(parseISO(submission.at), 'MMM d')}`}
        </p>

        {assignment.description && (
          <p className="mt-3 text-[13px]" style={{ color: 'var(--clay-dim)' }}>{assignment.description}</p>
        )}
        <AttachmentList files={assignment.attachments} className="mt-3" />

        {submission?.minutesAtSubmission != null && (
          <p className="mt-3 flex items-center gap-1.5 text-[12.5px]" style={{ color: 'var(--clay-ink)' }}>
            <Sticker name="clock" size={14} tone="accent" />
            {submission.minutesAtSubmission} minutes logged
            {assignment.targetMinutes ? ` of ${assignment.targetMinutes}` : ''}
          </p>
        )}

        {submission?.note && (
          <>
            <p className="mb-1.5 mt-4 text-[10px] font-semibold uppercase tracking-[.12em]" style={{ color: 'var(--clay-dim)' }}>
              What they said
            </p>
            <div className="px-3.5 py-3" style={{ background: 'var(--clay-bg)', borderRadius: 'var(--clay-r-sm)' }}>
              <p style={{ fontFamily: 'var(--clay-hand)', fontSize: 18, lineHeight: '25px' }}>{submission.note}</p>
            </div>
          </>
        )}

        {attached.length > 0 && (
          <>
            <p className="mb-1.5 mt-4 text-[10px] font-semibold uppercase tracking-[.12em]" style={{ color: 'var(--clay-dim)' }}>
              Recordings ({attached.length})
            </p>
            <div className="space-y-2.5">
              {attached.map((r, i) => (
                <TakePlayer key={r.id} wave onTime={(t) => { if (t > 0) setAt(t) }} load={() => recordingAudio(r)} label={r.title?.trim() || takeNames.get(r.id) || takeLabel(r.date, i + 1)} storedDuration={r.duration} />
              ))}
            </div>
          </>
        )}

        <div className="mb-1.5 mt-5 flex items-center justify-between gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-[.12em]" style={{ color: 'var(--clay-dim)' }}>
            Your feedback
          </p>
          {at !== null && (
            <button type="button" onClick={() => setNote((n) => `${n}${n && !/\s$/.test(n) ? ' ' : ''}[${stamp(at)}] `)}
              className="rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ background: 'var(--clay-accent-soft)', color: 'var(--clay-accent-ink)' }}>
              + {stamp(at)} timestamp
            </button>
          )}
        </div>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What to keep, what to work on next…"
          rows={3}
        />

        {/* A spoken note, for what is quicker said than typed. */}
        <div className="mt-2.5">
          {voice.clip ? (
            <TakePlayer wave src={voice.clip.url} label="Your voice note" storedDuration={voice.clip.seconds} onDelete={voice.discard} />
          ) : (
            <button type="button" onClick={() => void (voice.recording ? voice.stop() : voice.start())}
              className="flex items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-semibold"
              style={{ background: voice.recording ? 'var(--clay-danger-bg)' : 'var(--clay-bg)', color: voice.recording ? 'var(--clay-danger)' : 'var(--clay-ink)' }}>
              <span className={voice.recording ? 'block h-2.5 w-2.5 rounded-[2px]' : 'block h-2.5 w-2.5 rounded-full'} style={{ background: 'var(--clay-danger)' }} />
              {voice.recording ? `Stop · ${stamp(voice.seconds)}` : 'Record a voice note'}
            </button>
          )}
          {voice.error && <p className="mt-1.5 text-[12px]" style={{ color: 'var(--clay-danger)' }}>{voice.error}</p>}
        </div>

        {error && (
          <p className="mt-3 rounded-2xl px-3.5 py-2.5 text-[12.5px]"
             style={{ background: 'var(--clay-danger-bg)', color: 'var(--clay-danger)' }}>
            {error}
          </p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button onClick={() => respond('approved')} loading={saving === 'approved'}>
            Approve
          </Button>
          <Button variant="secondary" onClick={() => respond('returned')} loading={saving === 'returned'}>
            Another go
          </Button>
        </div>
      </div>
    </Modal>
  )
}
