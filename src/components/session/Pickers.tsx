import { useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, Plus } from 'lucide-react'
import type { Piece, PracticeCategory } from '@/types'
import { enterKey } from '@/lib/utils/typing'

function PickerButton({ label, picked, onClick, coach, open }: { label: string; picked: boolean; onClick: () => void; coach: string; open: boolean }) {
  return (
    <button type="button" onClick={onClick} data-coach={coach} aria-expanded={open}
      className="flex h-10 min-w-0 max-w-[200px] items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold"
      style={picked
        ? { background: 'var(--clay-accent-soft)', color: 'var(--clay-accent-ink)' }
        : { background: 'var(--clay-surface)', color: 'var(--clay-dim)', boxShadow: 'inset 0 0 0 1.5px var(--clay-line)' }}>
      <span className="truncate">{label}</span>
      <ChevronDown size={14} className="shrink-0" />
    </button>
  )
}

/** Where a menu fits: below the buttons, or above them when the screen runs out first. */
type Fit = { up: boolean; maxH: number }

function Menu({ open, onClose, align, fit, children }: { open: boolean; onClose: () => void; align: 'left' | 'right'; fit: Fit; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <div className="fixed inset-0 z-[56]" onClick={onClose} aria-hidden />
          <motion.div
            initial={{ opacity: 0, y: fit.up ? 6 : -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: fit.up ? 6 : -6 }} transition={{ duration: 0.14 }}
            className={`absolute ${fit.up ? 'bottom-12' : 'top-12'} z-[57] w-[300px] max-w-[calc(100vw-40px)] overflow-y-auto rounded-[var(--clay-r-md)] p-2 ${align === 'left' ? 'left-0' : 'right-0'}`}
            style={{ maxHeight: fit.maxH, background: 'var(--clay-surface)', boxShadow: '0 16px 40px rgba(20,30,60,.22), 0 0 0 1px var(--clay-line)' }}
          >
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

/**
 * Piece and Category, as two simple buttons with a dropdown each. Each
 * counts from the moment you switch to it, and shows the minutes so far.
 * A new piece is added by name only — the rest is asked after saving.
 */
export default function Pickers({
  pieces, pieceIds, onPieces, onAddPiece, category, onCategory, categories, minutesIn, pieceMinutes,
}: {
  pieces: Piece[]
  pieceIds: string[]
  onPieces: (ids: string[]) => void
  onAddPiece: (title: string) => Promise<boolean>
  category: PracticeCategory | null
  onCategory: (c: PracticeCategory) => void
  categories: PracticeCategory[]
  minutesIn: (c: PracticeCategory) => number
  pieceMinutes: (id: string) => number
}) {
  const [menu, setMenuState] = useState<'piece' | 'category' | null>(null)
  const row = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<Fit>({ up: false, maxH: 400 })
  function setMenu(next: 'piece' | 'category' | null) {
    const r = row.current?.getBoundingClientRect()
    if (next && r) {
      const below = window.innerHeight - r.bottom - 16
      const above = r.top - 16
      const up = below < 280 && above > below
      setFit({ up, maxH: Math.max(160, Math.min(window.innerHeight * 0.52, up ? above : below)) })
    }
    setMenuState(next)
  }
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const picked = pieceIds.map((id) => pieces.find((p) => p.id === id)?.title).filter(Boolean) as string[]

  async function add() {
    const t = title.trim()
    if (!t || busy) return
    setBusy(true)
    const ok = await onAddPiece(t)
    setBusy(false)
    if (ok) { setTitle(''); setAdding(false) }
  }

  return (
    <div ref={row} className="relative flex justify-center gap-2.5">
      <PickerButton coach="session-pieces" open={menu === 'piece'} picked={picked.length > 0}
        label={picked.length ? picked.join(' + ') : 'Piece'} onClick={() => setMenu(menu === 'piece' ? null : 'piece')} />
      <PickerButton coach="session-categories" open={menu === 'category'} picked={!!category}
        label={category ?? 'Category'} onClick={() => setMenu(menu === 'category' ? null : 'category')} />

      <Menu open={menu === 'piece'} onClose={() => { setMenu(null); setAdding(false) }} align="left" fit={fit}>
        <p className="px-2.5 pb-1 pt-1.5 text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--clay-dim)' }}>Playing now</p>
        {pieces.map((p) => {
          const on = pieceIds.includes(p.id)
          const m = pieceMinutes(p.id)
          return (
            <button key={p.id} type="button" aria-pressed={on}
              onClick={() => { onPieces(on ? [] : [p.id]); setMenu(null) }}
              className="flex min-h-[42px] w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left"
              style={{ background: on ? 'var(--clay-bg-deep)' : 'transparent' }}>
              <span className="min-w-0 flex-1 text-[15px] font-medium leading-snug">{p.title}{p.composer ? <span style={{ color: 'var(--clay-dim)' }}> — {p.composer}</span> : null}</span>
              {m > 0 && <span className="shrink-0 text-[12px] font-medium tabular-nums" style={{ color: 'var(--clay-dim)' }}>{m}m</span>}
              {on && <Check size={18} strokeWidth={3} style={{ color: 'var(--clay-accent-ink)' }} />}
            </button>
          )
        })}
        <div className="mx-1 my-1.5 h-px" style={{ background: 'var(--clay-line)' }} />
        {adding ? (
          <div className="p-1.5">
            <div className="flex gap-2">
              <input autoFocus value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => { if (enterKey(e)) { e.preventDefault(); void add() } }}
                placeholder="Piece name" aria-label="New piece name"
                className="h-[42px] min-w-0 flex-1 rounded-xl bg-transparent px-3 text-[15px] font-medium outline-none"
                style={{ boxShadow: 'inset 0 0 0 2px var(--clay-accent)', color: 'var(--clay-ink)' }} />
              <button type="button" onClick={() => void add()} disabled={!title.trim() || busy}
                className="h-[42px] rounded-xl px-3.5 text-[14px] font-semibold disabled:opacity-50"
                style={{ background: 'var(--clay-accent)', color: 'var(--clay-on-accent)' }}>Add</button>
            </div>
            <p className="mt-1.5 text-[12px]" style={{ color: 'var(--clay-dim)' }}>Just the name for now. You'll fill in the rest after your session.</p>
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="flex h-[42px] w-full items-center gap-2.5 rounded-xl px-2.5 text-[15px] font-semibold" style={{ color: 'var(--clay-accent-ink)' }}>
            <Plus size={18} /> Add a new piece
          </button>
        )}
      </Menu>

      <Menu open={menu === 'category'} onClose={() => setMenu(null)} align="right" fit={fit}>
        {categories.map((c) => {
          const on = c === category
          const m = minutesIn(c)
          return (
            <button key={c} type="button" aria-pressed={on} onClick={() => { onCategory(c); setMenu(null) }}
              className="flex h-10 w-full items-center gap-2 rounded-xl px-2.5 text-left"
              style={{ background: on ? 'var(--clay-bg-deep)' : 'transparent' }}>
              <span className="flex-1 text-[15px] font-medium">{c}</span>
              {m > 0 && <span className="text-[12px] font-medium tabular-nums" style={{ color: 'var(--clay-dim)' }}>{m}m</span>}
              {on && <Check size={18} strokeWidth={3} style={{ color: 'var(--clay-accent-ink)' }} />}
            </button>
          )
        })}
      </Menu>
    </div>
  )
}
