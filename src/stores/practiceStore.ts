import { create } from 'zustand'
import type { PracticeSession, Piece, Performance, Recording, Message, LessonSlot, Assignment } from '@/types'
import type { Snapshot } from '@/lib/cache/snapshot'

type SnapshotKey = keyof Snapshot
export const SNAPSHOT_KEYS: SnapshotKey[] = ['sessions', 'pieces', 'assignments', 'lessons', 'performances', 'recordings', 'messages']
const NOT_LIVE = Object.fromEntries(SNAPSHOT_KEYS.map((k) => [k, false])) as Record<SnapshotKey, boolean>

interface PracticeState {
  sessions: PracticeSession[]
  pieces: Piece[]
  performances: Performance[]
  recordings: Recording[]
  /** This student's messages with their teacher, oldest first. */
  messages: Message[]
  lessons: LessonSlot[]
  /** Every assignment set for this student — one subscription for the whole app. */
  assignments: Assignment[]
  /** True after the current user's first practice-session snapshot arrives. */
  sessionsLoaded: boolean
  /**
   * Which lists have had their live data. Until then a list may be showing
   * the saved copy from the last visit (see lib/cache/snapshot) — fine to
   * look at, never to act on. `sessionsLoaded` is the live one for sessions.
   */
  live: Record<SnapshotKey, boolean>
  /** Fill in, from the saved copy, whatever has not arrived live yet. */
  hydrate: (snap: Snapshot) => void
  /** keepClock: leave a running session's clock alone (a remount, not a new account). */
  resetUserData: (keepClock?: boolean) => void
  setSessions: (sessions: PracticeSession[]) => void
  setPieces: (pieces: Piece[]) => void
  setPerformances: (performances: Performance[]) => void
  setRecordings: (recordings: Recording[]) => void
  setMessages: (messages: Message[]) => void
  setLessons: (lessons: LessonSlot[]) => void
  setAssignments: (assignments: Assignment[]) => void
  addSession: (session: PracticeSession) => void
  addPiece: (piece: Piece) => void
  addPerformance: (performance: Performance) => void
  // Timer
  timerRunning: boolean
  /** When the current *run* began. Null while paused. */
  timerStartedAt: number | null
  /** Seconds banked by previous runs, so pausing does not discard them. */
  timerAccumulatedSec: number
  startTimer: () => void
  /** Pause without losing the clock. Returns total elapsed seconds. */
  pauseTimer: () => number
  stopTimer: () => number  // returns total elapsed seconds, then clears
  resetTimer: () => void
  /** Total elapsed seconds, running or paused. */
  elapsedSeconds: () => number
}

/**
 * Optimistic prepend that ignores anything already present.
 *
 * Every one of these lists is also filled by a live Firestore
 * subscription. The write helpers resolve only once Firestore has
 * acknowledged the document, and the subscription has usually delivered it
 * through the matching setter before that promise settles — so adding it
 * again showed it twice, and nothing removed the copy until some unrelated
 * change triggered a fresh snapshot.
 *
 * It bit sessions first and pieces second. Shared so it cannot bite a
 * third list separately.
 */
function prepend<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id) ? list : [item, ...list]
}

export const usePracticeStore = create<PracticeState>((set, get) => ({
  sessions: [],
  pieces: [],
  performances: [],
  recordings: [],
  messages: [],
  lessons: [],
  assignments: [],
  sessionsLoaded: false,
  live: { ...NOT_LIVE },
  hydrate: (snap) => set((s) => {
    const next: Partial<PracticeState> = {}
    for (const k of SNAPSHOT_KEYS) {
      // Only what has not arrived live, and only a list the copy really has.
      if (!s.live[k] && Array.isArray(snap[k])) (next as Record<string, unknown>)[k] = snap[k]
    }
    return next
  }),
  resetUserData: (keepClock) => set({
    sessions: [], pieces: [], performances: [], recordings: [], messages: [], lessons: [], assignments: [],
    sessionsLoaded: false, live: { ...NOT_LIVE },
    ...(keepClock ? {} : { timerRunning: false, timerStartedAt: null, timerAccumulatedSec: 0 }),
  }),
  setSessions: (sessions) => set((s) => ({ sessions, sessionsLoaded: true, live: { ...s.live, sessions: true } })),
  setPieces: (pieces) => set((s) => ({ pieces, live: { ...s.live, pieces: true } })),
  setPerformances: (performances) => set((s) => ({ performances, live: { ...s.live, performances: true } })),
  setRecordings: (recordings) => set((s) => ({ recordings, live: { ...s.live, recordings: true } })),
  setMessages: (messages) => set((s) => ({ messages, live: { ...s.live, messages: true } })),
  setLessons: (lessons) => set((s) => ({ lessons, live: { ...s.live, lessons: true } })),
  setAssignments: (assignments) => set((s) => ({ assignments, live: { ...s.live, assignments: true } })),
  addSession: (session) => set((s) => ({ sessions: prepend(s.sessions, session) })),
  addPiece: (piece) => set((s) => ({ pieces: prepend(s.pieces, piece) })),
  addPerformance: (performance) => set((s) => ({ performances: prepend(s.performances, performance) })),
  /* Timer
   *
   * Elapsed time is banked on pause rather than recomputed from a single
   * start instant. It used to be the latter, which meant pausing cleared
   * timerStartedAt and resuming set it to now — so tapping the big "tap to
   * pause" control and carrying on silently discarded the whole session.
   * A 52-minute practice came back as 00:00.
   */
  timerRunning: false,
  timerStartedAt: null,
  timerAccumulatedSec: 0,

  elapsedSeconds: () => {
    const { timerRunning, timerStartedAt, timerAccumulatedSec } = get()
    const live = timerRunning && timerStartedAt ? (Date.now() - timerStartedAt) / 1000 : 0
    return Math.floor(timerAccumulatedSec + live)
  },

  startTimer: () => set({ timerRunning: true, timerStartedAt: Date.now() }),

  pauseTimer: () => {
    const total = get().elapsedSeconds()
    set({ timerRunning: false, timerStartedAt: null, timerAccumulatedSec: total })
    return total
  },

  stopTimer: () => {
    const total = get().elapsedSeconds()
    set({ timerRunning: false, timerStartedAt: null, timerAccumulatedSec: 0 })
    return total
  },

  resetTimer: () => set({ timerRunning: false, timerStartedAt: null, timerAccumulatedSec: 0 }),
}))

/*
 * The session clock outlives a page reload: a phone browser reloads a page
 * you pull down on or come back to, and the session used to start again
 * from 00:00. Only the three timer fields are kept; signing out clears them
 * with the rest (resetUserData). A clock left running for over 12 hours is
 * a session someone forgot, not one to resume.
 */
const TIMER_KEY = 'femata_session_clock'
try {
  const t = JSON.parse(localStorage.getItem(TIMER_KEY) ?? 'null') as Pick<PracticeState, 'timerRunning' | 'timerStartedAt' | 'timerAccumulatedSec'> | null
  if (t && Number.isFinite(t.timerAccumulatedSec) && !(t.timerRunning && (!t.timerStartedAt || Date.now() - t.timerStartedAt > 12 * 3600_000))) {
    usePracticeStore.setState({ timerRunning: !!t.timerRunning, timerStartedAt: t.timerStartedAt ?? null, timerAccumulatedSec: t.timerAccumulatedSec })
  }
} catch { /* storage unavailable: a reload starts afresh, as before */ }
usePracticeStore.subscribe((s, p) => {
  if (s.timerRunning === p.timerRunning && s.timerStartedAt === p.timerStartedAt && s.timerAccumulatedSec === p.timerAccumulatedSec) return
  try {
    if (!s.timerRunning && !s.timerAccumulatedSec) localStorage.removeItem(TIMER_KEY)
    else localStorage.setItem(TIMER_KEY, JSON.stringify({ timerRunning: s.timerRunning, timerStartedAt: s.timerStartedAt, timerAccumulatedSec: s.timerAccumulatedSec }))
  } catch { /* not kept */ }
})
