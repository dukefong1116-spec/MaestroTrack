import type { TourCheckpoint } from '@/types'

/**
 * The first-run tour, and the one-time intros after it.
 *
 * A new student is walked through the app by doing it: start a session,
 * pick a category, finish, and see it land in their history. The steps
 * that matter can't be skipped — the only way forward is the thing the
 * step asks for — and everything else on the screen is blocked meanwhile.
 *
 * This file is only data and one decision: what to show, given where
 * someone is. No React, so every path through it is unit-tested; the
 * TourLayer component draws whatever this returns.
 *
 * Only checkpoints are saved to the profile (TourCheckpoint). The steps
 * inside the first session are kept in memory (SessionSub), so a reload
 * mid-session falls back to "tap Start" rather than pointing at a session
 * that no longer exists.
 */

export type SessionSub = 'category' | 'tools' | 'finish' | 'saving'

export type ShowId =
  | 'welcome' | 'today' | 'start' | 'category' | 'tools' | 'finish' | 'streak' | 'history'
  | 'intro-library' | 'intro-progress' | 'piece-prompt' | 'intro-plan'
  | 'f-welcome' | 'f-invite' | 'f-add' | 'f-duet' | 'f-league'
  | 'studio-welcome' | 'studio-settings' | 'studio-tab' | 'studio-page'
  // The teacher's tutorial (lib/utils/teacherTour).
  | 't-welcome' | 't-today' | 't-students' | 't-add-student' | 't-calendar' | 't-new-lesson' | 't-lessons'
  | 't-review' | 't-review-tip' | 't-more' | 't-more-billing' | 't-billing' | 't-billing-tip' | 't-finish' | 't-record'

export interface Show {
  id: ShowId
  /** A heading above the text — the welcome has one. */
  title?: string
  text: string
  /** Drawn larger: the welcome, the first thing anyone sees. */
  big?: boolean
  /** Where this is in the first-run tour, for the dots: [step, of]. */
  progress?: [number, number]
  /** `[data-coach]` to light up. None: the bubble alone. */
  target?: string
  /** The only way on is tapping the target. Otherwise a button does it. */
  mustTap?: boolean
  /** The button's label, for steps that have one. */
  button?: string
  /** Block the rest of the screen while this shows. */
  block: boolean
  /** Block the lit element too: shown, not touched, so nothing scrolls under it. */
  still?: boolean
}

const HOME = '/student'
const STUDIO = '/student/studio'
const SESSION = '/student/session'

/** Where the joined-a-studio walk is, before the Studio page: in memory. */
export type StudioStep = 'welcome' | 'settings' | 'tab'

export interface TourInput {
  tour?: TourCheckpoint
  seen?: string[]
  path: string
  sub: SessionSub | null
  /** The student has at least one active piece to pick. */
  hasPieces: boolean
  /** The session's prep page is showing (before the clock starts). */
  prepping?: boolean
  firstName: string
  /** In a studio — Studio replaces Settings in the bar. */
  inStudio?: boolean
  studioName?: string
  teacherName?: string
  studioStep?: StudioStep
  /** The bottom bar is showing (a phone), so Settings has really moved. */
  compact?: boolean
}

export type Decision =
  | { kind: 'none' }
  | { kind: 'show'; show: Show }
  /** In the tour but on the wrong page: go home, where it carries on. */
  | { kind: 'redirect'; to: string }

const NONE: Decision = { kind: 'none' }
const show = (s: Show): Decision => ({ kind: 'show', show: s })

/** The first-run tour in order, for its progress dots. */
const TOUR_ORDER: ShowId[] = ['welcome', 'today', 'start', 'category', 'tools', 'finish', 'streak', 'history']
const step = (s: Omit<Show, 'progress'>): Decision =>
  show({ ...s, progress: [TOUR_ORDER.indexOf(s.id) + 1, TOUR_ORDER.length] })

export function whatToShow(i: TourInput): Decision {
  const path = i.path.replace(/\/+$/, '') || '/'

  // Only inside the student app. A new student arriving through a
  // teacher's invite lands on /join first, and must be left to finish it.
  if (path !== HOME && !path.startsWith(HOME + '/')) return NONE

  // Joining a studio changes the app — a Studio tab, and Settings moved
  // behind the photo — so it is walked through once. For everyone in a
  // studio, accounts from before the tour included, since their bar changed
  // too; but never in the middle of a new account's first-run tour.
  const seenStudio = (i.seen ?? []).includes('studio')
  if (i.inStudio && !seenStudio && (!i.tour || i.tour === 'done')) {
    const studio = i.studioName || 'your studio'
    // Three steps on a desktop, where Settings stays in the sidebar; four
    // on a phone, where it moves behind the photo.
    const of = i.compact ? 4 : 3
    const dots = (n: number): [number, number] => [i.compact || n === 1 ? n : n - 1, of]
    if (path === STUDIO) return show({
      id: 'studio-page', button: 'Got it', block: true, progress: dots(4),
      text: `Assignments, messages from ${i.teacherName || 'your teacher'}, and your next lesson — all here. Say hi! 💬`,
    })
    if (path !== HOME) return NONE // waits for Today; nobody is pulled away mid-task
    const at = i.studioStep ?? 'welcome'
    if (at === 'welcome') return show({
      id: 'studio-welcome', button: 'Next', block: true, big: true, progress: dots(1),
      title: `Welcome to ${studio}! 🎉`,
      text: "You're in. Here's what changed.",
    })
    if (at === 'settings' && i.compact) return show({
      id: 'studio-settings', target: 'settings-photo', button: 'Next', block: true, progress: dots(2),
      text: 'Settings moved here ⚙️ Tap your photo anytime to open it.',
    })
    return show({
      id: 'studio-tab', target: 'tab-studio', mustTap: true, block: true, progress: dots(3),
      text: 'Your assignments and messages live here 🎓 Tap Studio.',
    })
  }

  // Accounts made before the tour existed have no checkpoint at all, and
  // are never shown the rest of it.
  if (!i.tour) return NONE

  if (i.tour !== 'done') {
    // The first session. Its steps live in memory; none of them is saved.
    if (path === SESSION) {
      if (i.tour !== 'start') return NONE // e.g. the celebration, before Today
      const sub = i.sub ?? 'category'
      if (sub === 'category') return step({
        id: 'category', target: 'session-categories', mustTap: true, block: true,
        text: 'What are you practicing? 🎯 Tap Category and pick one.',
      })
      if (sub === 'tools') return step({
        id: 'tools', target: 'session-tools', button: 'Got it', block: true,
        text: 'Nice! ✨ Pat me anytime for the metronome, tuner, recorder, notes and more.',
      })
      if (sub === 'finish') return step({
        // Not blocking: they should be free to actually practice.
        id: 'finish', target: 'session-finish', mustTap: true, block: false,
        text: 'Play as long as you like, then tap Finish 🏁',
      })
      return NONE // 'saving': the finish sheet and celebration run as normal
    }

    // The last step's tap landed: Practice opened (in the iPhone app the
    // tab bar is native, so the tap itself is never seen). Not pulled back.
    if (i.tour === 'history' && (path === '/student/practice' || path.startsWith('/student/practice/'))) return NONE

    if (path !== HOME) return { kind: 'redirect', to: HOME }

    switch (i.tour) {
      case 'welcome': return step({
        id: 'welcome', button: "Let's go", block: true, big: true,
        title: `Hi ${i.firstName}! 👋`,
        text: "I'm Femata, your practice buddy 🎵 Let me show you around — it only takes a minute.",
      })
      case 'today': return step({
        id: 'today', target: 'week-ring', button: 'Next', block: true,
        text: 'This is Today 🔥 your streak, your week and today’s goal at a glance.',
      })
      case 'start': return step({
        id: 'start', target: 'start-practicing', mustTap: true, block: true,
        text: "Let's start your first session 🎶 Tap Start.",
      })
      case 'streak': return step({
        id: 'streak', target: 'week-strip', button: 'Next', block: true,
        text: 'First session logged! 🔥 Day 1 of your streak — come back tomorrow to keep it going.',
      })
      case 'history': return step({
        id: 'history', target: 'tab-practice', mustTap: true, block: true,
        text: 'Your history lives here 📖 Tap Practice.',
      })
    }
  }

  // After the tour: a few things introduced the first time they come up.
  const seen = new Set(i.seen ?? [])
  if (path === '/student/library' && !seen.has('library')) return show({
    // Either way on: add a piece, or just "Got it".
    id: 'intro-library', target: 'add-piece', mustTap: true, button: 'Got it', block: true,
    text: "Your Library 📚 Add pieces you're learning and performances coming up. Try adding your first piece!",
  })
  if (path === '/student/friends') {
    // The Friends tab, the first time: five steps, each remembered once
    // passed, so leaving halfway picks up where it stopped.
    const at = FRIEND_STEPS.findIndex((s) => !seen.has(INTRO_SEEN[s.id]!))
    if (at >= 0) return show({ ...FRIEND_STEPS[at], button: at === FRIEND_STEPS.length - 1 ? 'Got it' : 'Next', block: true, progress: [at + 1, FRIEND_STEPS.length] })
  }
  if (path === '/student/practice/progress' && !seen.has('progress')) return show({
    id: 'intro-progress', button: 'Got it', block: true,
    text: 'Your progress lives here 🏆 badges, goals and patterns. Keep the streak going!',
  })
  if (path === SESSION && i.prepping && !seen.has('plan')) return show({
    id: 'intro-plan', target: 'prep-plan', button: 'Got it', block: true, still: true,
    text: 'Plan your practice here 📝 Add steps, tick them off as you play — and after you save, plan the next one.',
  })
  if (path === SESSION && !i.prepping && i.hasPieces && !seen.has('piece-prompt')) return show({
    id: 'piece-prompt', target: 'session-pieces', mustTap: true, block: true,
    text: "You've got pieces now! 🎼 Tap Piece to pick what you're working on — you can choose more than one.",
  })
  return NONE
}

/** The Friends tab's first-visit steps, in order. A missing target (no
 *  friends yet, or the league tab open) just shows the bubble alone. */
const FRIEND_STEPS: Pick<Show, 'id' | 'text' | 'target'>[] = [
  { id: 'f-welcome', text: 'Your Friends 👋 Practice with friends and keep each other going.' },
  { id: 'f-invite', target: 'friends-invite', text: "Send your link to a friend who plays. When they open it, you're friends." },
  { id: 'f-add', target: 'friends-add', text: 'Or tap + to add someone by their Femata ID, or scan their code.' },
  { id: 'f-duet', target: 'friends-row', text: "Start a duet 🔥 You both play 10 minutes a day to keep the flame lit. Nudge a friend who hasn't played yet." },
  { id: 'f-league', target: 'friends-league', text: 'Your weekly league lives here too. Practice to climb!' },
]

/** The one-time intros, by the `seen` id each one writes. */
export const INTRO_SEEN: Partial<Record<ShowId, string>> = {
  'f-welcome': 'friends-welcome',
  'f-invite': 'friends-invite',
  'f-add': 'friends-add',
  'f-duet': 'friends-duet',
  'f-league': 'friends-league',
  'intro-library': 'library',
  'intro-progress': 'progress',
  'piece-prompt': 'piece-prompt',
  'intro-plan': 'plan',
  'studio-page': 'studio',
}
