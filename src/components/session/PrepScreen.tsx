import { useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronLeft } from 'lucide-react'
import type { PlanItem } from '@/types'
import PlanEditor from './PlanEditor'
import { usePlanSuggestions } from './usePlanSuggestions'

const MINUTES = [15, 30, 60]

export interface PrepResult {
  mode: 'free' | 'timed'
  goalMin: number
  steps: PlanItem[]
  /** What the saved plan should hold now (edits kept even if the session is discarded). */
  keep: { items: PlanItem[]; leftover: PlanItem[] } | null
}

/**
 * Before the clock starts: free or timed practice, and the plan. Full
 * screen, every time a session begins. Opens with the plan made after the
 * last session, and offers back what was left unticked.
 */
export default function PrepScreen({
  dateLabel, planned, leftover, suggestMin, onBack, onStart,
}: {
  dateLabel: string
  planned: PlanItem[]
  leftover: PlanItem[]
  /** What's left of today's goal, in minutes (0 when it is met). */
  suggestMin: number
  onBack: () => void
  onStart: (r: PrepResult) => void
}) {
  const [mode, setMode] = useState<'free' | 'timed'>('free')
  const suggested = suggestMin > 0 ? Math.min(180, Math.max(5, Math.round(suggestMin / 5) * 5)) : 30
  const [goalMin, setGoalMin] = useState(suggested)
  const [custom, setCustom] = useState(!MINUTES.includes(suggested))
  const [items, setItems] = useState<PlanItem[]>(planned)
  const [left, setLeft] = useState<PlanItem[]>(leftover)
  const [edited, setEdited] = useState(false)
  const suggestions = usePlanSuggestions(items)

  const change = (next: PlanItem[]) => { setItems(next); setEdited(true) }
  const takeLeftover = (take: boolean) => {
    if (take) setItems((cur) => [...cur, ...left.filter((l) => !cur.some((c) => c.text === l.text))].slice(0, 20))
    setLeft([])
    setEdited(true)
  }
  const start = (withPlan: boolean) => onStart({
    mode,
    goalMin: mode === 'timed' ? Math.max(1, Math.min(600, goalMin)) : 0,
    steps: withPlan ? items : [],
    keep: edited ? { items, leftover: left } : null,
  })

  const card = (on: boolean): React.CSSProperties => on
    ? { background: 'var(--clay-accent-soft)', boxShadow: 'inset 0 0 0 2px var(--clay-accent)' }
    : { background: 'var(--clay-surface)', boxShadow: 'inset 0 0 0 1.5px var(--clay-line)' }

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      className="fixed inset-0 z-50 flex flex-col"
      style={{ background: 'var(--clay-page)', fontFamily: 'var(--clay-font)', color: 'var(--clay-ink)', paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* iPad and Mac: how you practise on the left, the plan on the right. */}
        <div className="mx-auto w-full max-w-md px-5 pb-6 pt-3 lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-start lg:gap-x-10 lg:px-8">
          <div className="lg:col-span-2">
          <div className="flex h-11 items-center justify-between">
            <button onClick={onBack} aria-label="Back — don't start" className="flex h-10 w-10 items-center justify-center rounded-full"
              style={{ background: 'var(--clay-bg-deep)' }}>
              <ChevronLeft size={20} />
            </button>
            <span className="text-[15px] font-medium" style={{ color: 'var(--clay-dim)' }}>{dateLabel}</span>
            <span className="w-10" />
          </div>
          <h1 className="mt-3 text-[27px] font-medium leading-tight">Get ready to practise</h1>
          </div>

          <div>
          <div className="mt-5 flex gap-2.5">
            <button type="button" aria-pressed={mode === 'free'} onClick={() => setMode('free')} className="flex-1 rounded-[var(--clay-r-md)] p-3 text-left" style={card(mode === 'free')}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--clay-accent-ink)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M10 2h4 M12 9v4l2.5 1.5" />
              </svg>
              <span className="mt-1.5 block text-[16px] font-semibold">Free practice</span>
            </button>
            <button type="button" aria-pressed={mode === 'timed'} onClick={() => setMode('timed')} className="flex-1 rounded-[var(--clay-r-md)] p-3 text-left" style={card(mode === 'timed')}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--clay-accent-ink)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <circle cx="12" cy="13" r="8" /><path d="M12 13V8.5 M12 13l3 2" /><path d="M12 5V2h4l-1 1.5 1 1.5h-4" fill="var(--clay-accent-ink)" />
              </svg>
              <span className="mt-1.5 block text-[16px] font-semibold">Timed practice</span>
            </button>
          </div>

          {mode === 'timed' && (
            <div className="mt-3">
              <div className="flex gap-1.5">
                {MINUTES.map((m) => {
                  const on = !custom && goalMin === m
                  return (
                    <button key={m} type="button" aria-pressed={on} onClick={() => { setCustom(false); setGoalMin(m) }}
                      className="h-9 rounded-full px-3.5 text-[13.5px] font-semibold"
                      style={on ? { background: 'var(--clay-accent)', color: 'var(--clay-on-accent)' } : { background: 'var(--clay-bg-deep)' }}>
                      {m} min
                    </button>
                  )
                })}
                {custom ? (
                  <label className="flex h-9 items-center gap-1 rounded-full px-3" style={{ boxShadow: 'inset 0 0 0 2px var(--clay-accent)' }}>
                    <input type="number" inputMode="numeric" min={1} max={600} autoFocus value={goalMin || ''}
                      onChange={(e) => setGoalMin(Math.max(0, Math.min(600, Number(e.target.value) || 0)))}
                      className="w-12 bg-transparent text-center text-[13.5px] font-semibold outline-none" aria-label="Minutes" />
                    <span className="text-[13px] font-medium" style={{ color: 'var(--clay-dim)' }}>min</span>
                  </label>
                ) : (
                  <button type="button" onClick={() => setCustom(true)} className="h-9 rounded-full px-3.5 text-[13.5px] font-semibold" style={{ background: 'var(--clay-bg-deep)' }}>
                    Custom
                  </button>
                )}
              </div>
              {suggestMin > 0 && (
                <button type="button" onClick={() => { setCustom(!MINUTES.includes(suggested)); setGoalMin(suggested) }}
                  className="mt-2 text-left text-[13px] font-medium" style={{ color: 'var(--clay-accent-ink)' }}>
                  ★ Suggested: {suggested} min — what's left of today's goal
                </button>
              )}
            </div>
          )}
          <p className="mt-4 hidden text-[13.5px] leading-relaxed lg:block" style={{ color: 'var(--clay-dim)' }}>
            {mode === 'timed'
              ? `Your timer counts down from ${goalMin || '…'} minutes. You'll get a gentle nudge at the end — keep going if you're on a roll.`
              : 'The clock counts up from zero. Practise as long as you like, and finish when you are done.'}
          </p>
          </div>

          <div data-coach="prep-plan" className="mt-6 lg:mt-5">
          <div className="mb-1 flex items-baseline justify-between">
            <span className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--clay-dim)' }}>My plan</span>
            {planned.length > 0 && !edited && (
              <span className="text-[12px] font-medium" style={{ color: 'var(--clay-accent-ink)' }}>Planned after your last session</span>
            )}
          </div>
          <PlanEditor items={items} onChange={change} leftover={left} onLeftover={takeLeftover} suggestions={suggestions} />
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-md shrink-0 px-5 pt-2 lg:grid lg:max-w-5xl lg:grid-cols-2 lg:gap-x-10 lg:px-8" style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom))' }}>
        <div className="lg:col-start-2">
        <button type="button" onClick={() => start(false)} className="mb-1.5 w-full py-2 text-[14px] font-medium" style={{ color: 'var(--clay-dim)' }}>
          Skip planning
        </button>
        <motion.button
          type="button"
          onClick={() => start(true)}
          whileTap={{ scale: 0.96 }}
          className="min-h-[58px] w-full text-[17px] font-bold"
          style={{ borderRadius: 'var(--clay-r-md)', background: 'var(--clay-accent)', color: 'var(--clay-on-accent)' }}
        >
          Start my practice session
        </motion.button>
        </div>
      </div>
    </motion.div>
  )
}
