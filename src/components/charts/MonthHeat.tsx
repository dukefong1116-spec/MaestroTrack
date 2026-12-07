import { useMemo } from 'react'
import { endOfMonth, format, getDay, startOfMonth } from 'date-fns'

/**
 * This month as a calendar: each day tinted by how much was practised —
 * solid at the daily goal, soft under it, blank when nothing. Monday first.
 */
export default function MonthHeat({ sessions, goal, now = new Date() }: {
  sessions: { date: string; durationMinutes: number }[]
  goal: number
  now?: Date
}) {
  const { cells, total, count } = useMemo(() => {
    const from = format(startOfMonth(now), 'yyyy-MM-dd'), to = format(endOfMonth(now), 'yyyy-MM-dd')
    const by = new Map<string, number>()
    let total = 0, count = 0
    for (const s of sessions) {
      const k = s.date.slice(0, 10)
      if (k < from || k > to) continue
      by.set(k, (by.get(k) ?? 0) + s.durationMinutes); total += s.durationMinutes; count++
    }
    const lead = (getDay(startOfMonth(now)) + 6) % 7
    const days = endOfMonth(now).getDate()
    const cells = [
      ...Array.from({ length: lead }, () => null),
      ...Array.from({ length: days }, (_, i) => {
        const key = `${from.slice(0, 8)}${String(i + 1).padStart(2, '0')}`
        return { day: i + 1, min: by.get(key) ?? 0, today: i + 1 === now.getDate() }
      }),
    ]
    return { cells, total, count }
  }, [sessions, now])

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="text-[15px] font-bold" style={{ color: 'var(--clay-ink)' }}>{format(now, 'MMMM')}</p>
        <p className="text-[12.5px] tabular-nums" style={{ color: 'var(--clay-dim)' }}>
          {Math.floor(total / 60) ? `${Math.floor(total / 60)} h ` : ''}{total % 60} min · {count} session{count === 1 ? '' : 's'}
        </p>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold" style={{ color: 'var(--clay-dim)' }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}
        {cells.map((c, i) => c === null ? <span key={i} /> : (
          <span key={i} title={`${c.min} min`} className="flex aspect-square items-center justify-center rounded-lg tabular-nums"
            style={{
              background: c.min >= goal ? 'var(--clay-accent)' : c.min > 0 ? 'var(--clay-bar-soft)' : 'var(--clay-bg)',
              color: c.min >= goal ? 'var(--clay-on-accent)' : 'var(--clay-ink)',
              boxShadow: c.today ? 'inset 0 0 0 2px var(--clay-accent-ink)' : undefined,
            }}>
            {c.day}
          </span>
        ))}
      </div>
      <div className="mt-2.5 flex gap-4 text-[11.5px]" style={{ color: 'var(--clay-dim)' }}>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: 'var(--clay-accent)' }} /> goal met</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: 'var(--clay-bar-soft)' }} /> under goal</span>
      </div>
    </div>
  )
}
