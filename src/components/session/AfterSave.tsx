import { useState } from 'react'
import Modal from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Textarea from '@/components/ui/Textarea'
import StarRating from '@/components/ui/StarRating'
import { updatePiece } from '@/lib/firebase/pieces'
import { saveNextPlan } from '@/lib/firebase/plans'
import type { Piece, PlanItem } from '@/types'
import PlanEditor from './PlanEditor'
import { usePlanSuggestions } from './usePlanSuggestions'

/**
 * A piece added by name during the session, finished off after it: the
 * same details as adding one in the Library. Skip keeps just the name.
 */
export function FinishPieceSheet({ piece, onDone }: { piece: Piece; onDone: () => void }) {
  const [title, setTitle] = useState(piece.title)
  const [composer, setComposer] = useState(piece.composer ?? '')
  const [difficulty, setDifficulty] = useState(piece.difficulty || 3)
  const [targetDate, setTargetDate] = useState(piece.targetDate ?? '')
  const [notes, setNotes] = useState(piece.notes ?? '')
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    try {
      await updatePiece(piece.id, {
        title: title.trim() || piece.title,
        difficulty,
        ...(composer.trim() ? { composer: composer.trim() } : {}),
        ...(targetDate ? { targetDate } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      })
    } catch { /* kept with just its name; it can be finished in the Library */ }
    setBusy(false)
    onDone()
  }

  return (
    <Modal open onClose={onDone} title={`Finish adding ${piece.title}`}>
      <p className="-mt-1 mb-4 text-[13px]" style={{ color: 'var(--clay-dim)' }}>You started a new piece today. Its minutes are already saved.</p>
      <div className="space-y-4">
        <Input label="Piece Title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Input label="Composer (optional)" placeholder="Ludwig van Beethoven" value={composer} onChange={(e) => setComposer(e.target.value)} />
        <StarRating label="Difficulty" value={difficulty} onChange={setDifficulty} />
        <Input label="Target Date (optional)" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
        <Textarea label="Notes (optional)" placeholder="Goals for this piece..." value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Button className="w-full" loading={busy} onClick={() => void save()}>Save piece</Button>
        <button type="button" onClick={onDone} className="w-full py-1 text-[14px] font-semibold" style={{ color: 'var(--clay-dim)' }}>
          Skip — keep just the name
        </button>
      </div>
    </Modal>
  )
}

/**
 * After the celebration: "Plan your next practice?", then the plan itself.
 * Saved to practicePlans, where the next prep page finds it.
 */
export function PlanNextSheet({ uid, done, total, leftover, onDone }: {
  uid: string
  /** Today's plan, for the one-line summary. */
  done: number
  total: number
  leftover: PlanItem[]
  onDone: () => void
}) {
  const [stage, setStage] = useState<'ask' | 'edit'>('ask')
  const [items, setItems] = useState<PlanItem[]>([])
  const [left, setLeft] = useState<PlanItem[]>(leftover)
  const [busy, setBusy] = useState(false)
  const suggestions = usePlanSuggestions(items)

  async function save() {
    setBusy(true)
    try { await saveNextPlan(uid, { items, leftover: left }) } catch { /* offline: the write is queued */ }
    setBusy(false)
    onDone()
  }

  if (stage === 'ask') {
    return (
      <Modal open onClose={onDone} title="Plan your next practice?" size="sm">
        <p className="-mt-1 text-[14px]" style={{ color: 'var(--clay-dim)' }}>It'll be waiting when you start.</p>
        {total > 0 && (
          <p className="mt-3 rounded-2xl px-3.5 py-2.5 text-[13.5px] font-semibold" style={{ background: 'var(--clay-bg-deep)' }}>
            Today's plan: {done} of {total} done{leftover.length ? ` · ${leftover.length} carr${leftover.length === 1 ? 'ies' : 'y'} over` : ''}
          </p>
        )}
        <div className="mt-5 space-y-2">
          <Button className="w-full" onClick={() => setStage('edit')}>Plan it now</Button>
          <button type="button" onClick={onDone} className="w-full py-2 text-[14px] font-semibold" style={{ color: 'var(--clay-dim)' }}>Not now</button>
        </div>
      </Modal>
    )
  }

  return (
    <Modal open onClose={onDone} title="Next practice">
      <PlanEditor
        items={items}
        onChange={setItems}
        leftover={left}
        onLeftover={(take) => {
          if (take) setItems((cur) => [...cur, ...left.filter((l) => !cur.some((c) => c.text === l.text))].slice(0, 20))
          setLeft([])
        }}
        suggestions={suggestions}
      />
      <div className="mt-5 space-y-2">
        <Button className="w-full" loading={busy} disabled={!items.length && left.length === leftover.length} onClick={() => void save()}>Save for next time</Button>
        <button type="button" onClick={onDone} className="w-full py-2 text-[14px] font-semibold" style={{ color: 'var(--clay-dim)' }}>Skip</button>
      </div>
    </Modal>
  )
}
