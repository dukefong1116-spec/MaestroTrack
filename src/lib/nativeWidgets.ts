import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { isNativeApp } from '@/lib/native'

/**
 * The iPhone app's widgets and practice Live Activity (FemataWidgetsPlugin
 * and the FemataWidgets extension in ios/App). The web app hands over the
 * numbers; the widgets and the Dynamic Island draw them. Does nothing
 * outside the iPhone app.
 */
export interface WidgetSnapshot {
  role: 'student' | 'teacher'
  day: string
  name: string
  streak: number
  todayLit: boolean
  todayMinutes: number
  goalMinutes: number
  /** Monday … Sunday: practiced. */
  week: boolean[]
  todayIndex: number
  streakGoal: number
  /** Minutes a day that keep the streak. */
  streakMin?: number
  /** Held by a freeze: not lit today, not lost. */
  frozen?: boolean
  nextLessonTitle?: string
  /** ms since 1970 */
  nextLessonStart?: number
  toReview: number
  /**
   * Lessons, soonest first: a student's coming ones, or a teacher's from
   * Monday of this week on. start: ms since 1970. lockTitle: first names
   * only, for the Lock Screen. event: on the calendar, but not a lesson.
   */
  agenda?: { title: string; start: number; minutes: number; lockTitle?: string; detail?: string; event?: boolean }[]
  /** Monday … Sunday, minutes practiced. */
  weekMinutes?: number[]
  tasksLeft?: number
  /** ms since 1970 */
  taskDue?: number
  nextPiece?: { id: string; title: string; composer?: string }
  /** The teacher's students on the app, the first names of those who practiced today, and when we looked. */
  students?: number
  practiced?: string[]
  practicedAt?: number
}

export interface LiveState {
  /** ms since 1970: when the clock would have started had it never paused. */
  startedAt: number
  /** Seconds on the clock, while paused. */
  pausedElapsed?: number
  category: string
  piece: string
  todayMinutesBefore: number
  goalMinutes: number
}

interface Plugin {
  update(o: { snapshot: WidgetSnapshot }): Promise<void>
  clear(): Promise<void>
  liveStart(o: LiveState): Promise<void>
  liveUpdate(o: LiveState): Promise<void>
  liveEnd(o: { doneMinutes?: number }): Promise<void>
  takePending(): Promise<{ actions: string[] }>
  addListener(e: 'open', fn: (d: { url: string }) => void): Promise<PluginListenerHandle>
}
const Widgets = registerPlugin<Plugin>('FemataWidgets')

let lastSnapshot = ''
/** Saved for the widgets, only when something in it changed. */
export function updateWidgets(s: WidgetSnapshot) {
  if (!isNativeApp) return
  const json = JSON.stringify(s)
  if (json === lastSnapshot) return
  lastSnapshot = json
  void Widgets.update({ snapshot: s }).catch(() => {})
}

/** Signed out: the widgets forget whoever was here and ask to open the app. */
export function clearWidgets() {
  if (!isNativeApp) return
  lastSnapshot = ''
  void Widgets.clear().catch(() => {})
}

/* ── the practice Live Activity ───────────────────────────── */

let live = false
let lastLive = ''
let endTimer: ReturnType<typeof setTimeout> | undefined
let piece = ''
let lastState: LiveState | null = null

/** The piece being practiced, from the session page. */
export function setLivePiece(title: string) {
  if (title === piece) return
  piece = title
  if (live && lastState) liveShow({ ...lastState, piece: title })
}
export function livePiece() { return piece }

export function liveShow(s: LiveState) {
  if (!isNativeApp) return
  clearTimeout(endTimer)
  lastState = s
  const json = JSON.stringify(s)
  if (live && json === lastLive) return
  lastLive = json
  if (live) void Widgets.liveUpdate(s).catch(() => {})
  else { live = true; void Widgets.liveStart(s).catch(() => {}) }
}

/**
 * The clock was cleared. A saved session says so straight after
 * (liveDone), which celebrates; otherwise (discarded) it just goes.
 */
export function liveCleared() {
  if (!isNativeApp || !live) return
  clearTimeout(endTimer)
  endTimer = setTimeout(() => { live = false; lastLive = ''; void Widgets.liveEnd({}).catch(() => {}) }, 2500)
}

/** The session was saved: a moment of celebration in the Island, then it goes. */
export function liveDone(minutes: number) {
  if (!isNativeApp || !live) return
  clearTimeout(endTimer)
  live = false
  lastLive = ''
  void Widgets.liveEnd({ doneMinutes: minutes }).catch(() => {})
}

/** Pause / Resume pressed on the Live Activity since we last looked. */
export async function takeLiveActions(): Promise<string[]> {
  if (!isNativeApp) return []
  try { return (await Widgets.takePending()).actions ?? [] } catch { return [] }
}

let linkTo: ((url: string) => void) | null = null
let waiting: string | null = null
let listening = false

/**
 * femata:// links opened from a widget, a notification or the Live
 * Activity. iOS hands over the link that started the app once, to the
 * first listener, so there is one for good: a second, or one taken away
 * as the first page comes and goes, lost it.
 */
export function onWidgetLink(fn: (url: string) => void): () => void {
  if (!isNativeApp) return () => {}
  linkTo = fn
  if (waiting) { const url = waiting; waiting = null; fn(url) }
  if (!listening) {
    listening = true
    void Widgets.addListener('open', (d) => { if (linkTo) linkTo(d.url); else waiting = d.url })
  }
  return () => { if (linkTo === fn) linkTo = null }
}

/** Where a femata:// link goes in the app. */
export function routeForLink(url: string): string | null {
  try {
    const u = new URL(url)
    const where = u.host || u.pathname.replace(/^\/+/, '')
    const finish = u.searchParams.get('finish') === '1'
    switch (where) {
      case 'session': return finish ? '/student/session?finish=1' : '/student/session'
      case 'student': return '/student'
      case 'teacher': return '/teacher'
      case 'review': return '/teacher/review'
      case 'calendar': return '/teacher/calendar'
      // A notification: any page of the app, by path. Only the app's own
      // pages, so a crafted link cannot send anyone elsewhere.
      case 'go': {
        const to = u.searchParams.get('to') ?? ''
        return /^\/(student|teacher)(\/[\w\-/]*)?(\?[\w=&-]*)?$/.test(to) ? to : null
      }
      default: return null
    }
  } catch { return null }
}
