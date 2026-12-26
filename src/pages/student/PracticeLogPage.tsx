import { useState, useMemo, useRef } from 'react'
import Femata from '@/components/femata/Femata'
import { useNavigate } from 'react-router-dom'
import { useForm, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AnimatePresence, motion } from 'framer-motion'
import { Share2, Trash2, ChevronDown, ChevronRight } from 'lucide-react'
import { format, parseISO, subDays } from 'date-fns'
import { openShare } from '@/stores/shareStore'
import { weekShare } from '@/lib/share/moments'
import { useAuth } from '@/hooks/useAuth'
import { useChild } from '@/lib/family/family'
import { usePracticeStore } from '@/stores/practiceStore'
import { useAuthStore } from '@/stores/authStore'
import ShareSheet from '@/components/share/ShareSheet'
import { addPracticeSession, deletePracticeSession } from '@/lib/firebase/practice'
import { useStreak } from '@/hooks/useStreak'
import MonthHeat from '@/components/charts/MonthHeat'
import { planOf } from '@/lib/streak/plan'
import { computeSessionReward, type SessionReward } from '@/lib/utils/gamification'
import { playSessionChime, primeAudioContext } from '@/lib/utils/sound'
import SessionCelebration from '@/components/celebration/SessionCelebration'
import NudgeList from '@/components/common/NudgeList'
import { usePracticeNudges } from '@/hooks/usePracticeNudges'
import { Panel, Block } from '@/components/ui/Panel'
import DailyToday from '@/components/assignments/DailyToday'
import { useAssignments } from '@/hooks/useAssignments'
import { isDailyToday } from '@/lib/utils/assignments'
import Sticker from '@/components/stickers/Sticker'
import TakePlayer from '@/components/recordings/TakePlayer'
import { deleteRecording, recordingAudio, renameRecording } from '@/lib/firebase/recordings'
import Modal from '@/components/ui/Modal'
import Input from '@/components/ui/Input'
import Textarea from '@/components/ui/Textarea'
import Button from '@/components/ui/Button'
import { CONFIDENCE_CHOICES, DEFAULT_CONFIDENCE, confidenceLabel } from '@/lib/utils/confidence'
import { categoryFields, categoryLabel, minutesByCategory, splitEvenly } from '@/lib/utils/categories'
import { pieceFields, pieceLabel } from '@/lib/utils/sessionPieces'
import { takeLabel, takeNamesByDay } from '@/lib/utils/takeNames'
import type { PracticeCategory, InstrumentType, PracticeSession, Piece, Recording } from '@/types'
import PracticeTabs from '@/components/practice/PracticeTabs'
import { haptic } from '@/lib/haptics'
import { useNativeGlassButton } from '@/lib/nativeGlass'
import SendTakeSheet from '@/components/friends/SendTakeSheet'
import { useFriendsStore } from '@/stores/friendsStore'
import { FRIENDS_ON } from '@/lib/friends/flag'

const CATEGORIES: PracticeCategory[] = [
  'Scales', 'Technique', 'Sight Reading', 'Repertoire', 'Memorization', 'Ear Training', 'Improvisation',
]

/** Today, as the yyyy-MM-dd string sessions are dated with. Read at the
 *  moment it is needed, not once: the page can be left open past midnight. */
const today = () => format(new Date(), 'yyyy-MM-dd')

/** How many days of history show before "Show more". */
const DAYS_PER_PAGE = 7

/** Ten hours. Generous enough for a rehearsal day, small enough to catch a typo. */
const MAX_MINUTES = 600

const schema = z.object({
  // ISO dates compare correctly as strings, so this is the whole check.
  date: z.string()
    .min(1, 'Pick a day')
    .refine((d) => d <= today(), 'You can only log practice that has already happened'),
  durationMinutes: z.coerce.number()
    .min(1, 'At least a minute')
    .max(MAX_MINUTES, `Up to ${MAX_MINUTES} minutes — ten hours`),
  // Any number of them: the minutes are shared evenly on save, since a
  // logged session has no clock to say how they divided.
  categories: z.array(
    z.enum(['Scales','Technique','Sight Reading','Repertoire','Memorization','Ear Training','Improvisation'] as [PracticeCategory, ...PracticeCategory[]])
  ).min(1, 'Pick at least one'),
  pieces: z.array(z.string()),
  confidenceRating: z.coerce.number().min(1).max(10),
  notes: z.string().optional(),
})
type FormData = z.infer<typeof schema>

/**
 * The metronome glyph is a triangle — at 22px it reads as a warning sign,
 * so it's reserved for the large Start Session button where it's legible.
 */
const CATEGORY_STICKER: Record<PracticeCategory, 'note' | 'pencil' | 'clock'> = {
  Scales: 'note',
  Technique: 'clock',
  'Sight Reading': 'pencil',
  Repertoire: 'note',
  Memorization: 'clock',
  'Ear Training': 'note',
  Improvisation: 'note',
}

/** Read-only view of one logged session: its data, notes and any takes. */
function SessionDetailSheet({
  session, pieces, recordings, takeNames, deleting, onDelete, onShare, onClose, onSendTake,
}: {
  session: PracticeSession | null
  pieces: Piece[]
  recordings: Recording[]
  /** Fallback names for every take, numbered across the day. */
  takeNames: Map<string, string>
  deleting: boolean
  onDelete: () => void
  /** Not for an under-13. */
  onShare?: () => void
  onClose: () => void
  /** Friends: send a take to a friend. */
  onSendTake?: (id: string) => void
}) {
  if (!session) return null
  const title = pieceLabel(session, pieces)

  // Difficulty is not shown. A live session never asks for it and stores
  // 3 every time, so it read "3/5" on nearly every row — a number nobody
  // chose. Confidence is shown as the word it was chosen as.
  const split = Object.entries(minutesByCategory(session)).filter(([, m]) => (m ?? 0) > 0)
  const stats = [
    { label: 'Duration', value: `${session.durationMinutes} min` },
    { label: 'How it went', value: confidenceLabel(session.confidenceRating) },
  ]

  return (
    <Modal open onClose={onClose} title={session.title || format(parseISO(session.date), 'EEEE, MMM d')}>
      <div style={{ fontFamily: 'var(--clay-font)', color: 'var(--clay-ink)' }}>

        <div className="mb-4 flex items-center gap-3">
          <Sticker name={CATEGORY_STICKER[session.category] ?? 'note'} size={26} tone="accent" />
          <div className="min-w-0">
            <p className="truncate text-[16px] font-semibold">{title || categoryLabel(session)}</p>
            <p className="text-[12px]" style={{ color: 'var(--clay-dim)' }}>{categoryLabel(session)}</p>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2.5">
          {stats.map((s) => (
            <div key={s.label} className="px-3 py-2.5 text-center" style={{ background: 'var(--clay-bg)', borderRadius: 'var(--clay-r-sm)' }}>
              <p className="text-[15px] font-semibold tabular-nums">{s.value}</p>
              <p className="mt-0.5 text-[10px] uppercase tracking-[.08em]" style={{ color: 'var(--clay-dim)' }}>{s.label}</p>
            </div>
          ))}
          {/* Only for a session that covered more than one category, and
              across the full width: a split does not fit a third of it. */}
          {split.length > 1 && (
            <div className="col-span-2 px-3 py-2.5 text-center" style={{ background: 'var(--clay-bg)', borderRadius: 'var(--clay-r-sm)' }}>
              <p className="text-[14px] font-semibold tabular-nums">
                {split.map(([c, m]) => `${m}m ${c}`).join(' · ')}
              </p>
              <p className="mt-0.5 text-[10px] uppercase tracking-[.08em]" style={{ color: 'var(--clay-dim)' }}>Split</p>
            </div>
          )}
        </div>

        {/* the plan the session was played to — the student's own, never shown to a teacher */}
        {session.plan && session.plan.items.length > 0 && (
          <>
            <p className="mb-1.5 flex justify-between text-[10px] font-semibold uppercase tracking-[.12em]" style={{ color: 'var(--clay-dim)' }}>
              <span>My plan</span>
              <span style={{ color: 'var(--clay-accent-ink)' }}>{session.plan.items.filter((i) => i.done).length} of {session.plan.items.length} done</span>
            </p>
            <div className="mb-5 px-3.5 py-2.5" style={{ background: 'var(--clay-bg)', borderRadius: 'var(--clay-r-sm)' }}>
              {session.plan.items.map((i, n) => (
                <p key={n} className="flex items-center gap-2 py-0.5 text-[13.5px]" style={i.done ? { color: 'var(--clay-ink)' } : { color: 'var(--clay-faint)' }}>
                  <span className="w-4 shrink-0 text-center font-bold" style={{ color: i.done ? 'var(--clay-success-fg)' : 'var(--clay-faint)' }}>{i.done ? '✓' : '○'}</span>
                  <span className={i.done ? 'font-semibold' : ''}>{i.text}</span>
                </p>
              ))}
            </div>
          </>
        )}

        {/* notes, in the same hand as the session's thoughts pad */}
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[.12em]" style={{ color: 'var(--clay-dim)' }}>
          Notes
        </p>
        <div
          className="mb-5 px-3.5 py-3"
          style={{ background: 'var(--clay-bg)', borderRadius: 'var(--clay-r-sm)', minHeight: 62 }}
        >
          {session.notes ? (
            <p style={{ fontFamily: 'var(--clay-hand)', fontSize: 19, lineHeight: '26px' }}>{session.notes}</p>
          ) : (
            <p className="text-[12.5px]" style={{ color: 'var(--clay-faint)' }}>Nothing written down for this one.</p>
          )}
        </div>

        {/* takes captured during the session */}
        <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[.12em]" style={{ color: 'var(--clay-dim)' }}>
          Recordings {recordings.length > 0 && <span>({recordings.length})</span>}
        </p>
        {recordings.length === 0 ? (
          <p className="mb-5 text-[12.5px]" style={{ color: 'var(--clay-faint)' }}>
            No takes recorded during this session.
          </p>
        ) : (
          <div className="mb-5 space-y-2.5">
            {/* Oldest first. A take nobody has named is called by its day —
                "Nov 5, 2026", "Nov 5, 2026 2" — numbered across every
                session that day, which is why the names come in from the
                page rather than being counted here from this one session. */}
            {[...recordings]
              .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
              .map((r, i) => (
                <TakePlayer wave
                  key={r.id}
                  load={() => recordingAudio(r)}
                  label={r.title?.trim() || takeNames.get(r.id) || takeLabel(r.date, i + 1)}
                  storedDuration={r.duration}
                  onRename={(title) => { void renameRecording(r.id, title) }}
                  onDelete={() => { void deleteRecording(r.id, r) }}
                  onSend={onSendTake && r.storagePath ? () => onSendTake(r.id) : undefined}
                />
              ))}
          </div>
        )}

        <div className="flex gap-2">
          {/* Sharing lives here rather than in the finishing flow on
              purpose: a modal demanding to be dismissed at the end of
              every session is a tax on practising, and this is reachable
              for any session, not only the newest one. */}
          {onShare && (
            <Button variant="primary" onClick={onShare} className="flex-1">
              <Share2 size={15} /> Share
            </Button>
          )}
          <Button variant="secondary" onClick={onDelete} loading={deleting} className="flex-1">
            <Trash2 size={15} /> Delete
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default function PracticeLogPage() {
  const navigate = useNavigate()
  const { profile, user } = useAuth()
  const child = useChild()

  const { sessions, pieces, recordings, addSession, timerRunning, resetTimer } = usePracticeStore()
  // Every take, not one session's: the numbering runs across the whole day.
  const takeNames = useMemo(() => takeNamesByDay(recordings), [recordings])
  const [sharing, setSharing] = useState<PracticeSession | null>(null)

  /**
   * The two figures the card needs beyond the session itself. Derived
   * here from the same session log everything else reads, so a shared
   * card can never disagree with the streak on screen.
   */
  const live = useStreak()
  const shareStreak = live.current
  const shareWeek = useMemo(() => {
    if (!sharing) return undefined
    const end = parseISO(sharing.date)
    return Array.from({ length: 7 }, (_, i) => {
      const day = format(subDays(end, 6 - i), 'yyyy-MM-dd')
      return sessions
        .filter((s) => s.date === day)
        .reduce((total, s) => total + s.durationMinutes, 0)
    })
  }, [sessions, sharing])

  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<PracticeSession | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [sendingTake, setSendingTake] = useState<string | null>(null)
  const hasFriends = useFriendsStore((s) => s.friendships.some((f) => !f.kid))
  const [reward, setReward] = useState<SessionReward | null>(null)
  const [saveError, setSaveError] = useState('')

  const { register, handleSubmit, reset, setValue, watch, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema) as Resolver<FormData>,
    defaultValues: {
      date: today(),
      durationMinutes: 30,
      categories: [],
      pieces: [],
      confidenceRating: DEFAULT_CONFIDENCE,
    },
  })

  const streak = live.current

  /** Mon-first array of the last 7 days, flagged where practice happened. */
  // NudgeList renders null when it has nothing to say, so the Block
  // around it has to ask the same question or it draws an empty rule.
  const nudges = usePracticeNudges(1)
  const showNudge = profile?.notify?.nudges !== false && nudges.length > 0
  // Both of these render null when empty, so the panel around them has to
  // ask the same questions or it draws an empty box.
  const { open: openAssignments } = useAssignments()
  const hasDaily = openAssignments.some(isDailyToday)

  const week = useMemo(() => {
    const minutes: Record<string, number> = {}
    for (const s of sessions) {
      const key = s.date.substring(0, 10)
      minutes[key] = (minutes[key] ?? 0) + s.durationMinutes
    }
    const today = format(new Date(), 'yyyy-MM-dd')
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date()
      d.setDate(d.getDate() - (6 - i))
      const key = format(d, 'yyyy-MM-dd')
      const mins = minutes[key] ?? 0
      return { key, label: format(d, 'EEEEE'), done: mins > 0, minutes: mins, isToday: key === today }
    })
  }, [sessions])

  /** The tallest bar sets the scale; a flat week should not look empty. */
  const weekPeak = useMemo(() => Math.max(30, ...week.map((d) => d.minutes)), [week])
  const weekTotal = useMemo(() => week.reduce((a, d) => a + d.minutes, 0), [week])

  // Days, not sessions: a page boundary should never split one day's
  // practice across a "Show more".
  const [shownDays, setShownDays] = useState(DAYS_PER_PAGE)

  const grouped = useMemo(() => {
    const map: Record<string, typeof sessions> = {}
    for (const s of sessions) {
      const key = s.date.substring(0, 10)
      if (!map[key]) map[key] = []
      map[key].push(s)
    }
    return Object.entries(map).sort(([a], [b]) => b.localeCompare(a))
  }, [sessions])

  async function onSubmit(data: FormData) {
    primeAudioContext()

    const uid = profile?.uid ?? user?.uid
    if (!uid) return
    const sessionsBefore = sessions

    // Shaped exactly as SessionPage writes one, so a logged session and a
    // timed one are the same kind of thing in the history. Difficulty is 3
    // because that is what a live session always records; the categories
    // share the minutes evenly, the one thing a logged session cannot time.
    const { categories, pieces: pieceIds, ...rest } = data
    const payload = {
      ...rest,
      ...categoryFields(splitEvenly(categories, rest.durationMinutes), categories[0]),
      // Pieces share the minutes evenly too.
      ...pieceFields(pieceIds, rest.durationMinutes),
      difficultyRating: 3,
    }

    let id: string
    try {
      setSaveError('')
      id = await addPracticeSession(uid, payload)
    } catch {
      setSaveError('Could not save the session. Check your connection and try again.')
      return
    }

    const newSession = { id, userId: uid, createdAt: new Date().toISOString(), ...payload } as PracticeSession
    addSession(newSession as never)

    // Piece totals are derived from the session log (see derivePieceStats),
    // so there are no counters to increment here. That's deliberate: the
    // old increments were never reverted when a session was deleted.

    const earned = computeSessionReward({
      sessionsBefore,
      newSession,
      dailyGoalMinutes: Math.round((profile?.weeklyGoalMinutes ?? 300) / 7),
      plan: planOf(useAuthStore.getState().profile ?? profile),
    })
    if (earned.streakState !== 'backdated') {
      playSessionChime(profile?.instrument as InstrumentType | undefined, earned.minutes)
    }

    reset()
    resetTimer()
    setOpen(false)
    setReward(earned)
  }

  async function handleDelete(id: string) {
    setDeleting(id)
    try { await deletePracticeSession(id) } finally { setDeleting(null) }
  }

  const logPastRef = useRef<HTMLButtonElement>(null)
  const nativeLogPast = useNativeGlassButton(logPastRef, {
    id: 'log-past', symbol: 'pencil', title: 'Log past', tint: '#1F8FD1', label: 'Log a past session', visible: true,
  }, () => { haptic('tap'); setOpen(true) })

  return (
    <div
      className="-mx-6 -my-8 min-h-full px-5 pb-12 pt-7"
      style={{ background: 'var(--clay-page)', fontFamily: 'var(--clay-font)', color: 'var(--clay-ink)' }}
    >
      {/* One column on a phone; on an iPad or computer, two: the doing on
          the left, the history beside it. */}
      <div className="mx-auto w-full max-w-md lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-start lg:gap-x-8">

        {/* heading, with the exception tucked beside it. Across both
            columns on an iPad or computer, with the switch beside it. */}
        <div className="mb-5 flex items-center justify-between gap-3 lg:col-span-2">
          <h1 className="min-w-0 flex-1 text-[27px] font-semibold leading-tight">Practice</h1>
          <div className="hidden w-[240px] lg:block [&>*]:mb-0"><PracticeTabs /></div>
          {/* Liquid Glass: Apple's own glass button in the iPhone app (see
              nativeGlass), this glass capsule elsewhere. */}
          <button
            ref={logPastRef}
            type="button"
            className="glass flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold transition-transform active:scale-95"
            style={{ color: 'var(--clay-ink)', visibility: nativeLogPast ? 'hidden' : undefined }}
            aria-hidden={nativeLogPast || undefined}
            tabIndex={nativeLogPast ? -1 : undefined}
            onClick={() => { haptic('tap'); setOpen(true) }}
          >
            <Sticker name="pencil" size={14} tone="accent" /> Log past
          </button>
        </div>

      <div className="min-w-0">
        <div className="lg:hidden"><PracticeTabs /></div>

        {/* session in progress */}
        {timerRunning && (
          <button
            type="button"
            onClick={() => navigate('/student/session')}
            className="mb-4 flex w-full items-center gap-3 px-4 py-3.5 text-left"
            style={{
              borderRadius: 'var(--clay-r-md)',
              background: 'var(--clay-accent)',
              boxShadow: 'var(--clay-accent-shadow)',
              color: 'var(--clay-on-accent)',
            }}
          >
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-70" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />
            </span>
            <span className="text-[13px] font-semibold">Session in progress</span>
            <span className="ml-auto text-[13px] font-semibold opacity-90">Resume →</span>
          </button>
        )}

        {/* Anything asking for your attention, before the doing. Renders
            nothing at all when there is nothing to say. */}
        {(showNudge || hasDaily) && (
          <Panel className="mb-5">
            {showNudge && (
              <Block first>
                <NudgeList limit={1} />
              </Block>
            )}
            <DailyToday compact />
          </Panel>
        )}

        {/* The doing, then the week it adds up to. */}
        <Panel className="mb-6">
          <Block first>
            <button
              type="button"
              onClick={() => navigate('/student/session')}
              className="flex min-h-[72px] w-full items-center justify-center gap-3 text-[19px] font-bold transition-transform active:scale-[.99]"
              style={{
                borderRadius: 'var(--clay-r-sm)',
                background: 'var(--clay-accent)',
                color: 'var(--clay-on-accent)',
                boxShadow: 'var(--clay-accent-shadow)',
              }}
            >
              <Sticker name="metro" size={26} tone="onAccent" /> Start session
            </button>
          </Block>

          {/* The shape of the week, which no other screen shows: a number
              says how much, this says when. */}
          <Block>
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--clay-dim)' }}>
                Last seven days
              </p>
              <span className="flex items-center gap-2">
                <p className="text-[12.5px]" style={{ color: 'var(--clay-faint)' }}>
                  {Math.round(weekTotal / 7)} min/day
                </p>
                {weekTotal > 0 && !child && (
                  <button type="button" aria-label="Share your week"
                    onClick={() => openShare(weekShare(week.map((d) => d.minutes), `${format(new Date(week[0].key + 'T12:00:00'), 'MMM d')} – ${format(new Date(week[6].key + 'T12:00:00'), 'MMM d')}`, profile?.displayName, streak))}
                    className="flex h-7 w-7 items-center justify-center rounded-full" style={{ background: 'var(--clay-bg)', color: 'var(--clay-accent-ink)' }}>
                    <Share2 size={14} />
                  </button>
                )}
              </span>
            </div>

            <div className="grid h-[96px] items-end gap-[7px]" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
              {week.map((d) => (
                <div key={d.key} className="flex h-full flex-col items-center justify-end gap-1.5">
                  <span
                    className="text-[10px] tabular-nums"
                    style={{ color: d.isToday ? 'var(--clay-accent-ink)' : 'var(--clay-faint)', fontWeight: d.isToday ? 600 : 400 }}
                  >
                    {d.minutes > 0 ? d.minutes : ''}
                  </span>
                  <div
                    className="w-full transition-all duration-700"
                    style={{
                      // A day with nothing still gets a sliver, so the
                      // column reads as empty rather than as missing.
                      height: d.minutes > 0 ? `${Math.max(6, (d.minutes / weekPeak) * 72)}px` : '3px',
                      borderRadius: '5px 5px 0 0',
                      // One series, today emphasised — a dimmed accent
                      // rather than a second colour. --clay-bg-deep was
                      // within a few points of the panel on dark, so the
                      // bars were there and invisible.
                      background: d.minutes > 0 ? 'var(--clay-accent)' : 'var(--clay-line)',
                      opacity: d.minutes === 0 || d.isToday ? 1 : 0.4,
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="mt-2 grid gap-[7px] text-center" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
              {week.map((d) => (
                <span
                  key={d.key}
                  className="text-[10.5px]"
                  style={{ color: d.isToday ? 'var(--clay-accent-ink)' : 'var(--clay-faint)', fontWeight: d.isToday ? 600 : 400 }}
                >
                  {d.label}
                </span>
              ))}
            </div>
          </Block>

          <Block>
            <div className="flex items-center gap-2.5">
              <Sticker name="flame" size={18} tone="accent" />
              <span className="min-w-0 flex-1 text-[12.5px] font-semibold" style={{ color: 'var(--clay-ink)' }}>
                {streak > 0 ? `${streak} ${streak === 1 ? 'day' : 'days'}` : 'Start one today'}
              </span>
              <span className="shrink-0 text-[12.5px]" style={{ color: 'var(--clay-faint)' }}>
                {weekTotal} min this week
              </span>
            </div>
          </Block>
        </Panel>

        {/* iPad and Mac: the month at a glance. */}
        <Panel className="mb-6 hidden lg:block">
          <Block first>
            <MonthHeat sessions={sessions} goal={Math.max(1, Math.round((profile?.weeklyGoalMinutes ?? 300) / 7))} />
          </Block>
        </Panel>

      </div>

      <div className="min-w-0">
        {/* history */}
        {grouped.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Femata mood="sleepy" size={104} className="mx-auto mb-3" />
            <p className="text-[15px] font-semibold">No sessions yet</p>
            <p className="mt-1 text-[12.5px]" style={{ color: 'var(--clay-dim)' }}>
              Wake me up with your first session. Hit Start and I’ll keep time.
            </p>
          </div>
        ) : (
          <Panel>
            <div className="flex items-baseline justify-between px-5 pb-2.5 pt-3.5">
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--clay-dim)' }}>
                Recent
              </p>
              <p className="text-[12px]" style={{ color: 'var(--clay-faint)' }}>
                {sessions.length} session{sessions.length === 1 ? '' : 's'}
              </p>
            </div>
            {grouped.slice(0, shownDays).map(([date, day]) => (
              <div key={date}>

                <div>
                  {day.map((s, si) => {
                    const title = pieceLabel(s, pieces)
                    const clipCount = recordings.filter((r) => r.sessionId === s.id).length
                    return (
                      <motion.button
                        key={s.id}
                        onClick={() => setDetail(s)}
                        whileTap={{ scale: 0.98 }}
                        className="flex w-full items-center gap-3.5 px-5 py-3 text-left"
                        style={{ borderTop: '1px solid var(--clay-line)' }}
                      >
                        {/* The date rides the row rather than a tinted strip
                            above it; only the first row of a day carries it,
                            so a day still reads as a group. */}
                        <span className="w-[34px] shrink-0 text-center">
                          {si === 0 && (
                            <>
                              <span className="block text-[10px] uppercase tracking-[.08em]" style={{ color: 'var(--clay-faint)' }}>
                                {format(parseISO(date), 'EEE')}
                              </span>
                              <span className="block text-[15px] font-semibold leading-tight">
                                {format(parseISO(date), 'd')}
                              </span>
                            </>
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13.5px] font-semibold capitalize">{s.title || title || categoryLabel(s)}</p>
                          <p className="flex items-center gap-1.5 text-[11.5px]" style={{ color: 'var(--clay-dim)' }}>
                            {clipCount > 0 && (
                              <span className="inline-flex shrink-0 items-center gap-1">
                                <Sticker name="mic" size={11} tone="accent" /> {clipCount} ·
                              </span>
                            )}
                            <span className="truncate">{s.notes || categoryLabel(s)}</span>
                          </p>
                        </div>
                        <span className="shrink-0 text-[13px] font-semibold" style={{ color: 'var(--clay-accent-ink)' }}>
                          {s.durationMinutes}m
                        </span>
                        <ChevronRight size={15} style={{ color: 'var(--clay-faint)' }} className="shrink-0" />
                      </motion.button>
                    )
                  })}
                </div>
              </div>
            ))}

            {/* A line across with the button sitting on it — the
                Google-images "Show more" shape. A week at a time: the
                history is a log, and nobody scrolls a year of it to find
                last Tuesday. */}
            {grouped.length > shownDays && (
              <div className="relative flex items-center justify-center px-5 py-4">
                {/* The line runs behind the button, not above it. */}
                <span
                  aria-hidden="true"
                  className="absolute inset-x-5 top-1/2 h-px"
                  style={{ background: 'var(--clay-line)' }}
                />
                <button
                  type="button"
                  onClick={() => setShownDays((n) => n + DAYS_PER_PAGE)}
                  className="relative flex items-center gap-1.5 px-6 py-2.5 text-[13px] font-semibold transition-transform active:scale-95"
                  style={{
                    borderRadius: 999,
                    background: 'var(--clay-bg)',
                    color: 'var(--clay-ink)',
                  }}
                >
                  Show more
                  <ChevronDown size={15} style={{ color: 'var(--clay-dim)' }} />
                </button>
              </div>
            )}
          </Panel>
        )}
      </div>
      </div>

      <SendTakeSheet takeId={sendingTake} onClose={() => setSendingTake(null)} />
      <SessionDetailSheet
        session={detail}
        pieces={pieces}
        recordings={recordings.filter((r) => detail && r.sessionId === detail.id)}
        takeNames={takeNames}
        deleting={deleting === detail?.id}
        onDelete={async () => {
          if (!detail) return
          await handleDelete(detail.id)
          setDetail(null)
        }}
        onShare={child ? undefined : () => setSharing(detail)}
        onClose={() => setDetail(null)}
        onSendTake={FRIENDS_ON && hasFriends ? setSendingTake : undefined}
      />

      <AnimatePresence>
        {sharing && (
          <ShareSheet
            session={sharing}
            profile={{ displayName: profile?.displayName ?? '' }}
            streakDays={shareStreak}
            pieceTitle={pieces.find((p) => p.id === sharing.pieceName)?.title}
            week={shareWeek}
            onClose={() => setSharing(null)}
          />
        )}
      </AnimatePresence>

      <SessionCelebration
        reward={reward}
        instrument={profile?.instrument as InstrumentType | undefined}
        onDismiss={() => setReward(null)}
      />

      <Modal open={open} onClose={() => { setOpen(false); setSaveError('') }} title="Log Practice Session">
        {/* noValidate: the browser's own check on max= fired first and
            showed its native bubble — different in every browser, often
            missing entirely on iOS — so the app's message never ran. The
            schema does all of it; max= stays only to grey out the picker. */}
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {saveError && (
            <div className="rounded-xl px-4 py-3 text-sm" style={{ background: 'var(--clay-accent-soft)', border: 'none', color: 'var(--clay-danger)' }}>
              {saveError}
            </div>
          )}
          {/* max= stops the picker offering tomorrow; the schema is what
              actually refuses it, since a typed date skips the picker. */}
          <Input label="Date" type="date" max={today()} error={errors.date?.message} {...register('date')} />
          <Input
            label="Duration (minutes)"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_MINUTES}
            placeholder="30"
            error={errors.durationMinutes?.message}
            {...register('durationMinutes')}
          />
          <div className="space-y-1.5">
            <p className="text-sm font-semibold" style={{ color: 'var(--clay-ink)' }}>What did you work on?</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => {
                const picked = watch('categories').includes(c)
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={picked}
                    onClick={() => {
                      const now = watch('categories')
                      setValue('categories', picked ? now.filter((x) => x !== c) : [...now, c], { shouldValidate: true })
                    }}
                    className="px-3.5 py-2 text-[12.5px] font-semibold transition-transform active:scale-95"
                    style={{
                      borderRadius: 999,
                      background: picked ? 'var(--clay-accent-soft)' : 'var(--clay-bg)',
                      color: picked ? 'var(--clay-accent-ink)' : 'var(--clay-dim)',
                      boxShadow: picked ? 'inset 0 0 0 1.5px var(--clay-accent)' : undefined,
                    }}
                  >
                    {c}
                  </button>
                )
              })}
            </div>
            {errors.categories && (
              <p className="text-xs" style={{ color: 'var(--clay-danger)' }}>{errors.categories.message}</p>
            )}
            {watch('categories').length > 1 && (
              <p className="text-xs" style={{ color: 'var(--clay-dim)' }}>The minutes are shared evenly between them.</p>
            )}
          </div>
          {pieces.some((p) => p.status === 'active') && (
            <div className="space-y-1.5">
              <p className="text-sm font-semibold" style={{ color: 'var(--clay-ink)' }}>Pieces (optional)</p>
              <div className="flex flex-wrap gap-2">
                {pieces.filter((p) => p.status === 'active').map((p) => {
                  const picked = watch('pieces').includes(p.id)
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={picked}
                      onClick={() => {
                        const now = watch('pieces')
                        setValue('pieces', picked ? now.filter((x) => x !== p.id) : [...now, p.id])
                      }}
                      className="px-3.5 py-2 text-[12.5px] font-semibold transition-transform active:scale-95"
                      style={{
                        borderRadius: 999,
                        background: picked ? 'var(--clay-accent-soft)' : 'var(--clay-bg)',
                        color: picked ? 'var(--clay-accent-ink)' : 'var(--clay-dim)',
                        boxShadow: picked ? 'inset 0 0 0 1.5px var(--clay-accent)' : undefined,
                      }}
                    >
                      {p.title}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          {/* The same three a live session ends with, asked the same way,
              so the two kinds of entry say the same thing in the history. */}
          <div className="space-y-1.5">
            <p className="text-sm font-semibold" style={{ color: 'var(--clay-ink)' }}>How did it go?</p>
            <div className="grid grid-cols-3 gap-2">
              {CONFIDENCE_CHOICES.map((c) => {
                const on = watch('confidenceRating') === c.value
                return (
                  <button
                    key={c.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setValue('confidenceRating', c.value, { shouldDirty: true })}
                    className="flex flex-col items-center gap-1.5 px-2 py-3 transition-transform active:scale-95"
                    style={{
                      borderRadius: 'var(--clay-r-sm)',
                      background: on ? 'var(--clay-accent-soft)' : 'var(--clay-bg)',
                      boxShadow: on ? 'inset 0 0 0 2px var(--clay-accent)' : undefined,
                    }}
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ background: c.tint }}>
                      <Sticker name={c.sticker} size={16} tone="onAccent" />
                    </span>
                    <span className="text-[12.5px] font-semibold" style={{ color: 'var(--clay-ink)' }}>{c.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
          <Textarea label="Notes (optional)" placeholder="What went well? What needs work?" {...register('notes')} />
          <Button type="submit" className="w-full" loading={isSubmitting}>Save session</Button>
        </form>
      </Modal>
    </div>
  )
}
