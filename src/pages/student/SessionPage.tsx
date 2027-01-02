import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { liveDone, setLivePiece } from '@/lib/nativeWidgets'
import { isNativeApp } from '@/lib/native'
import { startNativeRecording, stopNativeRecording } from '@/lib/audio/nativeRecorder'
import { startNativeTuner, stopNativeTuner } from '@/lib/audio/nativeTuner'
import TakePlayer from '@/components/recordings/TakePlayer'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Minus, Check, Pencil } from 'lucide-react'
import { format, parseISO, subDays } from 'date-fns'
import { useAuth } from '@/hooks/useAuth'
import { usePracticeStore } from '@/stores/practiceStore'
import { addPracticeSession } from '@/lib/firebase/practice'
import { pickRecorderFormat, recorderOptions } from '@/lib/audio/recorderFormat'
import { openMic, micProcessingWarning, waitForSignal, leadingSilenceSeconds } from '@/lib/audio/mic'
import { putClip, assignSession, deleteClip } from '@/lib/storage/pendingClips'
import { addPiece } from '@/lib/firebase/pieces'
import { useUploadStore } from '@/stores/uploadStore'
import { computeSessionReward, type SessionReward } from '@/lib/utils/gamification'
import { playSessionChime, primeAudioContext } from '@/lib/utils/sound'
import { unlock, peek } from '@/lib/audio/engine'
import { Metronome, TapTempo } from '@/lib/audio/metronome'
import { detectPitch, toNote, type PitchReading } from '@/lib/audio/pitch'
import SessionCelebration, { EXTRA_AT } from '@/components/celebration/SessionCelebration'
import FriendsMoment from '@/components/friends/FriendsMoment'
import StreakLitMoment from '@/components/celebration/StreakLitMoment'
import { openShare } from '@/stores/shareStore'
import { streakShare } from '@/lib/share/moments'
import GoalMoment from '@/components/celebration/GoalMoment'
import LeagueSessionPanel from '@/components/league/LeagueSessionPanel'
import { requestTicket, type SyncResult } from '@/lib/firebase/league'
import { useLeagueStore, type Climb } from '@/stores/leagueStore'
import { useTour } from '@/hooks/useTour'
import { useTourStore } from '@/stores/tourStore'
import { useBadgeGate, useHoldMoment } from '@/stores/momentStore'
import { useAuthStore } from '@/stores/authStore'
import { updateUserProfile } from '@/lib/firebase/teacher'
import ShareSheet from '@/components/share/ShareSheet'
import { useStreak } from '@/hooks/useStreak'
import { planOf } from '@/lib/streak/plan'
import Sticker from '@/components/stickers/Sticker'
import DailyToday from '@/components/assignments/DailyToday'
import { useAssignments } from '@/hooks/useAssignments'
import { isDaily, awaitingStudent, sessionCounts } from '@/lib/utils/assignments'
import { CONFIDENCE_CHOICES } from '@/lib/utils/confidence'
import { takeLabel } from '@/lib/utils/takeNames'
import { useCategoryTimer } from '@/stores/categoryTimerStore'
import { apportion, categoryFields, type CategoryMinutes } from '@/lib/utils/categories'
import { pieceFieldsTimed } from '@/lib/utils/sessionPieces'
import type { InstrumentType, PracticeCategory, PracticeSession } from '@/types'
import { haptic } from '@/lib/haptics'
import FemataBuddy from '@/components/femata/FemataBuddy'
import { useSessionPlan, type ToolId } from '@/stores/sessionPlanStore'
import { usePieceTimer } from '@/stores/pieceTimerStore'
import { usePlanStore } from '@/stores/planStore'
import { saveNextPlan } from '@/lib/firebase/plans'
import type { PlanItem } from '@/types'
import PrepScreen, { type PrepResult } from '@/components/session/PrepScreen'
import SessionClock from '@/components/session/SessionClock'
import Pickers from '@/components/session/Pickers'
import { enterKey } from '@/lib/utils/typing'
import PlanList from '@/components/session/PlanList'
import RecWave from '@/components/session/RecWave'
import SavedStats from '@/components/session/SavedStats'
import { useWide } from '@/hooks/useWide'
import ToolFan, { TOOL_ICONS } from '@/components/session/ToolFan'
import { SmallTimer, Counter } from '@/components/session/MiniTools'
import { FinishPieceSheet, PlanNextSheet } from '@/components/session/AfterSave'
import { useFriendsStore } from '@/stores/friendsStore'
import { writeCard } from '@/lib/firebase/friends'
import { FEED_ON, FRIENDS_ON } from '@/lib/friends/flag'

type Clip = {
  /** Also the IndexedDB key, so the durable copy and this one stay paired. */
  id: string
  url: string
  blob: Blob
  seconds: number
  ext: string
  /** What the browser actually encoded it as. */
  mimeType?: string
  /** Seconds of silence the take begins with, once measured. */
  leadIn?: number
  /** What you called it, if you named it before finishing. */
  title?: string
}

const CATEGORIES: PracticeCategory[] = [
  'Scales', 'Technique', 'Sight Reading', 'Repertoire', 'Memorization', 'Ear Training', 'Improvisation',
]

/* ── shared clay styles ─────────────────────────────────── */
const surface: React.CSSProperties = {
  background: 'var(--clay-surface)',
  borderRadius: 'var(--clay-r-md)',
  boxShadow: 'var(--clay-raised)',
}

export default function SessionPage() {
  const navigate = useNavigate()
  const { profile, user } = useAuth()
  const {
    pieces, addSession, addPiece: addPieceToStore,
    timerRunning, timerStartedAt, timerAccumulatedSec,
    startTimer, pauseTimer, stopTimer, resetTimer,
  } = usePracticeStore()
  const sessions = usePracticeStore((s) => s.sessions)
  const recordings = usePracticeStore((s) => s.recordings)

  // A take not yet named is called by today's date, carrying on from any
  // takes already recorded today in earlier sessions — so this session's
  // first take is "Nov 5, 2026 2" if the morning already had one, matching
  // what it will be called in the history once saved.
  const todayISO = format(new Date(), 'yyyy-MM-dd')
  const takenEarlierToday = useMemo(
    () => recordings.filter((r) => r.date.substring(0, 10) === todayISO).length,
    [recordings, todayISO]
  )
  const clipName = (i: number) => takeLabel(todayISO, takenEarlierToday + i + 1)

  /**
   * The first-run tour is walking them through this session: no leaving
   * it half-way — Minimize and Discard are hidden — and saving it moves
   * the tour on. See lib/utils/tour.
   */
  const inTour = profile?.onboarding?.tour === 'start'
  const { setTour } = useTour()

  /** Adding a piece by name without leaving the session; the rest is asked after saving. */
  async function createPiece(title: string): Promise<boolean> {
    const uid = profile?.uid ?? user?.uid
    if (!uid || !title.trim()) return false
    try {
      // The same shape PiecesPanel writes, field for field. The cast this
      // used to carry hid the fact that it was missing two required ones.
      const pieceData = {
        title: title.trim().slice(0, 120),
        difficulty: 3,
        status: 'active' as const,
        totalMinutes: 0,
        sessionCount: 0,
        completionPercentage: 0,
        confidenceHistory: [],
        startedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      const id = await addPiece(uid, pieceData)
      // Into the store as well as Firestore, so the dropdown has it before
      // the subscription catches up.
      addPieceToStore({ id, userId: uid, ...pieceData })
      // Switched to straight away: adding one mid-session means you are
      // playing it now.
      pickPieces([id])
      useSessionPlan.getState().addNewPiece(id)
      return true
    } catch {
      // Left open with the text still in it, so nothing is retyped.
      return false
    }
  }

  /** The session's own extras: timed or free, the plan, its name, the open tools. */
  const sp = useSessionPlan()
  const tools = sp.tools
  const nextPlan = usePlanStore((s) => s.next)
  const planLoaded = usePlanStore((s) => s.loaded)

  const [thoughts, setThoughts] = useState('')
  /** Pieces this session is on now. Switching counts from the moment of the switch. */
  const [pieceIds, setPieceIds] = useState<string[]>([])
  const pieceIdsRef = useRef<string[]>([])
  pieceIdsRef.current = pieceIds
  function pickPieces(ids: string[]) {
    usePieceTimer.getState().switchTo(ids, usePracticeStore.getState().elapsedSeconds())
    pieceIdsRef.current = ids
    setPieceIds(ids)
  }
  // Started from a scoped daily assignment, the category comes with it —
  // the surest way to stop a session quietly not counting is for it never
  // to have the wrong category in the first place.
  const [params] = useSearchParams()
  const fromAssignment = params.get('category')
  const [category, setCategory] = useState<PracticeCategory>(
    CATEGORIES.includes(fromAssignment as PracticeCategory)
      ? (fromAssignment as PracticeCategory)
      : 'Repertoire'
  )
  /** Whether a category was chosen: until then the button says "Category" (and Repertoire is saved). */
  const [categoryChosen, setCategoryChosen] = useState(CATEGORIES.includes(fromAssignment as PracticeCategory))
  const [reward, setReward] = useState<SessionReward | null>(null)
  /** Full-screen moments that play before the summary card, in order. */
  const [intro, setIntro] = useState<('streak' | 'badge' | 'goal')[]>([])
  const [goalMinutes, setGoalMinutes] = useState(0)
  const [justSaved, setJustSaved] = useState<PracticeSession | null>(null)
  /**
   * After the celebration: finish any piece added by name, then "Plan your
   * next practice?". Each step is skippable; the last one goes home.
   */
  const [after, setAfter] = useState<{ pieces: string[]; done: number; total: number; leftover: PlanItem[] } | null>(null)
  const [afterStep, setAfterStep] = useState<'friends' | 'pieces' | 'plan' | null>(null)
  // Today's minutes before this session, so the friends step knows what it just lit.
  const [minutesBefore, setMinutesBefore] = useState(0)
  const [afterPiece, setAfterPiece] = useState(0)
  /** The league's word on the session just saved, for the celebration. */
  const [league, setLeague] = useState<{ result: SyncResult; climb: Climb | null } | null>(null)
  const [sharing, setSharing] = useState<PracticeSession | null>(null)
  // The share card is a full-screen moment too: a badge waits for it.
  useHoldMoment(!!sharing)

  /**
   * The two figures the card needs beyond the session itself, derived from
   * the same log every other screen reads — so a posted card can never
   * disagree with the streak shown a moment earlier.
   */
  const streakNow = useStreak()
  const shareStreak = streakNow.current
  /** Today's goal and what's done, for the prep page's suggestion. */
  const todayGoal = { min: streakNow.todayRule.min, done: streakNow.todayMinutes }
  const shareWeek = useMemo(() => {
    if (!sharing) return undefined
    const end = parseISO(sharing.date)
    return Array.from({ length: 7 }, (_, i) => {
      const day = format(subDays(end, 6 - i), 'yyyy-MM-dd')
      return sessions
        .filter((x) => x.date === day)
        .reduce((total, x) => total + x.durationMinutes, 0)
    })
  }, [sessions, sharing])
  const [saving, setSaving] = useState(false)
  // Saving holds the screen, so a badge won by this session can't jump in
  // before its streak; it gets its own turn in the queue below.
  useHoldMoment(saving)
  const badgeGate = useBadgeGate((s) => s.state)
  useEffect(() => {
    if (intro[0] !== 'badge' || badgeGate !== 'none') return
    // No badge (or it's been dismissed): a breath, then the next screen.
    const t = setTimeout(() => setIntro((q) => (q[0] === 'badge' ? q.slice(1) : q)), 600)
    return () => clearTimeout(t)
  }, [intro, badgeGate])
  const [saveError, setSaveError] = useState('')
  /** Finish is a two-beat flow now: capture the length, then ask how it went. */
  const [askingConfidence, setAskingConfidence] = useState(false)
  /**
   * The question is open, right now — synchronously, unlike the state. The
   * sheet keeps its buttons on screen for a moment while it fades away, and
   * a tap on Finish in that moment used to land on the invisible "Skip"
   * underneath it and save the session without asking.
   */
  const askingRef = useRef(false)
  /** The sheet itself, so a dismissal can make it let taps through at once. */
  const confidenceRef = useRef<HTMLDivElement>(null)
  const letTapsThrough = (through: boolean) => {
    if (confidenceRef.current) confidenceRef.current.style.pointerEvents = through ? 'none' : ''
  }
  /**
   * Takes the person has decided not to keep, chosen on the way out.
   *
   * A session used to upload every clip it had recorded, and the only way
   * to be rid of a bad one was to let it go up and delete it afterwards.
   * Dropped here instead: an unticked take is removed from the local
   * queue and never leaves the device at all.
   *
   * A ref as well as state, because finish() reads it after several
   * awaits and a state value captured in that closure would be stale.
   */
  const [discarded, setDiscarded] = useState<Set<string>>(new Set())
  const discardedRef = useRef<Set<string>>(new Set())

  /**
   * Naming a take mid-session.
   *
   * Written to the durable copy as well as the one on screen: the clip in
   * IndexedDB is what actually gets uploaded, and a name that lived only
   * in React state would be lost the moment the page reloaded.
   */
  function nameClip(id: string, title: string) {
    const next = title.trim().slice(0, 80)
    setClipsBoth((list) => list.map((c) => (c.id === id ? { ...c, title: next || undefined } : c)))
    const clip = clipsRef.current.find((c) => c.id === id)
    if (clip) {
      void putClip({
        id: clip.id, blob: clip.blob, seconds: clip.seconds, ext: clip.ext,
        sessionId: null, date: format(new Date(), 'yyyy-MM-dd'),
        pieceName: 'Practice session', title: next || undefined,
        userId: profile?.uid ?? user?.uid ?? '', createdAt: Date.now(),
      })
    }
  }

  /**
   * Dropping a take mid-session.
   *
   * Both copies go, and the object URL with them — the blob stays in
   * memory for as long as something holds that URL, and a session with
   * several discarded takes would otherwise sit on all of them.
   */
  function removeClip(clip: Clip) {
    URL.revokeObjectURL(clip.url)
    setClipsBoth((list) => list.filter((c) => c.id !== clip.id))
    void deleteClip(clip.id)
  }
  /** Held so a save retry reuses the answer rather than asking twice. */
  const answeredRef = useRef<number | null>(null)
  // The length is measured once, when Finish is tapped, and held until it
  // is safely persisted. Previously `finish()` called stopTimer() every
  // attempt — which also clears timerStartedAt — so if the first save threw,
  // the retry the error message invites measured 0 elapsed and filed a
  // 90-minute session as 1 minute.
  const measuredSecRef = useRef<number | null>(null)

  /* ── timer ─────────────────────────────────────────────── */
  const [, forceTick] = useState(0)
  useEffect(() => {
    if (!timerRunning) return
    const id = setInterval(() => forceTick((n) => n + 1), 500)
    return () => clearInterval(id)
  }, [timerRunning])

  /**
   * A fresh session begins on the prep page — free or timed, and the plan —
   * and the clock starts from there. A session already under way (back
   * from Minimize, or a reload) goes straight to the clock. The first-run
   * tour skips it: its steps expect the clock already running.
   */
  const freshRef = useRef(!timerRunning && !timerStartedAt && timerAccumulatedSec === 0)
  const [prepping, setPrepping] = useState(() => freshRef.current && !inTour && params.get('finish') !== '1')
  // The tutorial's plan tip shows on the prep page, and the Piece tip waits for the session.
  useEffect(() => {
    useTourStore.getState().setPrepping(prepping)
    return () => useTourStore.getState().setPrepping(false)
  }, [prepping])
  useEffect(() => {
    if (!freshRef.current) return
    // Nothing from an earlier session that never finished saving.
    useSessionPlan.getState().reset()
    usePieceTimer.getState().reset()
    if (!prepping) { startTimer(); haptic('start') }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function startFromPrep(r: PrepResult) {
    primeAudioContext() // inside the gesture
    useSessionPlan.getState().setUp({ mode: r.mode, goalMin: r.goalMin, steps: r.steps })
    const uid = profile?.uid ?? user?.uid
    // Edits made on the prep page are kept even if this session is discarded.
    if (r.keep && uid) void saveNextPlan(uid, r.keep).catch(() => {})
    // No piece picked yet: the clock starts on the one a widget asked for,
    // or the first piece the plan names.
    const planned = pieces.find((p) => p.id === params.get('piece'))?.id ?? r.steps.find((x) => x.source === 'piece' && x.ref && pieces.some((p) => p.id === x.ref))?.ref
    if (!pieceIdsRef.current.length && planned) { pieceIdsRef.current = [planned]; setPieceIds([planned]) }
    usePieceTimer.getState().begin(pieceIdsRef.current, 0)
    useCategoryTimer.getState().begin(category, 0)
    startTimer()
    haptic('start')
    setPrepping(false)
  }

  // The weekly league's practice ticket: asked for as the timer starts,
  // and again each minute until one arrives if the network was down. The
  // server credits this session no more minutes than really passed since
  // it — see api/_lib/ticket.js. Students only; nobody else has a league.
  const ticketRef = useRef<string | null>(null)
  const ticketAskingRef = useRef(false)
  const isStudent = profile?.role === 'student'
  useEffect(() => {
    if (!isStudent || prepping) return
    let stopped = false
    const fetchTicket = async () => {
      if (ticketRef.current || ticketAskingRef.current || stopped) return
      ticketAskingRef.current = true
      try { ticketRef.current = await requestTicket() } catch { /* offline: next minute */ }
      finally { ticketAskingRef.current = false }
    }
    void fetchTicket()
    const id = setInterval(fetchTicket, 60_000)
    return () => { stopped = true; clearInterval(id) }
  }, [isStudent, prepping])

  /* ── which category the clock is running in ───────────── */
  // Subscribed, so tapping a chip re-renders even while paused.
  const clock = useCategoryTimer()

  // A fresh session starts the category clock where the timer starts. A
  // resumed one — you left through the bar and came back — picks up the
  // category you were in rather than the default. The `elapsed > 0` test
  // is what tells them apart, and also discards a clock left over from a
  // session that never finished saving.
  useEffect(() => {
    const c = useCategoryTimer.getState()
    const elapsed = usePracticeStore.getState().elapsedSeconds()
    if (c.current && elapsed > 0) { setCategory(c.current); setCategoryChosen(true) }
    else c.begin(category, elapsed)
    const pt = usePieceTimer.getState()
    if (elapsed > 0 && pt.current.length) { pieceIdsRef.current = pt.current; setPieceIds(pt.current) }
    else if (elapsed === 0) pt.begin([], 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Moving on to another category: the time so far stays where it was spent. */
  function pickCategory(next: PracticeCategory) {
    useCategoryTimer.getState().switchTo(next, usePracticeStore.getState().elapsedSeconds())
    setCategory(next)
    setCategoryChosen(true)
  }

  /** "It was Scales" — the whole session, not just from here on. */
  function relabelSession(to: PracticeCategory) {
    useCategoryTimer.getState().relabelAll(to)
    setCategory(to)
    setCategoryChosen(true)
  }

  const elapsedSec = measuredSecRef.current ?? Math.floor(
    timerAccumulatedSec + (timerRunning && timerStartedAt ? (Date.now() - timerStartedAt) / 1000 : 0)
  )
  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0')
  const ss = String(elapsedSec % 60).padStart(2, '0')

  // Seconds per category so far, the live stretch included.
  const liveSecByCategory = clock.secondsAt(elapsedSec)
  // And per piece, for the minutes beside each one in the Piece menu.
  const pieceClock = usePieceTimer()
  const liveSecByPiece = pieceClock.secondsAt(elapsedSec)
  // As whole minutes summing to the clock: what an assignment bar adds while you play.
  const liveSplit: CategoryMinutes = apportion(liveSecByCategory, Math.floor(elapsedSec / 60))
  // And exactly as finish() will save it, for the "won't count" check.
  const savingSplit: CategoryMinutes = apportion(liveSecByCategory, Math.max(1, Math.round(elapsedSec / 60)))

  /* ── metronome ─────────────────────────────────────────── */
  // Starts at the tempo you last used, kept on your account so it follows
  // you between devices. Saved a moment after you stop changing it.
  const savedBpm = validBpm(profile?.metronomeBpm)
  const [bpm, setBpmState] = useState(() => savedBpm ?? 92)
  const bpmChosen = useRef(false)
  const setBpm = useCallback((next: number) => {
    bpmChosen.current = true
    setBpmState(next)
  }, [])
  // The profile can arrive after the page opens: take its tempo, unless
  // you have already picked one here.
  useEffect(() => {
    if (!bpmChosen.current && savedBpm !== null) setBpmState(savedBpm)
  }, [savedBpm])
  const unsavedBpm = useRef<{ uid: string; bpm: number } | null>(null)
  useEffect(() => {
    if (!bpmChosen.current) return
    const uid = profile?.uid
    if (!uid || bpm === savedBpm) return
    unsavedBpm.current = { uid, bpm }
    const t = setTimeout(() => saveBpm(unsavedBpm), 1200)
    return () => clearTimeout(t)
  }, [bpm, savedBpm, profile?.uid])
  // Leaving straight after changing it still keeps it.
  useEffect(() => () => saveBpm(unsavedBpm), [])
  const [metroOn, setMetroOn] = useState(false)
  const [beat, setBeat] = useState(-1)
  const metroRef = useRef<Metronome | null>(null)
  const tapRef = useRef(new TapTempo())

  if (metroRef.current === null) {
    metroRef.current = new Metronome({
      onBeat: (i) => {
        // Schedule the visual to land with the click rather than ahead of it.
        setTimeout(() => setBeat(i), 0)
      },
    })
  }

  useEffect(() => {
    const m = metroRef.current
    return () => m?.dispose()
  }, [])

  useEffect(() => {
    if (metroRef.current) metroRef.current.setBpm(bpm)
  }, [bpm])

  const toggleMetro = useCallback(() => {
    const m = metroRef.current
    if (!m) return
    m.prime() // synchronous, inside the gesture — required by Safari
    const now = m.toggle()
    setMetroOn(now)
    if (!now) setBeat(-1)
  }, [])

  const handleTap = useCallback(() => {
    const next = tapRef.current.tap()
    if (next) setBpm(next)
  }, [setBpm])

  /* ── tuner ─────────────────────────────────────────────── */
  const [reading, setReading] = useState<PitchReading | null>(null)
  const [micError, setMicError] = useState('')
  /** Set when the browser insists on processing the signal anyway. */
  const [micWarning, setMicWarning] = useState<string | null>(null)
  /** True while waiting for a freshly opened microphone to speak. */
  const [preparing, setPreparing] = useState(false)
  const streamRef = useRef<MediaStream | null>(null)
  const tunerRafRef = useRef<number | null>(null)
  // The tuner borrows the app's single context (lib/audio/engine) instead
  // of building its own. It used to create one per open and close it on
  // exit — which, now that the context is shared, would silence the
  // metronome and the reward chime along with it. Only the analyser graph
  // is torn down here; the context outlives this page.
  const tunerNodesRef = useRef<{ src: MediaStreamAudioSourceNode; analyser: AnalyserNode } | null>(null)

  const stopTuner = useCallback(() => {
    if (isNativeApp) void stopNativeTuner()
    if (tunerRafRef.current !== null) cancelAnimationFrame(tunerRafRef.current)
    tunerRafRef.current = null
    setReading(null)
    if (tunerNodesRef.current) {
      try { tunerNodesRef.current.src.disconnect() } catch { /* already gone */ }
      try { tunerNodesRef.current.analyser.disconnect() } catch { /* already gone */ }
      tunerNodesRef.current = null
    }
  }, [])

  const startTuner = useCallback(async () => {
    setMicError('')
    // In the app the take has the microphone; the tuner would take it away.
    if (nativeTakeRef.current) {
      setMicError('Stop recording to use the tuner.')
      return
    }
    try {
      // A click would be detected as a pitch — you can't tune against one.
      if (metroRef.current?.running) {
        metroRef.current.stop()
        setMetroOn(false)
        setBeat(-1)
      }
      // Guard against a stray double-open leaving two analysers attached.
      stopTuner()

      // The app listens natively, on its own audio session (lib/audio/nativeTuner).
      if (isNativeApp) {
        try {
          await startNativeTuner((f) => setReading(f ? toNote(f) : null))
        } catch (e) {
          setMicError(e instanceof Error && e.message.includes('Settings') ? e.message : 'Microphone access is needed for the tuner.')
        }
        return
      }

      const stream = await openMic(streamRef.current)
      streamRef.current = stream
      setMicWarning(micProcessingWarning(stream))

      const ctx = unlock()
      if (!ctx) {
        setMicError('Audio is unavailable in this browser right now.')
        return
      }
      const src = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 4096
      src.connect(analyser)
      // Safari (and so the iPhone app) only runs audio that reaches the
      // speakers: through a silent gain, so the analyser is actually fed.
      const mute = ctx.createGain()
      mute.gain.value = 0
      analyser.connect(mute)
      mute.connect(ctx.destination)
      tunerNodesRef.current = { src, analyser }
      // Opening the mic can suspend the context on a phone; wake it.
      if (ctx.state !== 'running') await ctx.resume().catch(() => {})

      const buf = new Float32Array(analyser.fftSize)
      const loop = () => {
        // A previous loop can still have one frame in flight when the tuner
        // is closed and reopened; bail if these nodes are no longer current.
        if (tunerNodesRef.current?.analyser !== analyser) return
        analyser.getFloatTimeDomainData(buf)
        const f = detectPitch(buf, ctx.sampleRate)
        setReading(f ? toNote(f) : null)
        tunerRafRef.current = requestAnimationFrame(loop)
      }
      loop()
    } catch {
      setMicError('Microphone access is needed for the tuner.')
    }
  }, [stopTuner])

  /* ── recorder ──────────────────────────────────────────── */
  const [recording, setRecording] = useState(false)
  const [recSeconds, setRecSeconds] = useState(0)
  const [clips, setClips] = useState<Clip[]>([])
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  // Wall-clock start time, not React state — `rec.onstop` is a closure fixed
  // at record-start, so if it read `recSeconds` there it would always see 0
  // (every clip's stored duration was silently wrong before this).
  const recordStartRef = useRef<number | null>(null)
  // Mirrors `clips` synchronously. `onSubmit`/`finish` are plain closures
  // fixed at render time — after an `await`, re-reading the `clips` state
  // variable there still returns the array from that render, never a clip
  // added later by `onstop`. Uploads must read this ref, not the state.
  const clipsRef = useRef<Clip[]>([])
  // Resolved by `onstop`, so `stopRecording()` can be awaited — without this,
  // a recording stopped as part of hitting Finish raced the upload: `onstop`
  // hadn't run yet, so that take was silently dropped from the upload.
  const stopResolversRef = useRef<(() => void)[]>([])

  function setClipsBoth(updater: (prev: Clip[]) => Clip[]) {
    clipsRef.current = updater(clipsRef.current)
    setClips(clipsRef.current)
  }

  useEffect(() => {
    if (!recording) return
    // From the start time, not by counting ticks: with the phone locked
    // the page sleeps while the (native) recording carries on.
    const id = setInterval(() => {
      const t = recordStartRef.current
      if (t) setRecSeconds(Math.max(0, Math.round((Date.now() - t) / 1000)))
    }, 1000)
    return () => clearInterval(id)
  }, [recording])

  /** A finished take: listed, measured, and saved to the device at once. */
  const addClip = useCallback((blob: Blob, seconds: number, ext: string, mimeType?: string) => {
    const id = `clip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    setClipsBoth((prev) => [...prev, { id, url: URL.createObjectURL(blob), blob, seconds, ext, mimeType }])

    // Measured, not judged by ear. "The start is dead" and "it sounds
    // fine now" are both unfalsifiable; a number says whether any of
    // this worked, and which encoder produced it.
    const measureCtx = peek()
    if (measureCtx) {
      void leadingSilenceSeconds(blob, measureCtx).then((lead) => {
        if (lead === null) return
        console.info('[take] leading silence %ss · %s', lead.toFixed(2), mimeType)
        setClipsBoth((prev) => prev.map((c) => (c.id === id ? { ...c, leadIn: lead } : c)))
      })
    }

    // Straight to disk. Until the upload lands this is the only copy
    // that survives the tab closing.
    // Piece, notes and date are only settled when the session is
    // saved, so they are filled in then. This write exists purely so
    // the audio itself survives the tab closing.
    const uid = profile?.uid ?? user?.uid
    if (uid) {
      void putClip({
        id, blob, seconds, ext,
        sessionId: null,
        date: format(new Date(), 'yyyy-MM-dd'),
        pieceName: 'Practice session',
        userId: uid,
        createdAt: Date.now(),
      })
    }
  }, [profile?.uid, user?.uid])

  // In the app the take is recorded natively: it carries on with the
  // phone locked, and the microphone is asked for as Femata.
  const nativeTakeRef = useRef(false)

  const startRecording = useCallback(async () => {
    setMicError('')
    if (isNativeApp) {
      // The web view's microphone (left open by the tuner) would compete
      // with the recorder for the mic, and iOS lets only one have it.
      stopTuner()
      streamRef.current?.getTracks().forEach((t) => t.stop())
      streamRef.current = null
      try {
        await startNativeRecording()
        nativeTakeRef.current = true
        recordStartRef.current = Date.now()
        setRecording(true)
      } catch (e) {
        setMicError(e instanceof Error && e.message.includes('Settings') ? e.message : 'Microphone access is needed to record.')
      }
      return
    }
    try {
      const stream = await openMic(streamRef.current)
      streamRef.current = stream
      setMicWarning(micProcessingWarning(stream))

      /**
       * Wait for the microphone to actually produce audio.
       *
       * getUserMedia resolves when the track exists, not when the device
       * is delivering — an interface still negotiating, a Bluetooth
       * headset switching to its telephony profile. Recording into that
       * window records the silence.
       *
       * A fixed warm-up was tried first and was wrong in both directions:
       * too short for a slow device, pure delay for a ready one. This
       * returns the moment a non-zero sample arrives, which is usually at
       * once, and gives up after a beat so a silent room still records.
       */
      const prepCtx = unlock()
      if (prepCtx) {
        setPreparing(true)
        await waitForSignal(stream, prepCtx)
        setPreparing(false)
      }

      chunksRef.current = []
      // Explicit format and bitrate: the default was measured at 129 kbps,
      // which is 29 MB for a half-hour take and the real reason finishing a
      // session felt like it hung.
      const fmt = pickRecorderFormat()
      const rec = new MediaRecorder(stream, recorderOptions(fmt))
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data) }
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' })
        const startedAt = recordStartRef.current
        const seconds = startedAt ? Math.max(1, Math.round((Date.now() - startedAt) / 1000)) : 0
        addClip(blob, seconds, fmt.ext, rec.mimeType || undefined)
        recordStartRef.current = null
        setRecSeconds(0)
        const resolvers = stopResolversRef.current
        stopResolversRef.current = []
        resolvers.forEach((r) => r())
      }
      recorderRef.current = rec
      recordStartRef.current = Date.now()
      rec.start()
      setRecording(true)
    } catch {
      setPreparing(false)
      setMicError('Microphone access is needed to record.')
    }
  }, [addClip])

  /** Resolves only once `onstop` has actually run and the clip is in `clipsRef`. */
  const stopRecording = useCallback((): Promise<void> => {
    const rec = recorderRef.current
    setRecording(false)
    if (nativeTakeRef.current) {
      nativeTakeRef.current = false
      return stopNativeRecording()
        .then(({ blob, seconds }) => addClip(blob, seconds, 'mp4', 'audio/mp4'))
        .catch(() => setMicError('The recording could not be saved.'))
        .finally(() => { recordStartRef.current = null; setRecSeconds(0) })
    }
    if (!rec || rec.state === 'inactive') return Promise.resolve()
    return new Promise((resolve) => {
      stopResolversRef.current.push(resolve)
      rec.stop()
    })
  }, [])

  // The iPhone app closes the audio context in the background (engine.ts):
  // a tuner left open comes back on a fresh one when the app does.
  useEffect(() => {
    const back = () => {
      // The app's tuner is native and would keep the microphone on in the
      // background: it rests while the app is away and resumes on return.
      if (isNativeApp) {
        if (!listeningRef.current) return
        if (document.hidden) stopTuner()
        else void startTuner()
        return
      }
      if (document.hidden) return
      const n = tunerNodesRef.current
      if (n && n.src.context.state === 'closed') { stopTuner(); void startTuner() }
    }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [stopTuner, startTuner])

  // Release the mic, the tuner's audio context, and any object URLs on unmount.
  useEffect(() => {
    return () => {
      if (isNativeApp) void stopNativeTuner()
      if (tunerRafRef.current !== null) cancelAnimationFrame(tunerRafRef.current)
      // The shared context is deliberately not closed here.
      streamRef.current?.getTracks().forEach((t) => t.stop())
      // clipsRef, not `clips` — this effect has no deps, so the state
      // variable here is forever the empty array from the first render
      // and every clip's object URL leaked.
      clipsRef.current.forEach((c) => URL.revokeObjectURL(c.url))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Escape backs out of the question, same as "Keep practicing".
  useEffect(() => {
    if (!askingConfidence) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') cancelFinish() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askingConfidence])

  /* ── tools ─────────────────────────────────────────────── */
  /**
   * Any number of tools can be open. Closing one stops what it was doing.
   * The tuner listens only while nothing else is making or taking sound:
   * it rests while the metronome plays (a click reads as a pitch) and while
   * a take is recording (iOS lets one thing have the microphone).
   */
  function toggleTool(id: ToolId) {
    const opening = !useSessionPlan.getState().tools.includes(id)
    haptic('select')
    if (!opening) {
      if (id === 'metronome' && metroRef.current?.running) { metroRef.current.stop(); setMetroOn(false); setBeat(-1) }
      if (id === 'recordings' && recording) void stopRecording()
    } else if (id === 'tuner' && metroRef.current?.running) {
      // As before: opening the tuner stops the click.
      metroRef.current.stop(); setMetroOn(false); setBeat(-1)
    }
    useSessionPlan.getState().toggleTool(id)
  }
  const tunerOpen = tools.includes('tuner')
  const shouldListen = tunerOpen && !metroOn && !recording && !askingConfidence && !prepping
  const listeningRef = useRef(false)
  useEffect(() => {
    if (shouldListen === listeningRef.current) return
    listeningRef.current = shouldListen
    if (shouldListen) void startTuner()
    else stopTuner()
  }, [shouldListen, startTuner, stopTuner])

  /**
   * Scoped daily assignments this session is about to not count toward.
   *
   * A session logged under the wrong category simply never appears in the
   * assignment's squares, with nothing anywhere to explain the gap — the
   * student concludes the feature is broken, and the teacher concludes
   * they did not practice. Catching it at the one moment the category is
   * still editable turns a silent failure into a question.
   */
  const { open: openAssignments } = useAssignments()
  const missed = useMemo(
    () => openAssignments
      .filter((x) => isDaily(x.assignment) && awaitingStudent(x.assignment) && x.assignment.category)
      .filter((x) => !sessionCounts(x.assignment, {
        category, categoryMinutes: savingSplit,
        // Only which pieces matters here, not how the minutes divide.
        pieceName: pieceIds[0],
        pieceMinutes: pieceIds.length > 1 ? Object.fromEntries(pieceIds.map((id) => [id, 1])) : undefined,
      }))
      .map((x) => x.assignment),
    [openAssignments, category, pieceIds, savingSplit]
  )

  /* ── finish ────────────────────────────────────────────── */

  /**
   * First beat of Finish. Everything that must happen at the moment the
   * player stops playing happens here — above all stopping the clock, so
   * that time spent deciding how the session went is not counted as
   * practice.
   */
  function beginFinish() {
    primeAudioContext() // synchronous, inside the gesture
    haptic('tap')
    if (!(profile?.uid ?? user?.uid)) return

    // Already answered on a previous attempt that failed to save — asking
    // the same question twice for one session is worse than not asking.
    if (answeredRef.current !== null) {
      void finish(answeredRef.current)
      return
    }

    // Everything that makes noise or captures audio stops here, not after
    // the question — otherwise the mic keeps recording while the player
    // decides how it went, and that silence lands in the take.
    metroRef.current?.stop()
    setMetroOn(false)
    if (recording) void stopRecording()
    stopTuner()

    if (measuredSecRef.current === null) measuredSecRef.current = stopTimer()
    askingRef.current = true
    letTapsThrough(false) // reopened mid-fade, it is the same sheet
    setAskingConfidence(true)
  }

  /** Tapped Finish by mistake — give the session back, clock intact. */
  function cancelFinish() {
    if (!askingRef.current) return
    askingRef.current = false
    letTapsThrough(true)
    setAskingConfidence(false)
    // Back to "tap Finish" if the tour was waiting on this one.
    if (useTourStore.getState().sub === 'saving') useTourStore.getState().setSub('finish')
    const banked = measuredSecRef.current
    measuredSecRef.current = null
    if (banked !== null) {
      usePracticeStore.setState({ timerAccumulatedSec: banked })
      startTimer()
    }
  }

  /** Set for the whole of a save attempt, so a second tap cannot start one. */
  const savingRef = useRef(false)

  async function finish(confidenceRating: number) {
    // A ref, not the `saving` state: state updates are asynchronous and the
    // exit animation keeps the confidence buttons in the DOM and clickable
    // for a moment after they are dismissed, so two quick taps would both
    // get past a state check and write two sessions.
    if (savingRef.current) return
    savingRef.current = true

    answeredRef.current = confidenceRating
    primeAudioContext() // this tap is a gesture too — Safari needs it here
    askingRef.current = false
    letTapsThrough(true)
    setAskingConfidence(false)

    const uid = profile?.uid ?? user?.uid
    if (!uid) { savingRef.current = false; return }

    metroRef.current?.stop()
    setMetroOn(false)
    // Awaited: onstop fires asynchronously, and without waiting here the
    // clip stopped by this same Finish tap wasn't in clipsRef yet when
    // uploadClips ran, so it was silently dropped from the upload.
    if (recording) await stopRecording()
    stopTuner()

    if (measuredSecRef.current === null) measuredSecRef.current = stopTimer()
    const minutes = Math.max(1, Math.round(measuredSecRef.current / 60))
    const sessionsBefore = sessions
    const date = format(new Date(), 'yyyy-MM-dd')
    const plan = useSessionPlan.getState()

    // Whole minutes per category, summing exactly to the session.
    const split = apportion(useCategoryTimer.getState().secondsAt(measuredSecRef.current), minutes)
    const payload = {
      date,
      durationMinutes: minutes,
      ...categoryFields(split, category),
      ...pieceFieldsTimed(usePieceTimer.getState().secondsAt(measuredSecRef.current), minutes),
      difficultyRating: 3,
      confidenceRating,
      notes: thoughts.trim() || undefined,
      // For the weekly league, which counts only timer sessions. Frozen
      // once written (see the rules).
      source: 'timer' as const,
      timedMinutes: minutes,
      ticket: ticketRef.current ?? undefined,
      // Renamed, and the plan as it stood: both private to the student.
      title: plan.title ?? undefined,
      plan: plan.steps.length ? { items: plan.steps.map((x) => ({ text: x.text, done: x.done })) } : undefined,
    }

    setSaving(true)
    let id: string
    try {
      id = await addPracticeSession(uid, payload)
    } catch {
      setSaveError('Could not save the session. Check your connection and try again.')
      setSaving(false)
      savingRef.current = false   // a failed attempt may be retried
      return
    }

    measuredSecRef.current = null // the row exists; the length is safe now
    const newSession = { id, userId: uid, createdAt: new Date().toISOString(), ...payload } as PracticeSession
    addSession(newSession as never)
    // Held for the share card, which is offered on the celebration. The
    // store has it too, but reading it back by id would race the
    // subscription that is about to deliver the same row.
    setJustSaved(newSession)

    // Piece totals are derived from the session log — nothing to increment.

    // Hand the takes their session and let them go up in the background.
    // This used to be awaited, which is why finishing a session with a
    // recording felt broken: the row above was already written, but the
    // page sat on "Saving…" until tens of megabytes had transferred.
    // Dropped first, so a discarded take is gone from the queue whether
    // or not the upload that follows ever runs.
    const dropped = [...discardedRef.current]
    for (const id of dropped) {
      try { await deleteClip(id) } catch { /* already gone; nothing to undo */ }
    }

    const clipIds = clipsRef.current
      .map((c) => c.id)
      .filter((id) => !discardedRef.current.has(id))
    if (clipIds.length) {
      const pieceTitle = pickedTitles || 'Practice session'
      await assignSession(clipIds, id, {
        date,
        pieceName: pieceTitle,
        notes: thoughts.trim() || undefined,
        category: payload.category,
      })
      void useUploadStore.getState().drain(uid)
    }

    const earned = computeSessionReward({
      sessionsBefore,
      newSession,
      dailyGoalMinutes: Math.round((profile?.weeklyGoalMinutes ?? 300) / 7),
      plan: planOf(useAuthStore.getState().profile ?? profile),
    })

    // Friends' feed: this session as they will see it. Fire and forget —
    // saving never waits on it, and a failure here is not a failed save.
    const friends = useFriendsStore.getState()
    if (FRIENDS_ON && FEED_ON && friends.friendships.length && friends.prefs.showPractice) {
      void writeCard(uid, id, {
        date,
        minutes,
        pieces: friends.prefs.showPieces ? pieceIds.map((p) => pieces.find((x) => x.id === p)?.title).filter((t): t is string => !!t) : [],
        categories: Object.entries(split).sort(([, a], [, b]) => b - a).map(([c]) => c),
        streak: earned.streakAfter,
      }).catch(() => {})
    }

    // The plan moves on: steps left unticked wait for "Add them?" next
    // time (with any still undecided from before), and what comes next is
    // asked after the celebration.
    const unticked: PlanItem[] = plan.steps.filter((x) => !x.done).map(({ id, text, source, ref }) => ({ id, text, source, ...(ref ? { ref } : {}) }))
    const leftover = [...unticked, ...(nextPlan?.leftover ?? []).filter((l) => !unticked.some((u) => u.text === l.text))].slice(0, 20)
    if (plan.steps.length) void saveNextPlan(uid, { items: [], leftover }).catch(() => {})
    setAfter({
      pieces: plan.newPieces,
      done: plan.steps.filter((x) => x.done).length,
      total: plan.steps.length,
      leftover: plan.steps.length ? leftover : (nextPlan?.leftover ?? []),
    })

    setSaving(false)
    resetTimer()
    useCategoryTimer.getState().reset()
    usePieceTimer.getState().reset()
    useSessionPlan.getState().reset()
    // The gesture that started all this is long gone by now — several
    // awaits back — so the context must already be running. It is, because
    // beginFinish() and this handler both unlocked it at tap time, and
    // every gesture in the app re-unlocks. If it somehow is not, the chime
    // no-ops rather than scheduling notes onto a stopped clock, which is
    // how the sound used to vanish with nothing reported.
    playSessionChime(profile?.instrument as InstrumentType | undefined, minutes)
    // Today lit by this session, and today's goal crossed by it (not one
    // already reached earlier today): each gets its own screen first.
    const goal = Math.round((profile?.weeklyGoalMinutes ?? 300) / 7)
    setGoalMinutes(goal)
    setIntro([
      ...((earned.streakState === 'started' || earned.streakState === 'extended') ? ['streak' as const] : []),
      // Always the streak first, then a badge this session won.
      'badge' as const,
      ...(earned.hitDailyGoal && earned.minutesToday - earned.minutes < goal ? ['goal' as const] : []),
    ])
    setReward(earned)
    // The Dynamic Island celebrates the saved minutes, then goes.
    liveDone(minutes)
    // The league's part of the celebration: your new XP, and the climb if
    // this session moved you. Arrives a moment after the rest.
    if (isStudent && !profile?.leagueOptOut) {
      void useLeagueStore.getState().sync().then((r) => {
        if (r?.roomId) setLeague({ result: r, climb: useLeagueStore.getState().takeClimb() })
      })
    }
    // The tour's first session is in: the next step waits on Today, once
    // the celebration has had its moment.
    if (inTour) { setTour('streak'); useTourStore.getState().setSub(null) }
  }

  // Every piece you might play: the ones you're learning first, then the mastered ones.
  const activePieces = useMemo(() => [
    ...pieces.filter((p) => p.status === 'active'),
    ...pieces.filter((p) => p.status === 'mastered'),
  ], [pieces])
  const pickedTitles = pieceIds
    .map((id) => pieces.find((p) => p.id === id)?.title)
    .filter(Boolean)
    .join(' + ')
  // The piece's name for the Dynamic Island and Lock Screen.
  useEffect(() => { setLivePiece(pickedTitles) }, [pickedTitles])
  // Finish pressed on the Live Activity: go straight to finishing.
  const finishAsked = useRef(false)
  useEffect(() => {
    if (finishAsked.current || params.get('finish') !== '1') return
    const t = usePracticeStore.getState()
    if (!t.timerRunning && t.timerAccumulatedSec === 0) return
    finishAsked.current = true
    beginFinish()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])

  /* ── the session's name, the goal chime, the layout ───── */
  // "Sat, Dec 6", and "(2)" for a second session the same day.
  const sessionsToday = useMemo(() => sessions.filter((x) => x.date.slice(0, 10) === todayISO).length, [sessions, todayISO])
  const defaultTitle = `${format(new Date(), 'EEE, MMM d')}${sessionsToday > 0 ? ` (${sessionsToday + 1})` : ''}`
  const [renaming, setRenaming] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')

  // Timed practice: at the goal, a chime and a buzz, once — then it carries on as overtime.
  useEffect(() => {
    if (prepping || sp.mode !== 'timed' || sp.rung || !timerRunning || sp.goalMin <= 0) return
    if (elapsedSec < sp.goalMin * 60) return
    useSessionPlan.getState().ring()
    playSessionChime(profile?.instrument as InstrumentType | undefined, sp.goalMin)
    haptic('success')
    try { navigator.vibrate?.([250, 120, 250]) } catch { /* no vibration */ }
  }, [elapsedSec, prepping, sp.mode, sp.rung, sp.goalMin, timerRunning, profile?.instrument])

  /** Where Femata was patted: the fan opens around it. */
  const [fan, setFan] = useState<{ x: number; y: number } | null>(null)

  // How much room the clock gets: smaller as the bigger tools open. The
  // small timer and counter ride above Finish and take none.
  const big = (['metronome', 'tuner', 'recordings', 'notes'] as ToolId[]).filter((t) => tools.includes(t)).length
  const hasPlan = sp.steps.length > 0
  const fit = typeof window !== 'undefined' ? Math.max(0.74, Math.min(1, window.innerHeight / 844)) : 1
  // iPad and Mac: the tools sit in their own column, so the clock keeps its size.
  const wide = useWide()
  const clockBig = wide ? 0 : big
  const ringSize = Math.round((clockBig === 0 ? (hasPlan ? 232 : 270) : clockBig === 1 ? (hasPlan ? 176 : 214) : 150) * fit)
  const compact = !wide && big >= 3

  // Wide screens have room for recordings and notes from the start.
  const openedWide = useRef(false)
  useEffect(() => {
    if (!wide || prepping || openedWide.current) return
    openedWide.current = true
    const plan = useSessionPlan.getState()
    for (const t of ['recordings', 'notes'] as ToolId[]) if (!plan.tools.includes(t)) plan.toggleTool(t)
  }, [wide, prepping])

  // A keyboard (Mac, or an iPad with one): Space pauses, R records, M plays the metronome.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = (e) => {
    if (prepping || askingConfidence || renaming || e.metaKey || e.ctrlKey || e.altKey) return
    const el = e.target as HTMLElement | null
    if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName))) return
    if (e.code === 'Space') {
      e.preventDefault()
      if (timerRunning) { pauseTimer(); haptic('pause') } else { startTimer(); haptic('start') }
    } else if (e.key === 'r' || e.key === 'R') {
      if (preparing) return
      if (!tools.includes('recordings')) toggleTool('recordings')
      void (recording ? stopRecording() : startRecording())
    } else if (e.key === 'm' || e.key === 'M') {
      if (!tools.includes('metronome')) toggleTool('metronome')
      toggleMetro()
    }
  }
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e)
    document.addEventListener('keydown', on)
    return () => document.removeEventListener('keydown', on)
  }, [])

  function discard() {
    resetTimer()
    useCategoryTimer.getState().reset()
    usePieceTimer.getState().reset()
    useSessionPlan.getState().reset()
    navigate('/student/practice')
  }

  function leaveAfterSave() {
    const tour = useAuthStore.getState().profile?.onboarding?.tour
    if (!tour || tour === 'done') {
      if (FRIENDS_ON && afterStep === null && useFriendsStore.getState().friendships.length) {
        setMinutesBefore(reward ? reward.minutesToday - reward.minutes : 0)
        setReward(null); setSharing(null); setAfterStep('friends'); return
      }
      const pending = (after?.pieces ?? []).filter((id) => pieces.some((p) => p.id === id))
      if (pending.length && (afterStep === null || afterStep === 'friends')) { setReward(null); setSharing(null); setAfterPiece(0); setAfterStep('pieces'); return }
      if (afterStep !== 'plan' && (profile?.uid ?? user?.uid)) { setReward(null); setSharing(null); setAfterStep('plan'); return }
    }
    navigate(tour === 'streak' ? '/student' : '/student/practice')
  }

  const panel = 'shrink-0 rounded-[var(--clay-r-md)] px-3.5 py-3'
  const panelStyle: React.CSSProperties = { background: 'var(--clay-surface)', boxShadow: 'inset 0 0 0 1px var(--clay-line)' }
  const PanelHead = ({ id, title, children }: { id: ToolId; title: string; children?: React.ReactNode }) => (
    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--clay-dim)' }}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={TOOL_ICONS[id]} /></svg>
      {title}
      {children}
      <button type="button" onClick={() => toggleTool(id)} aria-label={`Close ${title.toLowerCase()}`} className="ml-auto grid h-7 w-7 place-items-center rounded-full">
        <X size={14} />
      </button>
    </div>
  )

  /* ── render ────────────────────────────────────────────── */
  if (prepping) {
    return (
      <PrepScreen
        // Opens again with the saved plan once it arrives (after a cold start).
        key={planLoaded ? 'plan' : 'wait'}
        dateLabel={defaultTitle}
        planned={nextPlan?.items ?? []}
        leftover={nextPlan?.leftover ?? []}
        suggestMin={Math.max(0, todayGoal.min - Math.round(todayGoal.done))}
        onBack={() => navigate(-1)}
        onStart={startFromPrep}
      />
    )
  }

  return (
    <motion.div
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 30 }}
      // One screen: the title, the plan, the clock, the pickers and the open
      // tools, with Finish fixed at the bottom and Femata beside it.
      className="fixed inset-0 z-50 flex flex-col"
      style={{ background: 'var(--clay-page)', fontFamily: 'var(--clay-font)', color: 'var(--clay-ink)', paddingTop: 'env(safe-area-inset-top)' }}
    >
      {/* Femata: a pat opens the tools (no talking on this page). Drag it anywhere. */}
      <FemataBuddy mood={timerRunning ? 'focused' : 'sleepy'} spot="session3" size={64} coach="session-tools"
        bottom="calc(81px + env(safe-area-inset-bottom))"
        onPat={(at) => setFan((f) => (f ? null : at))}
        onPick={() => setFan(null)} />
      {fan && <ToolFan cx={fan.x} cy={fan.y} open={tools} onToggle={toggleTool} onClose={() => setFan(null)} />}

      {/* iPad and Mac: two columns — the clock and what you're playing on
          the left, the open tools on the right. */}
      <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col px-[18px] pt-3 lg:grid lg:max-w-5xl lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:grid-rows-[auto_auto_minmax(0,1fr)] lg:gap-x-8 lg:px-8">
        {/* header */}
        <div className="flex items-center justify-between gap-3 lg:col-span-2">
          {inTour ? <span className="h-10 w-10 shrink-0" aria-hidden /> : (
          <button
            onClick={() => navigate('/student/practice')}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90"
            style={{ ...surface, borderRadius: 999 }}
            aria-label="Minimize session — the timer keeps running"
            title="Minimize — timer keeps running"
          >
            <Minus size={18} />
          </button>
          )}
          {renaming ? (
            <input
              autoFocus value={titleDraft} maxLength={60} aria-label="Name this session"
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={() => { sp.setTitle(titleDraft === defaultTitle ? null : titleDraft); setRenaming(false) }}
              onKeyDown={(e) => { if (enterKey(e)) (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setRenaming(false) }}
              className="min-w-0 flex-1 bg-transparent text-center text-[19px] font-medium outline-none"
              style={{ borderBottom: '2px solid var(--clay-accent)', color: 'var(--clay-ink)' }}
            />
          ) : (
            <button type="button" onClick={() => { setTitleDraft(sp.title ?? defaultTitle); setRenaming(true) }} aria-label="Rename this session"
              className="flex min-w-0 flex-1 items-center justify-center gap-1.5 text-[19px] font-medium">
              <span className="truncate">{sp.title ?? defaultTitle}</span>
              <Pencil size={14} className="shrink-0" style={{ color: 'var(--clay-faint)' }} />
            </button>
          )}
          {inTour ? <span className="h-10 w-10 shrink-0" aria-hidden /> : (
          <button
            onClick={discard}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90"
            style={{ ...surface, borderRadius: 999, color: 'var(--clay-dim)' }}
            aria-label="Discard session"
            title="Discard session"
          >
            <X size={18} />
          </button>
          )}
        </div>

        <div className="lg:col-start-1"><PlanList steps={sp.steps} folded={!wide && big >= 2} onToggle={sp.toggleStep} onEdit={sp.editSteps} /></div>

        {/* the clock, and below it what you're playing; centered while no tool is open */}
        <div className={`${clockBig === 0 ? 'flex flex-1 flex-col justify-center pb-6' : 'mt-3'} lg:col-start-1 lg:row-start-3`}>
          <SessionClock
            elapsedSec={elapsedSec} mode={sp.mode} goalMin={sp.goalMin} running={timerRunning}
            size={ringSize} compact={compact}
            onToggle={() => { if (timerRunning) { pauseTimer(); haptic('pause') } else { startTimer(); haptic('start') } }}
          />
          <div className={compact ? 'mt-2.5' : 'mt-4'}>
            <Pickers
              pieces={activePieces}
              pieceIds={pieceIds}
              onPieces={pickPieces}
              onAddPiece={createPiece}
              category={categoryChosen ? category : null}
              onCategory={pickCategory}
              categories={CATEGORIES}
              minutesIn={(c) => Math.floor((liveSecByCategory[c] ?? 0) / 60)}
              pieceMinutes={(id) => Math.floor((liveSecByPiece[id] ?? 0) / 60)}
            />
          </div>
          {/* Today's assignment target, counting the session in progress. */}
          <div className="mt-3">
            <DailyToday liveMinutes={Math.floor(elapsedSec / 60)} liveByCategory={liveSplit} liveByPiece={Object.fromEntries(Object.entries(liveSecByPiece).map(([id, sec]) => [id, Math.floor(sec / 60)]))} compact />
          </div>
          <p className="mt-4 hidden justify-center gap-4 text-[12px] lg:pointer-fine:flex" style={{ color: 'var(--clay-dim)' }}>
            {[['Space', 'pause'], ['R', 'record'], ['M', 'metronome']].map(([k, what]) => (
              <span key={k}><kbd className="rounded-md px-1.5 py-0.5 font-sans text-[11px] font-semibold" style={{ background: 'var(--clay-bg-deep)', color: 'var(--clay-ink)' }}>{k}</kbd> {what}</span>
            ))}
          </p>
        </div>

        {/* the open tools */}
        {big > 0 && (
        <div className="relative mt-1 min-h-0 flex-1 lg:col-start-2 lg:row-span-2 lg:row-start-2 lg:mt-3">
          <div className="flex h-full flex-col gap-2.5 overflow-y-auto pb-2">
            {tools.includes('metronome') && (
              <div className={panel} style={panelStyle}>
                <PanelHead id="metronome" title="Metronome">
                  <span className="ml-2 flex gap-1" aria-hidden>
                    {Array.from({ length: 4 }).map((_, i) => (
                      <span key={i} className="block h-[9px] w-[9px] rounded-full" style={{ background: beat === i ? 'var(--clay-accent)' : 'var(--clay-line)' }} />
                    ))}
                  </span>
                </PanelHead>
                <div className="mt-1 flex items-center gap-2">
                  <motion.button type="button" whileTap={{ scale: 0.92 }} onClick={toggleMetro} aria-label={metroOn ? 'Stop the metronome' : 'Start the metronome'}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: metroOn ? 'var(--clay-accent-ink)' : 'var(--clay-accent)' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>{metroOn ? <rect x="6" y="6" width="12" height="12" rx="2" fill="#fff" /> : <path d="M8 5v14l11-7z" fill="#fff" />}</svg>
                  </motion.button>
                  <button type="button" aria-label="Slower" onClick={() => setBpm(Math.max(30, bpm - 1))} className="h-[34px] w-[34px] shrink-0 rounded-full text-[20px] font-semibold" style={{ background: 'var(--clay-bg-deep)' }}>−</button>
                  <div className="flex min-w-[70px] flex-col items-center">
                    <span className="text-[26px] font-semibold leading-none tabular-nums">{bpm}</span>
                    <span className="text-[11px] font-medium" style={{ color: 'var(--clay-dim)' }}>{tempoName(bpm)}</span>
                  </div>
                  <button type="button" aria-label="Faster" onClick={() => setBpm(Math.min(240, bpm + 1))} className="h-[34px] w-[34px] shrink-0 rounded-full text-[20px] font-semibold" style={{ background: 'var(--clay-bg-deep)' }}>+</button>
                  <motion.button type="button" whileTap={{ scale: 0.92 }} onClick={handleTap} aria-label="Tap the beat to set the tempo"
                    className="ml-auto h-11 shrink-0 rounded-full px-4 text-[14px] font-semibold" style={{ background: 'var(--clay-accent-soft)', color: 'var(--clay-accent-ink)' }}>
                    TAP
                  </motion.button>
                </div>
                {!compact && (
                  <input type="range" min={30} max={240} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} aria-label="Tempo"
                    className="clay-range clay-range-thin mb-1.5 mt-4 block w-full" style={{ '--p': `${((bpm - 30) / 210) * 100}%` } as React.CSSProperties} />
                )}
              </div>
            )}

            {tunerOpen && (
              <div className={panel} style={panelStyle}>
                <PanelHead id="tuner" title="Tuner" />
                {micError && !recording ? (
                  <p className="py-2 text-[13px]" style={{ color: 'var(--clay-danger)' }}>{micError}</p>
                ) : (
                  <div className={`flex items-center gap-3.5 ${compact ? '' : 'mt-1.5'}`}>
                    <div className="flex min-w-[62px] items-baseline gap-0.5">
                      <span className="font-semibold leading-none" style={{ fontSize: compact ? 34 : 46 }}>{reading ? reading.note : '—'}</span>
                      {reading && <span className="text-[16px] font-medium" style={{ color: 'var(--clay-dim)' }}>{reading.octave}</span>}
                    </div>
                    <div className="flex-1">
                      <div className="relative h-[26px]">
                        <div className="absolute left-0 right-0 top-3 h-[3px] rounded" style={{ background: 'var(--clay-line)' }} />
                        <div className="absolute left-1/2 top-0.5 h-[22px] w-0.5" style={{ background: 'var(--clay-faint)' }} />
                        {/* A full-width track slid with transform: x in % is of the track. */}
                        <motion.div className="pointer-events-none absolute inset-x-0 top-1 h-[18px]"
                          animate={{ x: `${reading ? Math.max(-50, Math.min(50, reading.cents)) : 0}%` }}
                          transition={{ type: 'spring', stiffness: 220, damping: 22 }}>
                          <div className="absolute left-1/2 h-[18px] w-[18px] rounded-full"
                            style={{ marginLeft: -9, background: reading && Math.abs(reading.cents) <= 5 ? 'var(--clay-success-fg)' : 'var(--clay-accent)', opacity: reading ? 1 : 0.3 }} />
                        </motion.div>
                      </div>
                      <p className="text-center text-[11px] font-medium" style={{ color: 'var(--clay-dim)' }}>
                        {recording ? 'Paused while recording'
                          : metroOn ? 'Paused while the metronome plays'
                          : reading ? `${reading.cents > 0 ? '+' : ''}${reading.cents}¢${Math.abs(reading.cents) <= 5 ? ' · in tune' : ''}` : 'Play a note'}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {tools.includes('recordings') && (
              <div className={panel} style={panelStyle}>
                <PanelHead id="recordings" title="Recordings" />
                {micError && !tunerOpen ? <p className="mt-1 text-[13px]" style={{ color: 'var(--clay-danger)' }}>{micError}</p> : null}
                <div className="mt-1.5 flex items-center gap-3">
                  <motion.button type="button" whileTap={{ scale: preparing ? 1 : 0.92 }} disabled={preparing}
                    onClick={recording ? () => void stopRecording() : () => void startRecording()}
                    aria-label={recording ? 'Stop recording' : 'Record a take'}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full"
                    style={recording
                      ? { background: 'var(--clay-surface)', boxShadow: 'inset 0 0 0 2.5px var(--clay-danger), 0 0 0 4px color-mix(in srgb, var(--clay-danger) 18%, transparent)' }
                      : { boxShadow: 'inset 0 0 0 2.5px var(--clay-line)' }}>
                    {recording
                      ? <span className="block h-[14px] w-[14px] rounded-[3px]" style={{ background: 'var(--clay-danger)' }} />
                      : <span className="block h-[22px] w-[22px] rounded-full" style={{ background: 'var(--clay-danger)' }} />}
                  </motion.button>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-[14px] font-medium" style={{ color: recording ? 'var(--clay-danger)' : 'var(--clay-ink)' }}>
                      {recording && <motion.span className="block h-2 w-2 rounded-full" style={{ background: 'var(--clay-danger)' }} animate={{ opacity: [1, 0.25, 1] }} transition={{ duration: 1.2, repeat: Infinity }} />}
                      {preparing ? 'Waiting for the mic…' : recording ? 'Recording' : clips.length ? `${clips.length} take${clips.length > 1 ? 's' : ''} so far` : 'Record a take'}
                      {recording && <span className="ml-auto tabular-nums" style={{ color: 'var(--clay-ink)' }}>{Math.floor(recSeconds / 60)}:{String(recSeconds % 60).padStart(2, '0')}</span>}
                    </p>
                    {recording && <RecWave stream={isNativeApp ? null : streamRef.current} />}
                    {!recording && !preparing && !clips.length && (
                      <p className="text-[12px]" style={{ color: 'var(--clay-dim)' }}>Saved to your recordings when you finish.</p>
                    )}
                  </div>
                </div>
                {micWarning && <p className="mt-2 text-[11.5px] leading-snug" style={{ color: 'var(--clay-dim)' }}>{micWarning}</p>}
                {clips.length > 0 && (
                  <div className="mt-2 space-y-2">
                    {(compact ? clips.slice(-1) : clips).map((c) => {
                      const i = clips.indexOf(c)
                      return (
                        <div key={c.id}>
                          <TakePlayer wave
                            src={c.url}
                            label={c.title?.trim() || clipName(i)}
                            storedDuration={c.seconds}
                            onRename={(t) => nameClip(c.id, t)}
                            onDelete={() => removeClip(c)}
                          />
                          {typeof c.leadIn === 'number' && c.leadIn > 0.25 && (
                            <p className="mt-1 text-[10.5px]" style={{ color: 'var(--clay-danger)' }}>
                              Starts with {c.leadIn.toFixed(1)}s of silence{c.mimeType ? ` · ${c.mimeType}` : ''}
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
                {metroOn && recording && (
                  <p className="mt-2 text-[11px]" style={{ color: 'var(--clay-faint)' }}>The metronome click will be picked up by the mic.</p>
                )}
              </div>
            )}

            {tools.includes('notes') && (
              // Notes take whatever room is left above Finish.
              <div className={`${panel} flex min-h-[112px] grow flex-col`} style={panelStyle}>
                <PanelHead id="notes" title="Notes" />
                <textarea
                  value={thoughts}
                  onChange={(e) => setThoughts(e.target.value)}
                  rows={compact ? 2 : 3}
                  placeholder="what's working? what isn't?"
                  aria-label="Notes for this session"
                  className="mt-1 w-full flex-1 resize-none bg-transparent outline-none"
                  style={{
                    fontFamily: 'var(--clay-hand)', fontSize: 16, lineHeight: '28px', color: 'var(--clay-ink)',
                    backgroundImage: 'repeating-linear-gradient(transparent, transparent 27px, var(--clay-line) 27px, var(--clay-line) 28px)',
                  }}
                />
              </div>
            )}
          </div>
          {big >= 4 && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12" style={{ background: 'linear-gradient(transparent, var(--clay-page))' }} />}
        </div>
        )}

        {/* The small timer (left) and counter start just above Finish;
            both can be dragged anywhere. */}
        {tools.includes('timer') && <SmallTimer place={{ left: 'max(18px, calc((100vw - 448px) / 2 + 18px))', bottom: 'calc(90px + env(safe-area-inset-bottom))' }} />}
        {tools.includes('counter') && <Counter place={{ right: 'calc(max(14px, env(safe-area-inset-right)) + 84px)', bottom: 'calc(81px + env(safe-area-inset-bottom))' }} />}
      </div>

      {/* Finish, always on screen, with Femata resting just above it. */}
      <div className="mx-auto w-full max-w-md shrink-0 px-[18px] pt-2 lg:flex lg:max-w-5xl lg:flex-col lg:items-end lg:px-8" style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom))' }}>
        {saveError && (
          <p className="mb-3 rounded-2xl px-4 py-3 text-[13px] leading-relaxed" style={{ background: 'var(--clay-danger-bg)', color: 'var(--clay-danger)' }}>
            {saveError}
          </p>
        )}
          <motion.button
            onClick={beginFinish}
            disabled={saving}
            data-coach="session-finish"
            whileTap={{ scale: 0.96 }}
            className="min-h-[58px] w-full text-[17px] font-bold disabled:opacity-60 lg:w-[440px]"
            style={{
              borderRadius: 'var(--clay-r-md)',
              background: 'var(--clay-accent)',
              color: 'var(--clay-on-accent)',
            }}
          >
            {saving ? 'Saving…' : 'Finish Session →'}
          </motion.button>
      </div>

      {/* How did that go? One question, three taps. A second question would
          turn the end of a session into a form. Skip keeps the old neutral 7
          so nobody is forced to self-assess to log practice. */}
      <AnimatePresence>
        {askingConfidence && (
          <motion.div
            key="confidence"
            className="fixed inset-0 z-[55] flex items-end justify-center p-4 sm:items-center"
            initial={{ opacity: 0 }}
            ref={confidenceRef}
            animate={{ opacity: 1 }}
            // Leaving, it lets taps through at once (letTapsThrough), to
            // whatever is really there: the fade must never be a trap over
            // the Finish button.
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
          >
            <div
              className="absolute inset-0"
              style={{ background: 'rgba(30,40,70,.45)' }}
              onClick={cancelFinish}
            />
            <motion.div
              className="relative w-full max-w-md px-6 py-7"
              style={{ ...surface, borderRadius: 'var(--clay-r-lg)', boxShadow: 'var(--clay-deep)' }}
              initial={{ y: 40, scale: 0.97 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ y: 20, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            >
              <p className="text-center text-[19px] font-bold" style={{ color: 'var(--clay-ink)' }}>
                How did that go?
              </p>
              <p className="mt-1 text-center text-[13px]" style={{ color: 'var(--clay-dim)' }}>
                {mm}:{ss} of practice{pickedTitles ? ` · ${pickedTitles}` : ''}
              </p>

              {/* Asked rather than assumed. Changing the category is a tap;
                  finding out a week later that nothing counted is not. */}
              {missed.map((a) => (
                <div
                  key={a.id}
                  className="mt-4 px-3.5 py-3"
                  style={{ background: 'var(--clay-warning-bg)', borderRadius: 'var(--clay-r-sm)' }}
                >
                  <p className="text-[12.5px] font-semibold" style={{ color: 'var(--clay-warning-fg)' }}>
                    This won't count toward "{a.title}"
                  </p>
                  <p className="mt-0.5 text-[12px]" style={{ color: 'var(--clay-ink)' }}>
                    That one asks for {a.category}; you've logged this as {category}.
                  </p>
                  <button
                    onClick={() => relabelSession(a.category as PracticeCategory)}
                    className="mt-2 rounded-full px-3 py-1.5 text-[12px] font-semibold"
                    style={{ background: 'var(--clay-accent)', color: 'var(--clay-on-accent)' }}
                  >
                    It was {a.category}
                  </button>
                </div>
              ))}

              {/* What to keep, asked once, here — rather than uploading
                  everything and leaving you to delete the bad takes
                  afterwards. An unticked take never leaves the device. */}
              {clips.length > 0 && (
                <div className="mt-5">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-[.12em]" style={{ color: 'var(--clay-dim)' }}>
                    Keep {clips.length === 1 ? 'this take' : 'these takes'}?
                  </p>
                  <div className="space-y-1.5">
                    {clips.map((c, i) => {
                      const keep = !discarded.has(c.id)
                      return (
                        <button
                          key={c.id}
                          type="button"
                          aria-pressed={keep}
                          onClick={() => {
                            setDiscarded((prev) => {
                              const next = new Set(prev)
                              if (next.has(c.id)) next.delete(c.id)
                              else next.add(c.id)
                              discardedRef.current = next
                              return next
                            })
                          }}
                          className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-opacity"
                          style={{
                            borderRadius: 'var(--clay-r-sm)',
                            background: 'var(--clay-bg)',
                            opacity: keep ? 1 : 0.5,
                          }}
                        >
                          <span
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md"
                            style={{
                              background: keep ? 'var(--clay-accent)' : 'transparent',
                              border: keep ? 'none' : '1.5px solid var(--clay-faint)',
                              color: 'var(--clay-on-accent)',
                            }}
                          >
                            {keep && <Check size={13} strokeWidth={3} />}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold" style={{ color: 'var(--clay-ink)' }}>
                            {c.title?.trim() || clipName(i)}
                          </span>
                          <span
                            className="shrink-0 text-[11.5px] tabular-nums"
                            style={{ color: keep ? 'var(--clay-dim)' : 'var(--clay-faint)' }}
                          >
                            {keep ? `${Math.round(c.seconds)}s` : 'discard'}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="mt-5 space-y-2.5">
                {CONFIDENCE_CHOICES.map((c) => (
                  <motion.button
                    key={c.value}
                    onClick={() => { if (askingRef.current) void finish(c.value) }}
                    disabled={saving}
                    whileTap={{ scale: 0.97 }}
                    className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left"
                    style={{
                      borderRadius: 'var(--clay-r-md)',
                      background: 'var(--clay-bg)',
                      color: 'var(--clay-ink)',
                    }}
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                      style={{ background: c.tint }}
                    >
                      <Sticker name={c.sticker} size={18} tone="onAccent" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold">{c.label}</span>
                      <span className="block text-[12px]" style={{ color: 'var(--clay-dim)' }}>{c.hint}</span>
                    </span>
                  </motion.button>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-center gap-5">
                <button
                  onClick={() => { if (askingRef.current) void finish(7) }}
                  disabled={saving}
                  className="text-[13px] font-semibold"
                  style={{ color: 'var(--clay-faint)' }}
                >
                  Skip
                </button>
                <span style={{ color: 'var(--clay-faint)' }}>·</span>
                <button
                  onClick={cancelFinish}
                  disabled={saving}
                  className="text-[13px] font-semibold"
                  style={{ color: 'var(--clay-faint)' }}
                >
                  Keep practicing
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>


      <StreakLitMoment
        open={!!reward && intro[0] === 'streak'}
        before={reward?.streakBefore ?? 0}
        after={reward?.streakAfter ?? 0}
        onDone={() => setIntro((q) => q.slice(1))}
        onShare={profile?.child ? undefined : () => {
          if (!reward) return
          setIntro((q) => q.slice(1))
          openShare(streakShare(reward.streakAfter, reward.minutesToday, profile?.displayName))
        }}
      />
      <GoalMoment
        open={!!reward && intro[0] === 'goal'}
        before={reward ? reward.minutesToday - reward.minutes : 0}
        after={reward?.minutesToday ?? 0}
        goal={goalMinutes}
        onDone={() => setIntro((q) => q.slice(1))}
      />
      <SessionCelebration
        reward={intro.length ? null : reward}
        instrument={profile?.instrument as InstrumentType | undefined}
        // In the tour, Today is next — the streak step waits there.
        extra={(league && (profile?.uid ?? user?.uid)) || (wide && justSaved && reward) ? <>
          {wide && justSaved && reward && (
            <SavedStats session={justSaved} minutesToday={reward.minutesToday} goal={goalMinutes}
              done={after?.done ?? 0} total={after?.total ?? 0} takes={clips.length} pieces={pieces} />
          )}
          {league && (profile?.uid ?? user?.uid) ? (
            <LeagueSessionPanel
              result={league.result}
              climb={league.climb}
              uid={(profile?.uid ?? user?.uid)!}
              instrument={profile?.instrument as InstrumentType | undefined}
              delay={EXTRA_AT}
            />
          ) : null}
        </> : undefined}
        // Straight on to the next page, with the celebration still up: clearing
        // it first showed the finished session page for a moment underneath.
        onDismiss={leaveAfterSave}
        onShare={justSaved && !profile?.child ? () => { setReward(null); setSharing(justSaved) } : undefined}
      />

      {afterStep === 'friends' && <FriendsMoment minutesBefore={minutesBefore} onDone={leaveAfterSave} />}
      {afterStep === 'pieces' && (() => {
        const list = (after?.pieces ?? []).map((id) => pieces.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p)
        const piece = list[afterPiece]
        if (!piece) { queueMicrotask(() => setAfterStep('plan')); return null }
        return <FinishPieceSheet key={piece.id} piece={piece} onDone={() => (afterPiece + 1 < list.length ? setAfterPiece(afterPiece + 1) : setAfterStep('plan'))} />
      })()}
      {afterStep === 'plan' && (profile?.uid ?? user?.uid) && (
        <PlanNextSheet
          uid={(profile?.uid ?? user?.uid)!}
          done={after?.done ?? 0}
          total={after?.total ?? 0}
          leftover={after?.leftover ?? []}
          onDone={() => navigate(useAuthStore.getState().profile?.onboarding?.tour === 'streak' ? '/student' : '/student/practice')}
        />
      )}

      <AnimatePresence>
        {sharing && (
          <ShareSheet
            session={sharing}
            profile={{ displayName: profile?.displayName ?? '' }}
            streakDays={shareStreak}
            pieceTitle={pieces.find((p) => p.id === sharing.pieceName)?.title}
            week={shareWeek}
            // Closing the card is the end of the session either way.
            onClose={leaveAfterSave}
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}

/** The usual Italian name for a tempo. */
function tempoName(bpm: number): string {
  if (bpm < 60) return 'Largo'
  if (bpm < 66) return 'Larghetto'
  if (bpm < 76) return 'Adagio'
  if (bpm < 108) return 'Andante'
  if (bpm < 120) return 'Moderato'
  if (bpm < 156) return 'Allegro'
  if (bpm < 176) return 'Vivace'
  if (bpm < 200) return 'Presto'
  return 'Prestissimo'
}

/** A tempo the metronome can play, or null. */
function validBpm(v: unknown): number | null {
  const n = Number(v)
  return Number.isFinite(n) && n >= 30 && n <= 240 ? Math.round(n) : null
}

/** Saves the tempo waiting in `pending`, if any, and clears it. */
function saveBpm(pending: { current: { uid: string; bpm: number } | null }) {
  const next = pending.current
  if (!next) return
  pending.current = null
  void updateUserProfile(next.uid, { metronomeBpm: next.bpm })
    .then(() => {
      const latest = useAuthStore.getState().profile
      if (latest?.uid === next.uid) useAuthStore.getState().setProfile({ ...latest, metronomeBpm: next.bpm })
    })
    .catch(() => { /* the next change tries again; the tempo itself still works */ })
}
