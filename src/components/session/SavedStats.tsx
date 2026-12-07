import { piecesOf, minutesOnPiece } from '@/lib/utils/sessionPieces'
import type { PracticeSession, Piece } from '@/types'

/**
 * What the session added up to, in the celebration on wide screens:
 * practised against today's goal, plan steps ticked, takes, and the time
 * on each piece. Hidden on phones, where the card stays as it was.
 */
export default function SavedStats({ session, minutesToday, goal, done, total, takes, pieces }: {
  session: PracticeSession
  minutesToday: number
  goal: number
  done: number
  total: number
  takes: number
  pieces: Pick<Piece, 'id' | 'title'>[]
}) {
  const tiles: [string, string, string][] = [
    ['Today', `${minutesToday} min`, goal > 0 ? (minutesToday >= goal ? `goal ${goal} min ✓` : `goal ${goal} min`) : 'practised'],
    ...(total > 0 ? [['Plan', `${done} of ${total}`, 'steps ticked off'] as [string, string, string]] : []),
    ['Takes', String(takes), takes === 1 ? 'recording' : 'recordings'],
  ]
  const rows = piecesOf(session)
    .map((id) => ({ title: pieces.find((p) => p.id === id)?.title, min: minutesOnPiece(session, id) }))
    .filter((r): r is { title: string; min: number } => !!r.title)
  return (
    <div className="mt-5 hidden text-left lg:block">
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}>
        {tiles.map(([k, v, sub]) => (
          <div key={k} className="rounded-2xl px-3 py-2.5" style={{ background: 'var(--clay-bg)' }}>
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--clay-dim)' }}>{k}</p>
            <p className="text-[18px] font-bold tabular-nums" style={{ color: 'var(--clay-ink)' }}>{v}</p>
            <p className="text-[11.5px]" style={{ color: 'var(--clay-dim)' }}>{sub}</p>
          </div>
        ))}
      </div>
      {rows.length > 0 && (
        <div className="mt-2 rounded-2xl px-3 py-1" style={{ background: 'var(--clay-bg)' }}>
          {rows.map((r) => (
            <p key={r.title} className="flex justify-between py-1.5 text-[13px]" style={{ color: 'var(--clay-ink)' }}>
              <span className="truncate">{r.title}</span>
              <span className="shrink-0 tabular-nums" style={{ color: 'var(--clay-dim)' }}>{r.min} min</span>
            </p>
          ))}
        </div>
      )}
    </div>
  )
}
