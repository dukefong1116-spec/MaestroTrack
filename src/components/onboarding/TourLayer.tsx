import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useMomentStore, useHoldCover, useSheetStore } from '@/stores/momentStore'
import { useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '@/hooks/useAuth'
import { useTour } from '@/hooks/useTour'
import { usePracticeStore } from '@/stores/practiceStore'
import { useTourStore } from '@/stores/tourStore'
import { whatToShow, INTRO_SEEN, type Decision, type Show, type ShowId } from '@/lib/utils/tour'
import { whatToShowTeacher, TEACHER_TAB_STEPS, TEACHER_FALLBACK_TO, TEACHER_INTRO_SEEN } from '@/lib/utils/teacherTour'
import Femata, { type FemataMood } from '@/components/femata/Femata'
import { isNativeApp } from '@/lib/native'
import { haptic } from '@/lib/haptics'
import { teacherCallName } from '@/lib/utils/names'

/** Femata's face on each step of the tour. */
const TOUR_MOOD: Partial<Record<ShowId, FemataMood>> = {
  today: 'happy', start: 'excited', category: 'thinking', tools: 'wink', finish: 'focused',
  streak: 'celebrate', history: 'wink', 'intro-library': 'thinking', 'intro-progress': 'proud',
  'piece-prompt': 'excited', 'f-welcome': 'happy', 'f-invite': 'excited', 'f-add': 'wink', 'f-duet': 'thinking', 'f-league': 'proud', 'studio-welcome': 'happy', 'studio-settings': 'focused', 'studio-tab': 'wink', 'studio-page': 'happy', 'intro-plan': 'happy',
  // The teacher's tutorial.
  't-welcome': 'happy', 't-today': 'happy', 't-students': 'wink', 't-add-student': 'excited', 't-calendar': 'focused',
  't-new-lesson': 'excited', 't-lessons': 'thinking', 't-review': 'focused', 't-review-tip': 'proud', 't-more': 'wink',
  't-more-billing': 'excited', 't-billing': 'wink', 't-billing-tip': 'thinking', 't-finish': 'celebrate', 't-record': 'happy',
}

/**
 * Draws the tour: a speech bubble, a ring round the thing it is about,
 * and — on the steps that can't be skipped — a shade over everything else
 * that swallows taps, so the lit element is the only way on.
 *
 * Mounted once, app-wide, because the first session runs outside the main
 * layout. What to show is decided by whatToShow (lib/utils/tour); this
 * only measures, draws, and moves things on.
 *
 * Never a trap: if the element a must-tap step points at cannot be found,
 * a Continue button appears after a few seconds.
 */

interface Box { top: number; left: number; width: number; height: number; r?: number }

const PAD = 6
/** Tab-bar and side-menu items sit side by side: a tight hole and a small
 *  ripple, so the light stays on the one item and off its neighbors. */
const isNav = (target?: string) => !!target && (target.startsWith('tab-') || target.startsWith('rail-'))
/** The Friends tab's targets: a pill, a round +, a full-width card. The
 *  ring hugs each one in its own shape and keeps its pulse close. */
const isFriend = (target?: string) => !!target && target.startsWith('friends-')
/** Everything but the lit element fades back into the page's own color —
 *  enough to set it apart, not so much the page goes dark. */
const FADE = 'color-mix(in srgb, var(--clay-page) 62%, transparent)'
const MISSING_GRACE_MS = 4000
/** Room between the lit element and the bubble's arrow. */
const GAP = 14
/** Everything eases in rather than switching on: the fade first, then the
 *  bubble drifts up a moment later, so things arrive one at a time. */
const EASE_OUT = [0.16, 1, 0.3, 1] as const
const FADE_IN = { duration: 0.5, ease: 'easeOut' } as const
const DRIFT = { duration: 0.55, ease: EASE_OUT, delay: 0.26 } as const

/** The first matching element that is actually on screen — the sidebar
 *  and the bottom tabs carry the same names, and only one is visible. */
function measure(target: string): Box | null {
  const friend = isFriend(target)
  const pad = isNav(target) ? 1 : friend ? 4 : PAD
  for (const found of document.querySelectorAll<HTMLElement>(`[data-coach="${target}"]`)) {
    // The + is wrapped: its shape is the button's, not the wrapper's.
    const el = target === 'friends-add' ? found.querySelector<HTMLElement>('button') ?? found : found
    const r = el.getBoundingClientRect()
    if (r.width === 0 && r.height === 0) continue
    const box: Box = { top: r.top - pad, left: r.left - pad, width: r.width + pad * 2, height: r.height + pad * 2 }
    if (friend) box.r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, r.height / 2) + pad
    return box
  }
  return null
}

export default function TourLayer() {
  const { profile, profileLive } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const pieces = usePracticeStore((s) => s.pieces)
  const sub = useTourStore((s) => s.sub)
  const prepping = useTourStore((s) => s.prepping)
  const setSub = useTourStore((s) => s.setSub)
  const studioStep = useTourStore((s) => s.studioStep)
  const setStudioStep = useTourStore((s) => s.setStudioStep)
  // The bottom bar shows below the lg breakpoint — only there has Settings
  // actually moved behind the photo.
  const compact = typeof window !== 'undefined' && window.innerWidth < 1024
  const { setTour, markSeen, setTeacherTour } = useTour()

  const teacher = profile?.role === 'teacher'
  const teacherOnboarding = teacher ? profile.onboarding : undefined
  const teacherTour = teacherOnboarding?.teacherTour
  const teacherDecision: Decision | null = useMemo(() => (teacher ? whatToShowTeacher({
    tour: teacherTour,
    seen: teacherOnboarding?.seen,
    path: pathname,
    // "Ms Harper" is greeted whole; "Duke Fong" by "Duke".
    firstName: (() => {
      const words = (profile?.displayName ?? '').trim().split(/\s+/).filter(Boolean)
      return (/^(ms|mrs|mr|miss|dr|prof)\.?$/i.test(words[0] ?? '') ? words.join(' ') : words[0]) || 'there'
    })(),
    compact,
  }) : null), [teacher, teacherTour, teacherOnboarding?.seen, pathname, profile?.displayName, compact])

  const onboarding = profile?.role === 'student' ? profile.onboarding : undefined
  const studentDecision = useMemo(() => whatToShow({
    tour: onboarding?.tour,
    seen: onboarding?.seen,
    path: pathname,
    sub,
    hasPieces: pieces.some((p) => !p.status || p.status === 'active'),
    prepping,
    firstName: teacherCallName(profile?.displayName) || 'there',
    inStudio: profile?.role === 'student' && !!profile.teacherId,
    studioName: profile?.studioName,
    teacherName: profile?.teacherName,
    studioStep,
    compact,
  }), [onboarding?.tour, onboarding?.seen, pathname, sub, prepping, pieces, profile?.displayName,
      profile?.role, profile?.teacherId, profile?.studioName, profile?.teacherName, studioStep, compact])
  const decision = teacherDecision ?? studentDecision

  // Only from the server's copy of the profile: the one saved on this
  // device could be a step behind, and a tap would then write it back.
  // A full-screen moment (a streak goal, a badge) goes first; the tour
  // carries on when it closes.
  const momentOpen = useMomentStore((s) => s.open) > 0
  // A teacher's step that opens a window (Add student, a new lesson) waits
  // while it is open, and carries on once it is closed.
  const sheetOpen = useSheetStore((s) => s.open) > 0 && teacher
  const show: Show | null = profileLive && !momentOpen && !sheetOpen && decision.kind === 'show' ? decision.show : null

  // In the tour but somewhere else: back to Today, where it carries on.
  useEffect(() => {
    if (decision.kind === 'redirect') navigate(decision.to, { replace: true })
  }, [decision, navigate])

  // The last step done by the native tab bar: Practice is open.
  useEffect(() => {
    if (onboarding?.tour === 'history' && pathname.startsWith('/student/practice')) setTour('done')
  }, [onboarding?.tour, pathname, setTour])

  // A teacher's "tap the tab" step is done when that page opens — tapped
  // here, or on the iPhone app's own tab bar, which the page never sees.
  useEffect(() => {
    if (!teacher || !profileLive) return
    const tab = TEACHER_TAB_STEPS[teacherTour ?? 'welcome']
    if (tab && (pathname.replace(/\/+$/, '') || '/') === tab.to) setTeacherTour(tab.next)
  }, [teacher, profileLive, teacherTour, pathname, setTeacherTour])

  // The session's own steps end with the session.
  useEffect(() => {
    if (pathname !== '/student/session' && sub !== null) setSub(null)
  }, [pathname, sub, setSub])

  /** The step is done: move on. */
  const advance = useRef<(id: Show['id']) => void>(() => {})
  advance.current = (id) => {
    haptic('nudge')
    switch (id) {
      case 'welcome': return setTour('today')
      case 'today': return setTour('start')
      case 'category': return setSub('tools')
      case 'tools': return setSub('finish')
      case 'finish': return setSub('saving')
      case 'streak': return setTour('history')
      case 'history': return setTour('done')
      case 'start': return // Start itself opens the session, where the tour carries on
      case 'studio-welcome': return setStudioStep(compact ? 'settings' : 'tab')
      case 'studio-settings': return setStudioStep('tab')
      case 'studio-tab': return // the tab itself opens the Studio page, where it carries on
      // The teacher's tutorial. Tab steps move on when their page opens.
      case 't-welcome': return setTeacherTour('today')
      case 't-today': return setTeacherTour('students')
      case 't-add-student': return setTeacherTour('calendar')
      case 't-new-lesson': return setTeacherTour('lessons')
      case 't-lessons': return setTeacherTour('review')
      case 't-review-tip': return setTeacherTour('billing')
      case 't-billing-tip': return setTeacherTour('finish')
      case 't-finish': haptic('celebrate'); return setTeacherTour('done')
      case 't-students': case 't-calendar': case 't-review': case 't-more': case 't-more-billing': case 't-billing': return
      default: {
        const seenId = INTRO_SEEN[id] ?? TEACHER_INTRO_SEEN[id]
        if (seenId) markSeen(seenId)
      }
    }
  }

  // Where the lit element is, kept current: things animate in, scroll,
  // and resize, and the ring has to follow.
  const [box, setBox] = useState<Box | null>(null)
  const [missing, setMissing] = useState(false)
  /** A celebration has the screen; the tour waits its turn. */
  const [waiting, setWaiting] = useState(false)
  const showId = show?.id
  const showTarget = show?.target
  useEffect(() => {
    setMissing(false)
    if (!showId) return
    const target = showTarget
    // Kept, not cleared, between two lit steps — the hole travels from the
    // last target to the next instead of closing and reopening.
    if (!target) setBox(null)
    let scrolled = false
    // In the iPhone app the tabs are Apple's own bar, outside the page:
    // nothing to point at, so the button is there from the start.
    const grace = target?.startsWith('tab-') && isNativeApp ? 0 : MISSING_GRACE_MS
    const since = Date.now()
    const tick = () => {
      setWaiting(!!document.querySelector('[data-tour-wait]'))
      if (!target) return
      const b = measure(target)
      setBox((prev) => (prev && b && prev.top === b.top && prev.left === b.left
        && prev.width === b.width && prev.height === b.height && prev.r === b.r ? prev : b))
      // Checked on every tick, not once: a target that goes away later
      // (a page change, a sheet over it) still gets the way on.
      setMissing(!b && Date.now() - since >= grace)
      if (b && !scrolled) {
        scrolled = true
        const off = b.top < 0 || b.top + b.height > window.innerHeight
        if (off) document.querySelector(`[data-coach="${target}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }
    }
    tick()
    const timer = window.setInterval(tick, 200)
    return () => window.clearInterval(timer)
  }, [showId, showTarget])

  // The bubble's height, to know whether it fits under the lit element.
  const bubbleRef = useRef<HTMLDivElement>(null)
  const [bubbleH, setBubbleH] = useState(110)
  useLayoutEffect(() => {
    const h = bubbleRef.current?.offsetHeight
    if (h && h !== bubbleH) setBubbleH(h)
  }, [showId, waiting, missing, bubbleH])

  // A must-tap step moves on when its element is tapped. Listened for on
  // the way down, and acted on after, so the tap itself still does what
  // it always does — Start still starts, a chip is still picked.
  //
  // Category and Piece open a dropdown: the guide steps aside while it's
  // open (so its choices can be tapped) and moves on once it's closed,
  // rather than leaving it open under the next step.
  const [aside, setAside] = useState(false)
  useEffect(() => {
    if (!show?.mustTap || !show.target) return
    const id = show.id
    const target = show.target
    const menu = id === 'category' || id === 'piece-prompt'
    let poll = 0
    const watch = () => {
      if (poll) return
      const since = Date.now()
      let opened = false
      poll = window.setInterval(() => {
        const open = document.querySelector(`[data-coach="${target}"]`)?.getAttribute('aria-expanded') === 'true'
        if (open) { opened = true; setAside(true); return }
        // Closed again, or it never opened (no dropdown here): move on.
        if (opened || Date.now() - since > 600) {
          window.clearInterval(poll)
          poll = 0
          setAside(false)
          advance.current(id)
        }
      }, 120)
    }
    const onClick = (e: MouseEvent) => {
      const el = e.target as Element | null
      const inside = el?.closest(`[data-coach="${target}"]`)
      if (!inside) return
      if (menu) { if (el?.closest('button')) watch(); return }
      window.setTimeout(() => advance.current(id), 0)
    }
    document.addEventListener('click', onClick, true)
    return () => { document.removeEventListener('click', onClick, true); window.clearInterval(poll); setAside(false) }
  }, [show?.id, show?.mustTap, show?.target])

  // "Play as long as you like, then tap Finish": a tap anywhere else puts
  // the tip and its ring away, so the session is theirs to explore. Finish
  // itself still works as ever.
  useEffect(() => {
    if (show?.id !== 'finish') return
    const onDown = (e: PointerEvent) => {
      const el = e.target as Element | null
      if (el?.closest('[data-coach="session-finish"]') || (el && bubbleRef.current?.contains(el))) return
      setSub('saving')
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [show?.id, setSub])

  // The Friends tab's steps: tapping what's lit does that step. The guide
  // steps aside at once, stays away while what the tap opened (the + menu,
  // a sheet) is open, and comes back on the next step once it's closed.
  const [away, setAway] = useState(false)
  useEffect(() => {
    if (!show?.id.startsWith('f-') || !show.target) return
    const id = show.id
    const target = show.target
    const onClick = (e: MouseEvent) => {
      const el = e.target as Element | null
      if (!el?.closest(`[data-coach="${target}"]`) || !el.closest('button, a, [role="button"]')) return
      setAway(true)
      advance.current(id)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [show?.id, show?.target])
  useEffect(() => {
    if (!away) return
    const since = Date.now()
    const timer = window.setInterval(() => {
      const open = useSheetStore.getState().open > 0
        || !!document.querySelector('[data-coach^="friends-"] [aria-expanded="true"]')
      if (!open && Date.now() - since > 500) setAway(false)
    }, 150)
    return () => window.clearInterval(timer)
  }, [away])

  // Apple's glass controls step aside while the guide is up.
  useHoldCover(!!show && !waiting && !away)

  if (!show || waiting || aside || away) return null

  const mandatoryPhase = teacher ? teacherTour !== 'done' : onboarding?.tour !== 'done'
  const canSkip = mandatoryPhase && (teacher ? teacherOnboarding?.teacherReplay : onboarding?.replay)
  const fallback = show.mustTap && missing && !box

  // The bubble points at what it is talking about: under it where there
  // is room, above it where there is not, and its arrow lined up with the
  // middle of it. With nothing lit it sits low and plain.
  const vw = window.innerWidth
  const vh = window.innerHeight
  const width = Math.min(vw * 0.92, show.big ? 420 : 380)
  // Centered under what it points at, kept on screen — on a desktop the
  // sidebar is far from the middle, and the arrow has to reach it.
  const left = box
    ? Math.max(12, Math.min(vw - width - 12, box.left + box.width / 2 - width / 2))
    : (vw - width) / 2
  const hole = box ? { top: box.top, left: box.left, width: box.width, height: box.height } : { top: vh / 2, left: vw / 2, width: 0, height: 0 }
  let place: { top: number; arrow: 'up' | 'down'; arrowX: number } | null = null
  if (box) {
    const below = box.top + box.height + GAP
    const fitsBelow = below + bubbleH + 16 <= vh
    const arrowX = Math.max(22, Math.min(width - 22, box.left + box.width / 2 - left))
    place = fitsBelow
      ? { top: below, arrow: 'up', arrowX }
      : { top: Math.max(16, box.top - GAP - bubbleH), arrow: 'down', arrowX }
  }

  return (
    <div className="pointer-events-none fixed inset-0" style={{ zIndex: 70 }} aria-live="polite">
      {/* What stops taps: four clear panels round the lit element, leaving
          a hole that taps go straight through — or all of it, with nothing
          lit. They draw nothing themselves. */}
      {show.block && (box && !show.still ? (
        <>
          <div className="pointer-events-auto fixed left-0 right-0 top-0" style={{ height: Math.max(0, box.top) }} />
          <div className="pointer-events-auto fixed left-0 right-0 bottom-0" style={{ top: box.top + box.height }} />
          <div className="pointer-events-auto fixed left-0" style={{ top: box.top, height: box.height, width: Math.max(0, box.left) }} />
          <div className="pointer-events-auto fixed right-0" style={{ top: box.top, height: box.height, left: box.left + box.width }} />
        </>
      ) : (
        <div className="pointer-events-auto fixed inset-0" />
      ))}

      {/* The fade: one enormous spread shadow in the page's own color,
          round a hole over the lit element (or a hole of nothing, mid-
          screen, when nothing is lit). One element for every step, so
          from one step to the next it never goes away and comes back —
          the hole just travels. It eases out on the steps that leave the
          screen usable, and back in after. */}
      <motion.div
        className="fixed"
        initial={{ opacity: 0, ...hole }}
        animate={{ opacity: show.block ? 1 : 0, ...hole }}
        transition={{ default: { type: 'spring', stiffness: 260, damping: 32 }, opacity: FADE_IN }}
        style={{ borderRadius: box?.r ?? 'var(--clay-r-md)', boxShadow: `0 0 0 9999px ${FADE}` }}
      />

      {box && (
        <>
          {/* And a ripple, so the eye finds it. */}
          <div
            className={`${isNav(show.target) || isFriend(show.target) ? 'tour-ripple-sm' : 'tour-ripple'} fixed`}
            style={{ top: box.top, left: box.left, width: box.width, height: box.height, borderRadius: box.r ?? 'var(--clay-r-md)' }}
          />
        </>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={show.id}
          ref={bubbleRef}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          transition={DRIFT}
          role="dialog"
          aria-label="Guide"
          // A bubble with nothing to press never takes a tap: on the
          // "tap Finish" step it may sit over the tools, which must still work.
          className={`${show.button || fallback || canSkip ? 'pointer-events-auto' : 'pointer-events-none'} fixed ${show.big ? 'px-5 py-5' : 'px-4 py-3.5'}`}
          style={{
            left,
            width,
            ...(place ? { top: place.top } : { bottom: 'calc(96px + env(safe-area-inset-bottom))' }),
            background: 'var(--clay-surface)',
            color: 'var(--clay-ink)',
            borderRadius: 'var(--clay-r-lg)',
            boxShadow: 'var(--clay-deep)',
          }}
        >
          {place && (
            <span
              aria-hidden
              className="absolute h-3.5 w-3.5"
              style={{
                left: place.arrowX - 7,
                ...(place.arrow === 'up' ? { top: -6 } : { bottom: -6 }),
                background: 'var(--clay-surface)',
                transform: 'rotate(45deg)',
                borderRadius: 2,
              }}
            />
          )}
          {/* Femata leads the tour: big on the welcome, standing on the bubble;
              small beside the words on every other step, with a face to match. */}
          {show.big && (
            <span aria-hidden className="pointer-events-none absolute left-1/2 -translate-x-1/2" style={{ top: -92 }}>
              <Femata mood={TOUR_MOOD[show.id] ?? 'happy'} tone="glow" size={118} />
            </span>
          )}
          <div className={`relative flex items-start ${show.big ? 'gap-3.5' : 'gap-3'}`}>
            {!show.big && (
              <span className="-ml-1 -mt-1 shrink-0" aria-hidden>
                <Femata mood={TOUR_MOOD[show.id] ?? 'happy'} size={46} />
              </span>
            )}
            <div className="flex-1">
              {show.title && <p className="mb-1 text-[19px] font-bold leading-tight">{show.title}</p>}
              <p className={`${show.big ? 'text-[15.5px]' : 'text-[14.5px]'} leading-snug`}>{show.text}</p>
            </div>
          </div>
          {(show.button || fallback || canSkip || show.progress) && (
            <div className={`relative flex items-center justify-end gap-2 ${show.big ? 'mt-4' : 'mt-3'}`}>
              {/* Where they are in it: a short journey, not a string of pop-ups. */}
              {show.progress && (
                <span className="mr-auto flex min-w-0 items-center gap-1" aria-label={`Step ${show.progress[0]} of ${show.progress[1]}`}>
                  {Array.from({ length: show.progress[1] }, (_, n) => (
                    <span
                      key={n}
                      className="h-[5px] rounded-full transition-all"
                      style={{
                        width: n + 1 === show.progress![0] ? 12 : 5,
                        background: n < show.progress![0] ? 'var(--clay-accent)' : 'var(--clay-line)',
                      }}
                    />
                  ))}
                </span>
              )}
              {canSkip && (
                <button
                  type="button"
                  onClick={() => { if (teacher) return setTeacherTour('done'); setSub(null); setTour('done') }}
                  className={`${show.progress ? '' : 'mr-auto '}shrink-0 whitespace-nowrap px-2 py-1.5 text-[13px] font-medium`}
                  style={{ color: 'var(--clay-dim)' }}
                >
                  Skip tour
                </button>
              )}
              {(show.button || fallback) && (
                <button
                  type="button"
                  onClick={() => {
                    // A fallback stands in for the tap that could not be
                    // made, so it does what that tap would have done.
                    if (fallback && show.id === 'start') return navigate('/student/session')
                    if (fallback && show.id === 'history') navigate('/student/practice')
                    if (fallback && show.id === 'studio-tab') return navigate('/student/studio')
                    // A teacher's tab step: the page opening is what moves it on.
                    if (fallback && TEACHER_FALLBACK_TO[show.id]) return navigate(TEACHER_FALLBACK_TO[show.id]!)
                    advance.current(show.id)
                  }}
                  className={`shrink-0 whitespace-nowrap ${show.big ? 'px-4 py-2.5 text-[15px]' : 'px-4 py-2 text-[14px]'} font-semibold`}
                  style={{ background: 'var(--clay-accent)', color: 'var(--clay-on-accent)', borderRadius: 'var(--clay-r-sm)' }}
                >
                  {show.button ?? 'Continue'}
                </button>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
