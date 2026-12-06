import { useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { usePlanStore } from '@/stores/planStore'

/**
 * Today's glimpse of the plan waiting for the next session. Nothing at all
 * when there isn't one. A tap opens the prep page, where it can be changed.
 */
export default function NextPlanCard() {
  const navigate = useNavigate()
  const items = usePlanStore((s) => s.next?.items)
  if (!items?.length) return null
  return (
    <button type="button" onClick={() => navigate('/student/session')} className="mt-2.5 w-full rounded-[var(--clay-r-md)] px-4 py-3 text-left"
      style={{ background: 'var(--clay-bg-deep)' }}>
      <span className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--clay-dim)' }}>Next practice</span>
        <span className="flex items-center gap-0.5 text-[12.5px] font-semibold" style={{ color: 'var(--clay-accent-ink)' }}>Edit <ChevronRight size={14} /></span>
      </span>
      <span className="mt-1.5 block space-y-1">
        {items.slice(0, 3).map((i) => (
          <span key={i.id} className="flex items-center gap-2 text-[14px] font-semibold" style={{ color: 'var(--clay-ink)' }}>
            <span className="h-[14px] w-[14px] shrink-0 rounded-full" style={{ border: '2px solid var(--clay-faint)' }} aria-hidden />
            <span className="truncate">{i.text}</span>
          </span>
        ))}
        {items.length > 3 && <span className="block pl-[22px] text-[12.5px]" style={{ color: 'var(--clay-dim)' }}>+ {items.length - 3} more</span>}
      </span>
    </button>
  )
}
