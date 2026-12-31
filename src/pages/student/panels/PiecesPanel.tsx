import { useState, useMemo } from 'react'
import { useForm, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Plus, Archive, Star, Crosshair, GraduationCap, Search } from 'lucide-react'
import Sticker from '@/components/stickers/Sticker'
import { format, parseISO, differenceInDays } from 'date-fns'
import { useAuth } from '@/hooks/useAuth'
import { usePracticeStore } from '@/stores/practiceStore'
import { derivePieceStats } from '@/lib/utils/pieces'
import { addPiece, updatePiece, deletePiece } from '@/lib/firebase/pieces'
import { getTheme } from '@/lib/utils/instruments'
import { Block } from '@/components/ui/Panel'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Textarea from '@/components/ui/Textarea'
import Modal from '@/components/ui/Modal'
import Badge from '@/components/ui/Badge'
import StarRating from '@/components/ui/StarRating'
import EmptyState from '@/components/common/EmptyState'
import Femata from '@/components/femata/Femata'
import type { InstrumentType, Piece } from '@/types'
import { teacherCallName } from '@/lib/utils/names'

const schema = z.object({
  title: z.string().min(1, 'Title required'),
  composer: z.string().optional(),
  difficulty: z.coerce.number().min(1).max(5),
  targetDate: z.string().optional(),
  notes: z.string().optional(),
})
type FormData = z.infer<typeof schema>

/** `adding`/`onAdding`: the Add sheet, when the page's own + opens it. */
export default function PiecesPanel({ adding, onAdding }: { adding?: boolean; onAdding?: (v: boolean) => void } = {}) {
  const { profile, user } = useAuth()
  const { pieces, sessions, addPiece: addPieceToStore } = usePracticeStore()
  const theme = getTheme(profile?.instrument as InstrumentType | undefined)
  const [ownOpen, setOwnOpen] = useState(false)
  const open = adding ?? ownOpen
  const setOpen = onAdding ?? setOwnOpen
  const [filter, setFilter] = useState<'active' | 'archived' | 'mastered'>('active')
  // iPad and Mac: a search box beside the filters.
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Piece | null>(null)
  // In a studio, a new piece is shared with the teacher unless switched off.
  const teacher = profile?.teacherId ? (teacherCallName(profile.teacherName) || 'your teacher') : null
  const [share, setShare] = useState(true)

  const { register, handleSubmit, reset, setValue, watch, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema) as Resolver<FormData>,
    defaultValues: { difficulty: 3 }
  })

  async function onSubmit(data: FormData) {
    const uid = profile?.uid ?? user?.uid
    if (!uid) return
    const pieceData = {
      title: data.title,
      composer: data.composer,
      difficulty: data.difficulty,
      status: 'active' as const,
      totalMinutes: 0,
      sessionCount: 0,
      completionPercentage: 0,
      confidenceHistory: [],
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      targetDate: data.targetDate,
      notes: data.notes,
      ...(teacher ? { sharedWithTeacher: share } : {}),
    }
    const id = await addPiece(uid, pieceData)
    addPieceToStore({ id, userId: uid, ...pieceData })
    reset()
    setShare(true)
    setOpen(false)
  }

  async function handleArchive(piece: Piece) {
    await updatePiece(piece.id, { status: piece.status === 'active' ? 'archived' : 'active' })
  }

  async function handleMaster(piece: Piece) {
    await updatePiece(piece.id, { status: 'mastered', completionPercentage: 100 })
  }

  const q = query.trim().toLowerCase()
  const filtered = pieces.filter((p) => p.status === filter && (!q || `${p.title} ${p.composer ?? ''}`.toLowerCase().includes(q)))

  const selectedStats = useMemo(
    () => (selected ? derivePieceStats(selected, sessions) : null),
    [selected, sessions]
  )

  const statusColors: Record<string, 'success' | 'warning' | 'info'> = {
    active: 'info', archived: 'warning', mastered: 'success'
  }

  return (
    <div>
      {/* Filter + add, as the panel's own toolbar rather than a floating row */}
      <Block first>
        {/* One row on a phone, not three: the filters share it (Add is up
            by the title there) and scroll sideways only if they must. The pills were 32px tall,
            which is below any reasonable thumb. */}
        <div className="flex items-center gap-2">
          <label className="hidden h-10 w-[260px] shrink-0 items-center gap-2 rounded-[12px] px-3 lg:flex xl:w-[320px]" style={{ background: 'var(--clay-bg)' }}>
            <Search size={16} aria-hidden="true" style={{ color: 'var(--clay-dim)' }} />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search pieces" aria-label="Search pieces"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none" style={{ color: 'var(--clay-ink)' }} />
          </label>
          <div className="-mx-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {(['active', 'mastered', 'archived'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className="min-h-[40px] flex-1 shrink-0 whitespace-nowrap rounded-full px-2 text-[13px] font-medium capitalize transition-all sm:flex-none sm:px-3.5 sm:text-sm"
                style={filter === f
                  ? { backgroundColor: theme.primary, color: 'var(--clay-on-accent)' }
                  : { color: 'var(--clay-dim)' }}
              >
                {/* A count only when there is one: three filters fit across a small phone. */}
                {(() => { const n = pieces.filter((p) => p.status === f).length; return n ? `${f} (${n})` : f })()}
              </button>
            ))}
          </div>
          <Button className="hidden shrink-0 lg:inline-flex" data-coach="add-piece" onClick={() => setOpen(true)}>
            <Plus size={16} />
            <span className="hidden sm:inline">Add piece</span>
            <span className="sr-only sm:hidden">Add piece</span>
          </Button>
        </div>
      </Block>

      {filtered.length === 0 ? (
        <Block>
          <EmptyState
            icon={<Sticker name="book" size={36} tone="accent" />}
            art={filter === 'active' ? <Femata mood="thinking" size={128} /> : undefined}
            title={filter === 'active' ? 'What are you learning?' : `No ${filter} pieces`}
            description={filter === 'active' ? "Add a piece and I'll help you track it." : `No pieces with ${filter} status yet.`}
            action={filter === 'active' ? { label: 'Add Your First Piece', onClick: () => setOpen(true) } : undefined}
          />
        </Block>
      ) : (
        /* A library is a list, so these are rows divided by hairlines
           rather than a grid of floating cards. Two columns of them on
           iPad and Mac, where one would leave half the screen empty. */
        <div className="lg:grid lg:grid-cols-2 lg:gap-3 lg:border-t lg:border-[var(--clay-line)] lg:p-4 xl:grid-cols-3">
          {filtered.map((piece) => {
            const stats = derivePieceStats(piece, sessions)
            return (
              <div
                key={piece.id}
                onClick={() => setSelected(piece)}
                className="cursor-pointer px-5 py-4 transition-colors sm:px-6 lg:rounded-[14px] lg:border lg:px-5"
                style={{ borderTop: '1px solid var(--clay-line)', borderColor: 'var(--clay-line)' }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold" style={{ color: 'var(--clay-ink)' }}>{piece.title}</p>
                    {piece.composer && <p className="text-xs" style={{ color: 'var(--clay-dim)' }}>{piece.composer}</p>}
                    {piece.addedBy === 'teacher' && (
                      <p className="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: 'var(--clay-accent-soft)', color: 'var(--clay-accent-ink)' }}>
                        <GraduationCap size={12} /> From {teacherCallName(piece.addedByName) || 'your teacher'}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="flex">
                      {Array.from({ length: 5 }, (_, n) => (
                        <Star
                          key={n}
                          size={10}
                          style={{ color: n < piece.difficulty ? 'var(--clay-butter)' : 'var(--clay-line)' }}
                          fill={n < piece.difficulty ? 'var(--clay-butter)' : 'none'}
                        />
                      ))}
                    </div>
                    <Badge variant={statusColors[piece.status]}>{piece.status}</Badge>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full" style={{ background: 'var(--clay-line)' }}>
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{ width: `${stats.completionPercentage}%`, backgroundColor: theme.primary }}
                    />
                  </div>
                  <span className="shrink-0 text-xs tabular-nums" style={{ color: 'var(--clay-dim)' }}>
                    {stats.completionPercentage}%
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" style={{ color: 'var(--clay-dim)' }}>
                  <span>{stats.totalMinutes} min total</span>
                  <span aria-hidden="true">·</span>
                  <span>{stats.sessionCount} sessions</span>
                  {stats.lastPractisedAt && <span className="ml-auto hidden lg:inline">{format(parseISO(stats.lastPractisedAt), 'MMM d')}</span>}
                  {piece.targetDate && (() => {
                    const daysLeft = differenceInDays(parseISO(piece.targetDate!), new Date())
                    const tone = daysLeft < 0 ? 'var(--clay-danger-fg)' : daysLeft <= 7 ? 'var(--clay-warning-fg)' : 'var(--clay-dim)'
                    return (
                      <>
                        <span aria-hidden="true">·</span>
                        <span style={{ color: tone }}>
                          <Crosshair size={11} className="-mt-px mr-1 inline" />
                          {format(parseISO(piece.targetDate!), 'MMM d')}
                          {daysLeft >= 0 ? ` · ${daysLeft}d left` : ' · Overdue'}
                        </span>
                      </>
                    )
                  })()}
                  {/* iPad and Mac: these live in the piece's own window, a tap away. */}
                  <span className="ml-auto flex gap-1 lg:hidden" onClick={(e) => e.stopPropagation()}>
                    {piece.status === 'active' && (
                      <Button size="sm" variant="ghost" onClick={() => handleMaster(piece)}><Star size={12} /> Master</Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => handleArchive(piece)}>
                      <Archive size={12} /> {piece.status === 'archived' ? 'Restore' : 'Archive'}
                    </Button>
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add New Piece">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Piece Title" placeholder="Moonlight Sonata" error={errors.title?.message} {...register('title')} />
          <Input label="Composer (optional)" placeholder="Ludwig van Beethoven" {...register('composer')} />
          <StarRating
            label="Difficulty"
            value={watch('difficulty')}
            onChange={(n) => setValue('difficulty', n, { shouldDirty: true })}
          />
          <Input label="Target Date (optional)" type="date" {...register('targetDate')} />
          <Textarea label="Notes (optional)" placeholder="Goals for this piece..." {...register('notes')} />
          {teacher && <ShareSwitch teacher={teacher} on={share} onChange={setShare} />}
          <Button type="submit" className="w-full" loading={isSubmitting}>Add piece</Button>
        </form>
      </Modal>

      {/* Piece detail modal */}
      {selected && selectedStats && (
        <Modal open={!!selected} onClose={() => setSelected(null)} title={selected.title} size="md">
          <div className="space-y-4">
            {selected.composer && <p className="text-[var(--clay-dim)] text-sm">{selected.composer}</p>}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[var(--clay-bg-deep)] rounded-xl p-3 text-center">
                <p className="text-2xl font-bold text-[var(--clay-ink)]">{selectedStats.totalMinutes}</p>
                <p className="text-xs text-[var(--clay-dim)]">Total Minutes</p>
              </div>
              <div className="bg-[var(--clay-bg-deep)] rounded-xl p-3 text-center">
                <p className="text-2xl font-bold text-[var(--clay-ink)]">{selectedStats.sessionCount}</p>
                <p className="text-xs text-[var(--clay-dim)]">Sessions</p>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-sm text-[var(--clay-faint)] mb-2">
                <span>Completion</span>
                <span>{selectedStats.completionPercentage}%</span>
              </div>
              <div className="h-2 bg-[var(--clay-line)] rounded-full overflow-hidden">
                <div className="h-full rounded-full" style={{ width: `${selectedStats.completionPercentage}%`, backgroundColor: theme.primary }} />
              </div>
            </div>
            {selectedStats.confidenceHistory.length > 0 && (
              <div>
                <p className="text-sm font-medium text-[var(--clay-faint)] mb-2">Confidence History</p>
                <div className="flex items-end gap-1 h-16">
                  {selectedStats.confidenceHistory.slice(-20).map((h, i) => (
                    <div key={i} className="flex-1 rounded-t" style={{ height: `${h.value * 10}%`, backgroundColor: theme.primary, opacity: 0.5 + (i / 40) }} title={`${h.date}: ${h.value}/10`} />
                  ))}
                </div>
              </div>
            )}
            {selected.notes && <p className="text-sm text-[var(--clay-dim)] italic">"{selected.notes}"</p>}
            {teacher && selected.addedBy !== 'teacher' && (
              <ShareSwitch
                teacher={teacher}
                on={!!selected.sharedWithTeacher}
                onChange={(on) => { setSelected({ ...selected, sharedWithTeacher: on }); void updatePiece(selected.id, { sharedWithTeacher: on }) }}
              />
            )}
            <div className="flex gap-2">
              {selected.status === 'active' && (
                <Button size="sm" onClick={() => { handleMaster(selected); setSelected(null) }} className="flex-1">
                  <Star size={14} /> Mark as Mastered
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => { handleArchive(selected); setSelected(null) }} className="flex-1">
                <Archive size={14} /> {selected.status === 'archived' ? 'Restore' : 'Archive'}
              </Button>
              <Button size="sm" variant="danger" onClick={async () => { await deletePiece(selected.id); setSelected(null) }}>
                Delete
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

/** Whether the teacher sees this piece. */
function ShareSwitch({ teacher, on, onChange }: { teacher: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-xl px-3.5 py-3" style={{ background: 'var(--clay-bg)' }}>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold" style={{ color: 'var(--clay-ink)' }}>Let {teacher} see this piece</span>
        <span className="block text-xs" style={{ color: 'var(--clay-dim)' }}>{teacher} sees the piece and how much you've practiced it.</span>
      </span>
      <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-[var(--clay-accent)]" checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}
