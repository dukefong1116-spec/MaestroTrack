import { format, subDays } from 'date-fns'

export interface DayBar { key: string; label: string; minutes: number; today?: boolean }

/** The last `n` days (oldest first) as minutes a day, keyed like session dates (yyyy-MM-dd). */
export function lastDays(entries: { date: string; minutes: number }[], n: number, now = new Date()): DayBar[] {
  const by = new Map<string, number>()
  for (const e of entries) by.set(e.date.slice(0, 10), (by.get(e.date.slice(0, 10)) ?? 0) + e.minutes)
  return Array.from({ length: n }, (_, i) => {
    const d = subDays(now, n - 1 - i)
    const key = format(d, 'yyyy-MM-dd')
    return { key, label: n > 7 ? format(d, 'd') : format(d, 'EEEEE'), minutes: Math.round(by.get(key) ?? 0), today: i === n - 1 }
  })
}

/**
 * Minutes a day as bars, with the goal as a dashed line. Bars that reach
 * the goal are solid; the rest are the soft tint. Colours come from the
 * theme, so dark mode follows.
 */
export default function DayBars({ days, goal, height = 120 }: { days: DayBar[]; goal: number; height?: number }) {
  const top = Math.max(goal * 1.25, ...days.map((d) => d.minutes), 1)
  return (
    <div>
      <div className="relative flex items-end gap-1.5" style={{ height }}>
        {goal > 0 && (
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed"
            style={{ bottom: `${(goal / top) * 100}%`, borderColor: 'var(--clay-dim)', opacity: 0.5 }}
            aria-hidden
          />
        )}
        {days.map((d) => (
          <div key={d.key} className="flex h-full min-w-0 flex-1 items-end" title={`${d.minutes} min`}>
            <div
              className="w-full rounded-md"
              style={{
                height: `${Math.max(d.minutes > 0 ? 4 : 2, (d.minutes / top) * 100)}%`,
                background: d.minutes >= goal && goal > 0 ? 'var(--clay-accent)' : 'var(--clay-bar-soft, var(--clay-bg-deep))',
                boxShadow: d.today ? '0 0 0 2px var(--clay-accent)' : undefined,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5">
        {days.map((d) => (
          <span key={d.key} className="min-w-0 flex-1 text-center text-[11px] font-semibold tabular-nums" style={{ color: d.today ? 'var(--clay-ink)' : 'var(--clay-dim)' }}>
            {d.label}
          </span>
        ))}
      </div>
    </div>
  )
}
