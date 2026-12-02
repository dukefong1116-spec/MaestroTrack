import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, RefreshCw } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { apiUrl } from '@/lib/native'

/**
 * /admin — the owner's view of who uses Femata (api/admin/stats.js).
 * Not linked from anywhere; the server answers only the accounts listed in
 * ADMIN_EMAILS, so anyone else who finds the address sees a refusal.
 */

interface Week { week: string; signups: number; practisers: number; sessions: number; minutes: number; recordings: number }
interface Person { name: string; email: string; role: string; instrument: string; joined: string; lastSeen: string; sessions8w: number; minutes8w: number; lastPractice: string }
interface Stats {
  at: string
  totals: { accounts: number; student: number; teacher: number; unknown: number; active7: number; active30: number; practised7: number; practised30: number; recordings: number }
  weeks: Week[]
  providers: Record<string, number>
  instruments: Record<string, number>
  people: Person[]
}

const card = { background: 'var(--clay-surface)', border: '1px solid var(--clay-line)', borderRadius: 'var(--clay-r-md)' }
const dim = { color: 'var(--clay-dim)' }

function Tile({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="p-4" style={card}>
      <p className="text-[12px] font-semibold" style={dim}>{label}</p>
      <p className="mt-1 text-[28px] font-bold leading-none tabular-nums" style={{ color: 'var(--clay-ink)' }}>{value}</p>
      {sub && <p className="mt-1.5 text-[11.5px]" style={dim}>{sub}</p>}
    </div>
  )
}

/** One weekly series as bars, the latest week on the right. */
function Bars({ title, weeks, pick, unit }: { title: string; weeks: Week[]; pick: (w: Week) => number; unit?: string }) {
  const max = Math.max(1, ...weeks.map(pick))
  return (
    <div className="p-4" style={card}>
      <p className="text-[13px] font-bold" style={{ color: 'var(--clay-ink)' }}>{title}</p>
      <div className="mt-3 flex h-28 items-end gap-1.5">
        {weeks.map((w) => (
          <div key={w.week} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`Week of ${w.week}: ${pick(w)}${unit ?? ''}`}>
            <span className="text-[10.5px] tabular-nums" style={dim}>{pick(w)}</span>
            <div className="w-full rounded-t-[5px]" style={{ height: `${(pick(w) / max) * 80}%`, minHeight: 2, background: 'var(--clay-accent)' }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5">
        {weeks.map((w) => <span key={w.week} className="flex-1 text-center text-[9.5px]" style={dim}>{w.week.slice(5)}</span>)}
      </div>
    </div>
  )
}

function Split({ title, counts }: { title: string; counts: Record<string, number> }) {
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1])
  const total = rows.reduce((a, [, n]) => a + n, 0) || 1
  return (
    <div className="p-4" style={card}>
      <p className="text-[13px] font-bold" style={{ color: 'var(--clay-ink)' }}>{title}</p>
      {rows.length === 0 && <p className="mt-2 text-[12px]" style={dim}>None yet.</p>}
      <div className="mt-2 space-y-1.5">
        {rows.map(([k, n]) => (
          <div key={k}>
            <div className="flex justify-between text-[12px]"><span className="capitalize" style={{ color: 'var(--clay-ink)' }}>{k}</span><span className="tabular-nums" style={dim}>{n}</span></div>
            <div className="mt-0.5 h-1.5 rounded-full" style={{ background: 'var(--clay-bg)' }}>
              <div className="h-full rounded-full" style={{ width: `${(n / total) * 100}%`, background: 'var(--clay-accent)' }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function AdminPage() {
  const { user } = useAuth()
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [filter, setFilter] = useState('')

  async function load() {
    if (!user) return
    setLoading(true)
    setError('')
    try {
      const r = await fetch(apiUrl('/api/admin/stats'), {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${await user.getIdToken()}` },
        body: '{}',
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || `Could not load (${r.status}).`)
      setStats(d as Stats)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load.')
    } finally {
      setLoading(false)
    }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load() }, [user?.uid])

  const people = useMemo(() => {
    const q = filter.trim().toLowerCase()
    return (stats?.people ?? []).filter((p) => !q || `${p.name} ${p.email} ${p.role} ${p.instrument}`.toLowerCase().includes(q))
  }, [stats, filter])

  const t = stats?.totals
  return (
    <div className="min-h-[100dvh] px-4 pb-16 sm:px-8" style={{ background: 'var(--clay-page)', color: 'var(--clay-ink)', paddingTop: 'calc(env(safe-area-inset-top) + 16px)' }}>
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-1 text-[13px] font-semibold" style={dim}><ChevronLeft size={16} /> Back</Link>
          <button type="button" onClick={() => void load()} disabled={loading} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold" style={{ background: 'var(--clay-bg)' }}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
        <h1 className="mt-4 text-[28px] font-bold">Who uses Femata</h1>
        <p className="mt-1 text-[12.5px]" style={dim}>
          Web and iPhone app together. Last eight weeks for activity{stats ? ` · updated ${new Date(stats.at).toLocaleString()}` : ''}.
        </p>

        {error && <p className="mt-6 rounded-xl px-4 py-3 text-[13px]" style={{ background: 'var(--clay-bg)', color: 'var(--clay-danger)' }}>{error}</p>}
        {!stats && !error && <p className="mt-6 text-[13px]" style={dim}>Loading…</p>}

        {stats && t && (
          <>
            <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Tile label="Accounts" value={t.accounts} sub={`${t.student} student${t.student === 1 ? '' : 's'} · ${t.teacher} teacher${t.teacher === 1 ? '' : 's'}${t.unknown ? ` · ${t.unknown} unfinished` : ''}`} />
              <Tile label="Opened the app, 7 days" value={t.active7} sub={`${t.active30} in 30 days`} />
              <Tile label="Practised, 7 days" value={t.practised7} sub={`${t.practised30} in 30 days`} />
              <Tile label="Recordings" value={t.recordings} sub="all time" />
            </div>

            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <Bars title="New accounts per week" weeks={stats.weeks} pick={(w) => w.signups} />
              <Bars title="People who practised, per week" weeks={stats.weeks} pick={(w) => w.practisers} />
              <Bars title="Practice minutes per week" weeks={stats.weeks} pick={(w) => w.minutes} unit=" min" />
              <Bars title="Recordings per week" weeks={stats.weeks} pick={(w) => w.recordings} />
            </div>

            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <Split title="Sign-in method" counts={stats.providers} />
              <Split title="Students' instruments" counts={stats.instruments} />
            </div>

            <div className="mt-3 p-4" style={card}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-bold">Everyone ({people.length})</p>
                <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search name, email, role"
                  className="w-56 rounded-full px-3 py-1.5 text-[12.5px] outline-none" style={{ background: 'var(--clay-bg)', color: 'var(--clay-ink)' }} />
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-[12.5px]">
                  <thead style={dim}>
                    <tr>{['Name', 'Email', 'Role', 'Instrument', 'Joined', 'Last opened', 'Last practice', 'Sessions (8 wk)', 'Minutes (8 wk)'].map((h) => <th key={h} className="pb-2 pr-3 font-semibold">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {people.map((p) => (
                      <tr key={`${p.email}-${p.joined}-${p.name}`} style={{ borderTop: '1px solid var(--clay-line)' }}>
                        <td className="py-2 pr-3 font-semibold">{p.name}</td>
                        <td className="py-2 pr-3" style={dim}>{p.email}</td>
                        <td className="py-2 pr-3 capitalize">{p.role}</td>
                        <td className="py-2 pr-3 capitalize">{p.instrument}</td>
                        <td className="py-2 pr-3 tabular-nums">{p.joined}</td>
                        <td className="py-2 pr-3 tabular-nums">{p.lastSeen}</td>
                        <td className="py-2 pr-3 tabular-nums">{p.lastPractice || '—'}</td>
                        <td className="py-2 pr-3 tabular-nums">{p.sessions8w}</td>
                        <td className="py-2 pr-3 tabular-nums">{p.minutes8w}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
