import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import type { PlanItem } from '@/types'
import { PLAN_MAX } from '@/lib/firebase/plans'
import { completeName, linkStep, stepId, type Suggestion } from '@/lib/plan/suggest'
import { usePlanNames } from './usePlanSuggestions'
import { enterKey } from '@/lib/utils/typing'

/**
 * The plan as a list you can edit: the steps (tap one to change it), a
 * line to add one that finishes the name of a piece as you type, the
 * leftovers from last time offered back, and the teacher's work as chips.
 * Shared by the prep page, the session and "Plan your next practice".
 */
export default function PlanEditor({
  items, onChange, leftover, onLeftover, suggestions,
}: {
  items: PlanItem[]
  onChange: (items: PlanItem[]) => void
  /** Unticked steps from last time, while still undecided. */
  leftover?: PlanItem[]
  onLeftover?: (take: boolean) => void
  suggestions?: Suggestion[]
}) {
  const [draft, setDraft] = useState('')
  const names = usePlanNames()
  const full = items.length >= PLAN_MAX
  const add = (step: PlanItem) => { if (!full) onChange([...items, step]) }
  const commit = () => {
    const text = draft.trim()
    if (!text) return
    add(linkStep(stepId(), text.slice(0, 120), names))
    setDraft('')
  }
  // Google Docs-style: the rest of the name, grey, after what's typed. Tab, → or a tap takes it.
  const hit = completeName(draft, names)
  const ghost = hit?.rest ?? ''
  // Taken with the name's own capitals: "hu" becomes "Humoresque".
  const accept = () => { if (hit) setDraft((draft.slice(0, hit.start) + hit.name.text).slice(0, 120)) }
  const edit = (id: string, text: string) => onChange(items.map((x) => (x.id === id ? { ...x, text: text.slice(0, 120) } : x)))
  const settle = (id: string) => {
    const it = items.find((x) => x.id === id)
    if (!it) return
    const text = it.text.trim()
    onChange(text ? items.map((x) => (x.id === id ? linkStep(id, text, names) : x)) : items.filter((x) => x.id !== id))
  }
  // Pieces and categories now come up as you type; the teacher's work stays as chips.
  const shown = (suggestions ?? []).filter((s) => s.fromTeacher && !items.some((i) => i.text.trim().toLowerCase() === s.text.trim().toLowerCase()))

  return (
    <div>
      {leftover && leftover.length > 0 && onLeftover && (
        <div className="mb-3 rounded-2xl px-3.5 py-3" style={{ background: 'var(--clay-warning-bg)' }}>
          <p className="text-[13.5px] font-medium" style={{ color: 'var(--clay-ink)' }}>
            {leftover.length === 1 ? '1 step left over from last time' : `${leftover.length} steps left over from last time`}
          </p>
          <p className="mt-0.5 truncate text-[12.5px]" style={{ color: 'var(--clay-dim)' }}>{leftover.map((l) => l.text).join(' · ')}</p>
          <div className="mt-2.5 flex gap-2">
            <button type="button" onClick={() => onLeftover(true)} className="rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold"
              style={{ background: 'var(--clay-butter)', color: 'var(--clay-ink)' }}>
              {leftover.length === 1 ? 'Add it' : 'Add them'}
            </button>
            <button type="button" onClick={() => onLeftover(false)} className="rounded-full px-3.5 py-1.5 text-[12.5px] font-medium"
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
            <input value={it.text} onChange={(e) => edit(it.id, e.target.value)} onBlur={() => settle(it.id)}
              onKeyDown={(e) => { if (enterKey(e)) { e.preventDefault(); e.currentTarget.blur() } }}
              maxLength={120} aria-label="Plan step"
              className="h-9 min-w-0 flex-1 bg-transparent text-[15px] font-medium outline-none" style={{ color: 'var(--clay-ink)' }} />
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
          <div className="relative min-w-0 flex-1">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (enterKey(e)) { e.preventDefault(); commit() }
                else if (ghost && (e.key === 'Tab' || (e.key === 'ArrowRight' && e.currentTarget.selectionStart === draft.length))) { e.preventDefault(); accept() }
              }}
              onBlur={commit}
              maxLength={120}
              placeholder="Add a step…"
              aria-label="Add a step to your plan"
              autoComplete="off"
              className="h-11 w-full bg-transparent text-[15px] font-medium outline-none"
              style={{ color: 'var(--clay-ink)' }}
            />
            {ghost && (
              <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre text-[15px] font-medium">
                <span className="invisible">{draft}</span>
                <span className="pointer-events-auto cursor-pointer" style={{ color: 'var(--clay-faint)' }}
                  onPointerDown={(e) => { e.preventDefault(); accept() }}>{ghost}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {shown.length > 0 && !full && (
        <>
          <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--clay-dim)' }}>From your teacher</p>
          <div className="flex flex-wrap gap-1.5">
            {shown.map((s) => (
              <button key={s.id} type="button" onClick={() => add({ id: stepId(), text: s.text, source: s.source, ref: s.ref })}
                className="rounded-full px-3 py-1.5 text-[12.5px] font-medium"
                style={{ background: 'var(--clay-accent-soft)', color: 'var(--clay-accent-ink)' }}>
                From teacher: {s.text}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
