import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Check } from 'lucide-react'
import Femata from '@/components/femata/Femata'
import StreakFlame from '@/components/icons/StreakFlame'
import { useAuth } from '@/hooks/useAuth'
import { useStreak } from '@/hooks/useStreak'
import { useBadgeGate, useHoldMoment, useMomentStore } from '@/stores/momentStore'
import { useAuthStore } from '@/stores/authStore'
import { updateUserProfile } from '@/lib/firebase/teacher'
import { nextGoals } from '@/lib/onboarding/catalog'
import { roadStops } from '@/lib/streak/road'
import FlameRoad from './FlameRoad'
import { enableNotifications, notifyPermission } from '@/lib/notify/push'

/**
 * The streak commitment, on Today.
 *
 *  - First: once a streak has started and no goal is set yet (a new
 *    student after their first session, or anyone who has never picked
 *    one): "1 day streak!", then pick a goal and lock it in.
 *  - Each stop on the way (10 of 50): the flame road, today's stop lighting.
 *  - Every time the goal is reached: the road completed, and the next
 *    goal to commit to (never more than 50 days ahead).
 *
 * Counted as a moment on screen, so the tour and badge moments wait for it.
 */
type Mode = 'first' | 'reached' | 'stop'

/** The last stop celebrated, per device: `goal:day`, so each shows once. */
const stopKey = (uid: string) => `femata_road_stop_${uid}`
const seenStop = (uid: string) => { try { return localStorage.getItem(stopKey(uid)) } catch { return null } }

const LINES: Record<number, string> = {
  7: "A full week? Let's warm up!", 14: "14 days in a row? We've got this.", 30: 'A whole month! Habits start here.',
  50: '50 days?! Legend mode.', 100: 'One hundred days. Whoa.', 200: 'Two hundred! Unstoppable.', 365: 'A whole year of music!',
}
const lineFor = (d: number) => LINES[d] ?? `${d} days? Let's do it!`

export default function StreakGoalHost() {
  const { profile } = useAuth()
  const { pathname } = useLocation()
  const live = useStreak()
  const busy = useMomentStore((s) => s.open)
  // A badge won by the same session goes first.
  const badge = useBadgeGate((s) => s.state)
  const [open, setOpen] = useState<null | { mode: Mode; reached: number; from: number }>(null)

  const goal = profile?.streakGoal ?? 0
  const celebrated = profile?.streakGoalReached ?? 0
  const onToday = pathname === '/student' || pathname === '/student/'
  // The road starts where the last goal was reached (day 1 for the first).
  const from = Math.max(1, Math.min(celebrated, goal - 1))
  const uid = profile?.uid ?? ''
  const due: Mode | null = profile?.role !== 'student' ? null
    : !goal ? (live.current >= 1 && live.todayLit ? 'first' : null)
      : live.current >= goal && celebrated < goal ? 'reached'
        : live.todayLit && live.current > from && live.current < goal && roadStops(from, goal).includes(live.current)
          && seenStop(uid) !== `${goal}:${live.current}` ? 'stop' : null

  // Waits for Today, and for any other moment to finish first.
  useEffect(() => {
    if (!open && due && onToday && busy === 0 && badge === 'none') {
      // A breath after Today appears, and only if nothing else took the
      // screen in the meantime.
      const t = setTimeout(() => {
        if (useMomentStore.getState().open !== 0 || useBadgeGate.getState().state !== 'none') return
        if (due === 'stop') { try { localStorage.setItem(stopKey(uid), `${goal}:${live.current}`) } catch { /* private mode */ } }
        setOpen({ mode: due, reached: due === 'reached' ? goal : due === 'stop' ? live.current : 0, from })
      }, 900)
      return () => clearTimeout(t)
    }
  }, [open, due, onToday, busy, goal, badge, from, uid, live.current])

  useHoldMoment(!!open)
  return (
    <AnimatePresence>
    {open && profile && <GoalFlow
      key={open.mode + open.reached}
      mode={open.mode}
      reached={open.reached}
      from={open.from}
      goal={goal}
      streak={live.current}
      firstName={(profile.displayName ?? '').trim().split(/\s+/)[0]}
      onCommit={(days) => {
        if (!open) return
        const patch = open.mode === 'reached' ? { streakGoal: days, streakGoalReached: open.reached } : { streakGoal: days }
        const p = useAuthStore.getState().profile
        if (p) useAuthStore.getState().setProfile({ ...p, ...patch })
        void updateUserProfile(p?.uid ?? profile!.uid, patch).catch(() => {})
      }}
      onClose={() => setOpen(null)}
    />}
    </AnimatePresence>
  )
}

type Screen = 'intro' | 'pick' | 'locked' | 'stop'

function GoalFlow({ mode, reached, from, goal, streak, firstName, onCommit, onClose }: {
  mode: Mode; reached: number; from: number; goal: number; streak: number; firstName: string; onCommit: (days: number) => void; onClose: () => void
}) {
  const goals = useMemo(() => nextGoals(mode === 'reached' ? reached : 0), [mode, reached])
  const [screen, setScreen] = useState<Screen>(mode === 'stop' ? 'stop' : 'intro')
  // Where the new goal's road starts: the goal just reached, or today.
  const start = mode === 'reached' ? reached : Math.max(1, streak)

  // A stop on the way is one screen: it closes by itself, or on a tap.
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (screen !== 'stop') return
    const t = setTimeout(() => close.current(), 4200)
    return () => clearTimeout(t)
  }, [screen])
  const [pick, setPick] = useState(goals[Math.min(1, goals.length - 1)]?.days ?? 7)
  const hop = useRef(0)
  const [hopKey, setHopKey] = useState(0)

  function lockIn() {
    onCommit(pick)
    setScreen('locked')
    // The moment someone commits is the moment a reminder makes sense to
    // them: ask now (once; iOS never asks twice).
    void notifyPermission().then((p) => { if (p === 'prompt') void enableNotifications() })
    setTimeout(onClose, 4500)
  }

  return (
    <motion.div
      className="fixed inset-0 z-[70] flex flex-col"
      style={{ background: 'var(--clay-page)', color: 'var(--clay-ink)', fontFamily: 'var(--clay-font)', paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      role="dialog"
      aria-modal="true"
      aria-label="Streak goal"
    >
      <div className="relative mx-auto flex w-full max-w-[460px] flex-1 flex-col items-center px-5 pb-5 pt-6 text-center min-h-0">
        <AnimatePresence mode="wait">
          {screen === 'intro' && (
            <motion.div key="intro" className="flex w-full flex-1 flex-col items-center" initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -28 }} transition={{ duration: 0.3, ease: 'easeOut' }}>
              {mode === 'first' ? (
                <>
                  {/* The flame, words and Femata as one group in the middle (mt-auto … mb-auto), not split by a gap. */}
                  <motion.div className="mt-auto" initial={{ scale: 0.3, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ delay: 0.3, type: 'spring', stiffness: 200, damping: 13 }}>
                    <StreakFlame streak={Math.max(1, streak)} size={150} />
                  </motion.div>
                  <Rise delay={0.65}><div className="mt-2 text-[64px] font-black leading-none" style={{ color: '#F2852A' }}>{Math.max(1, streak)}</div></Rise>
                  <Rise delay={0.8}><div className="text-[26px] font-black" style={{ color: '#F2852A' }}>day streak!</div></Rise>
                  <Rise delay={1}><p className="mt-4 max-w-[300px] text-[15px] font-bold" style={{ color: 'var(--clay-dim)' }}>
                    A streak counts the days you've practiced in a row.
                  </p></Rise>
                  <Rise delay={1.25} className="mb-auto mt-8 flex flex-col items-center">
                    <Bubble>{streak <= 1 ? "Day one, done! Let's pick a goal." : "You're on a roll! Let's pick a goal."}</Bubble>
                    <Femata mood="proud" size={96} />
                  </Rise>
                </>
              ) : (
                <div className="my-auto w-full">
                  <FlameRoad kind="done" from={Math.max(1, Math.min(from, reached - 1))} goal={reached}
                    title={`${reached}-day goal complete!`}
                    line={`You did it${firstName ? `, ${firstName}` : ''}. ${reached} days in a row.`} />
                </div>
              )}
              <Rise delay={mode === 'first' ? 1.5 : 3} className="w-full">
                <PrimaryButton onClick={() => (goals.length ? setScreen('pick') : onClose())}>{mode === 'first' ? 'CONTINUE' : 'SET MY NEXT GOAL'}</PrimaryButton>
              </Rise>
            </motion.div>
          )}

          {screen === 'pick' && (
            <motion.div key="pick" className="flex w-full flex-1 flex-col items-center" initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -28 }} transition={{ duration: 0.3, ease: 'easeOut' }}>
              <h2 className="mt-4 text-[26px] font-black">{mode === 'first' ? 'How far will we go?' : 'Your next goal'}</h2>
              <p className="mb-5 mt-1 text-[14.5px] font-bold" style={{ color: 'var(--clay-dim)' }}>Choose a streak to aim for.</p>
              <div className="grid w-full grid-cols-2 gap-3">
                {goals.map((g, k) => {
                  const on = g.days === pick
                  return (
                    <button
                      key={g.days}
                      type="button"
                      aria-pressed={on}
                      onClick={() => { setPick(g.days); hop.current += 1; setHopKey(hop.current) }}
                      className="relative flex h-[136px] flex-col items-center justify-end rounded-[20px] px-2 pb-3 transition-[transform,background,border-color] duration-150 active:scale-[.97]"
                      style={{
                        border: `2px solid ${on ? '#3DB5F5' : 'var(--clay-line)'}`,
                        background: on ? 'rgba(61,181,245,.10)' : 'var(--clay-surface)',
                        transform: on ? 'translateY(-3px)' : 'none',
                      }}
                    >
                      <span
                        className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full transition-[opacity,transform] duration-200"
                        style={{ background: '#3DB5F5', color: '#fff', opacity: on ? 1 : 0, transform: on ? 'scale(1)' : 'scale(.4)' }}
                        aria-hidden
                      >
                        <Check size={14} strokeWidth={3.5} />
                      </span>
                      <StreakFlame streak={g.days} size={26 + k * 7} still={!on} />
                      <b className="mt-1 text-[28px] font-black leading-none" style={{ color: on ? '#1F8FD1' : 'var(--clay-ink)' }}>{g.days}</b>
                      <span className="text-[11px] font-extrabold uppercase tracking-[.08em]" style={{ color: 'var(--clay-dim)' }}>days</span>
                      <span className="mt-0.5 text-[13px] font-extrabold" style={{ color: 'var(--clay-dim)' }}>{g.label}</span>
                    </button>
                  )
                })}
              </div>
              <div className="mt-8 flex flex-col items-center">
                <Bubble><b style={{ color: '#1F8FD1' }}>{lineFor(pick)}</b></Bubble>
                <motion.div key={hopKey} animate={hopKey ? { y: [0, -14, 0] } : undefined} transition={{ duration: 0.35 }}>
                  <Femata mood="excited" tone="sunrise" size={96} />
                </motion.div>
              </div>
              <div className="flex-1" />
              <PrimaryButton onClick={lockIn}>LOCK IN MY GOAL</PrimaryButton>
            </motion.div>
          )}

          {screen === 'locked' && (
            <motion.button
              type="button"
              key="locked"
              onClick={onClose}
              aria-label="Close"
              className="flex w-full flex-1 flex-col items-center justify-center"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <FlameRoad kind="set" from={start} goal={pick} title={`${pick}-day goal set!`}
                line={mode === 'reached' ? `${start} down, ${pick - start} to go. See you tomorrow!` : `See you tomorrow${firstName ? `, ${firstName}` : ''}.`} />
            </motion.button>
          )}

          {screen === 'stop' && (
            <motion.button type="button" key="stop" onClick={onClose} aria-label="Close"
              className="flex w-full flex-1 flex-col items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <FlameRoad kind="stop" from={from} goal={goal} at={reached} title={`${reached} days in a row!`}
                line={`${goal - reached} more to your ${goal}-day goal.`} />
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

function Bubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative mb-3 max-w-[300px] rounded-[16px] px-4 py-2.5 text-[14.5px] font-bold" style={{ border: '2px solid var(--clay-line)', background: 'var(--clay-surface)' }}>
      {children}
      <span aria-hidden className="absolute -bottom-[9px] left-1/2 -ml-[7px] h-0 w-0" style={{ borderLeft: '7px solid transparent', borderRight: '7px solid transparent', borderTop: '8px solid var(--clay-line)' }} />
    </div>
  )
}

function PrimaryButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-4 w-full rounded-[16px] py-4 text-[14px] font-black tracking-[.12em] text-white transition-transform active:translate-y-[2px]"
      style={{ background: '#3DB5F5', boxShadow: '0 4px 0 #1F8FD1' }}
    >
      {children}
    </button>
  )
}

/** Fades and lifts in, after `delay` seconds. */
function Rise({ delay, className, children }: { delay: number; className?: string; children: React.ReactNode }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.45, ease: 'easeOut' }}>
      {children}
    </motion.div>
  )
}
