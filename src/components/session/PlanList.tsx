import { useState } from 'react'
import { motion } from 'framer-motion'
import { Check, ChevronDown, Plus } from 'lucide-react'
import { orderedSteps, type SessionStep } from '@/stores/sessionPlanStore'
import { haptic } from '@/lib/haptics'
import type { PlanItem } from '@/types'
import PlanEditor from './PlanEditor'

/**
 * The session's plan as a checklist under the title. Ticked steps stay,
 * crossed out and dimmer, at the bottom. Folded to one line when the open
 * tools need the room — tap it to see the whole list. Edit changes it
 * mid-session; with no plan, a small link starts one.
 */
export default function PlanList({ steps, folded, onToggle, onEdit }: { steps: SessionStep[]; folded: boolean; onToggle: (id: string) => void; onEdit: (items: PlanItem[]) => void }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  if (editing) {
    return (
      <div className="mt-2">
        <div className="mb-1 flex justify-between text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--clay-dim)' }}>
          <span>My plan</span>
          <button type="button" onClick={() => setEditing(false)} className="uppercase tracking-widest" style={{ color: 'var(--clay-accent-ink)' }}>Done</button>
        </div>
        <PlanEditor items={steps} onChange={onEdit} />
      </div>
    )
  }
  if (!steps.length) {
    return (
      <button type="button" onClick={() => setEditing(true)} className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: 'var(--clay-dim)' }}>
        <Plus size={14} /> Add a plan
      </button>
    )
  }
  const done = steps.filter((s) => s.done).length
  const label = `${done} of ${steps.length} done`
  const list = orderedSteps(steps)

  if (folded && !open) {
    const next = list.find((s) => !s.done)?.text ?? 'All done'
    return (
      <button type="button" onClick={() => setOpen(true)} aria-expanded={false}
        className="mt-2 flex h-11 w-full items-center gap-2.5 rounded-[var(--clay-r-md)] px-3.5 text-left" style={{ background: 'var(--clay-bg-deep)' }}>
        <span className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--clay-dim)' }}>My plan</span>
        <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{next}</span>
        <span className="text-[12.5px] font-semibold" style={{ color: 'var(--clay-accent-ink)' }}>{label}</span>
        <ChevronDown size={16} style={{ color: 'var(--clay-dim)' }} />
      </button>
    )
  }

  return (
    <div className="mt-2">
      <div className="flex w-full items-center justify-between gap-3 text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--clay-dim)' }}>
        <button type="button" onClick={() => setOpen(false)} disabled={!folded} className="flex-1 text-left uppercase tracking-widest">My plan</button>
        <span style={{ color: 'var(--clay-accent-ink)' }}>{label}</span>
        <button type="button" onClick={() => setEditing(true)} className="uppercase tracking-widest" style={{ color: 'var(--clay-accent-ink)' }}>Edit</button>
      </div>
      <ul className="mt-1">
        {list.map((s) => (
          <motion.li layout key={s.id} transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
            <button type="button" role="checkbox" aria-checked={s.done} onClick={() => { haptic(s.done ? 'tap' : 'select'); onToggle(s.id) }}
              className="flex min-h-[34px] w-full items-center gap-2.5 text-left">
              {s.done ? (
                <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--clay-butter)' }}>
                  <Check size={14} strokeWidth={3} color="#fff" />
                </span>
              ) : (
                <span className="h-[22px] w-[22px] shrink-0 rounded-full" style={{ border: '2px solid var(--clay-faint)' }} />
              )}
              <span className="text-[15px]" style={s.done ? { color: 'var(--clay-faint)', textDecoration: 'line-through' } : { fontWeight: 600 }}>{s.text}</span>
            </button>
          </motion.li>
        ))}
      </ul>
    </div>
  )
}
