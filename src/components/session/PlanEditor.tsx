import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import type { PlanItem } from '@/types'
import { PLAN_MAX } from '@/lib/firebase/plans'
import { stepId, type Suggestion } from '@/lib/plan/suggest'

/**
 * The plan as a list you can edit: the steps, a line to add one, the
 * leftovers from last time offered back, and suggestions as chips. Shared
 * by the prep page and "Plan your next practice", so both feel the same.
 */
export default function PlanEditor({
  items, onChange, leftover, onLeftover, suggestions,
}: {
  items: PlanItem[]
  onChange: (items: PlanItem[]) => void
  /** Unticked steps from last time, while still undecided. */
  leftover?: PlanItem[]
  onLeftover?: (take: boolean) => void
  suggestions: Suggestion[]
}) {
  const [draft, setDraft] = useState('')
  const full = items.length >= PLAN_MAX
  const add = (step: PlanItem) => { if (!full) onChange([...items, step]) }
  const commit = () => {
    const text = draft.trim()
    if (!text) return
    add({ id: stepId(), text: text.slice(0, 120), source: 'own' })
    setDraft('')
  }
  const shown = suggestions.filter((s) => !items.some((i) => i.text.trim().toLowerCase() === s.text.trim().toLowerCase()))

  return (
    <div>
      {leftover && leftover.length > 0 && onLeftover && (
        <div className="mb-3 rounded-2xl px-3.5 py-3" style={{ background: 'var(--clay-warning-bg)' }}>
          <p className="text-[13.5px] font-semibold" style={{ color: 'var(--clay-ink)' }}>
            {leftover.length === 1 ? '1 step left over from last time' : `${leftover.length} steps left over from last time`}
          </p>
          <p className="mt-0.5 truncate text-[12.5px]" style={{ color: 'var(--clay-dim)' }}>{leftover.map((l) => l.text).join(' · ')}</p>
          <div className="mt-2.5 flex gap-2">
            <button type="button" onClick={() => onLeftover(true)} className="rounded-full px-3.5 py-1.5 text-[12.5px] font-bold"
              style={{ background: 'var(--clay-butter)', color: 'var(--clay-ink)' }}>
              {leftover.length === 1 ? 'Add it' : 'Add them'}
            </button>
            <button type="button" onClick={() => onLeftover(false)} className="rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold"
              style={{ background: 'var(--clay-surface)', color: 'var(--clay-dim)' }}>
              No thanks
            </button>
          </div>
        </div>
      )}

      <ul className="space-y-1">
        {items.map((it) => (
          <li key={it.id} className="flex min-h-[40px] items-center gap-2.5">
            <span className="h-[20px] w-[20px] shrink-0 rounded-full" style={{ border: '2px solid var(--clay-faint)' }} aria-hidden />
            <span className="min-w-0 flex-1 text-[15px] font-semibold" style={{ color: 'var(--clay-ink)' }}>{it.text}</span>
            <button type="button" aria-label={`Remove ${it.text}`} onClick={() => onChange(items.filter((x) => x.id !== it.id))}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ color: 'var(--clay-faint)' }}>
              <X size={16} />
            </button>
          </li>
        ))}
      </ul>

      {!full && (
        <div className="mt-1.5 flex items-center gap-2 rounded-2xl px-3" style={{ border: '1.5px dashed var(--clay-line)' }}>
          <Plus size={16} style={{ color: 'var(--clay-faint)' }} aria-hidden />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit() } }}
            onBlur={commit}
            maxLength={120}
            placeholder="Add a step…"
            aria-label="Add a step to your plan"
            className="h-11 min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none"
            style={{ color: 'var(--clay-ink)' }}
          />
        </div>
      )}

      {shown.length > 0 && !full && (
        <>
          <p className="mb-2 mt-4 text-[11px] font-bold uppercase tracking-[.1em]" style={{ color: 'var(--clay-dim)' }}>Suggestions</p>
          <div className="flex flex-wrap gap-1.5">
            {shown.map((s) => (
              <button key={s.id} type="button" onClick={() => add({ id: stepId(), text: s.text, source: s.source, ref: s.ref })}
                className="rounded-full px-3 py-1.5 text-[12.5px] font-semibold"
                style={s.fromTeacher
                  ? { background: 'var(--clay-accent-soft)', color: 'var(--clay-accent-ink)' }
                  : { background: 'var(--clay-bg-deep)', color: 'var(--clay-ink)' }}>
                {s.fromTeacher ? `From teacher: ${s.text}` : `+ ${s.text}`}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
