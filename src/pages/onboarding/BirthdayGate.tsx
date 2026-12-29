import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { Ask, BigButton, STAGE, Stage, TopBar } from '@/components/onboarding/stage'
import { useAuth } from '@/hooks/useAuth'
import { birthdayOf, isUnder13 } from '@/lib/family/age'
import { family, saveAge, saveAsk, savedAge, savedAsk, type Age, type Asked } from '@/lib/family/family'

/**
 * Before any sign-up: the birthday, asked the same way of everyone, with
 * nothing on screen about what it decides. Under 13, a parent is asked by
 * email and this screen waits; the account is made only after their yes.
 */
export default function BirthdayGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const { pathname } = useLocation()
  const [age, setAge] = useState<Age | null>(savedAge)
  const [asked, setAsked] = useState<Asked | null>(savedAsk)
  const [approved, setApproved] = useState(false)

  // Once there is an account, the next person on this device is asked afresh.
  useEffect(() => { if (user) saveAge(null) }, [user])

  // Part-way through the screens after the account.
  if (user) return children
  if (loading && localStorage.getItem('maestro_last_uid')) return null
  if (!age) return <BirthdayStep onDone={(a) => { saveAge(a); setAge(a) }} />
  if ('year' in age) return children
  // A studio is for teachers: a child carries on as a student.
  if (pathname !== '/start/setup') return <Navigate to="/start/setup" replace />
  if (approved) return children
  const keep = (a: Asked | null) => { saveAsk(a); setAsked(a) }
  if (!asked) return <ParentStep birthday={age.birthday} onAsked={keep} />
  return <Waiting asked={asked} onAsked={keep} onApproved={() => setApproved(true)} onGone={() => { keep(null); setAge(savedAge()) }} />
}

const field = (on: boolean) => ({ background: 'rgba(14,22,38,.55)', border: `2px solid ${on ? STAGE.sky : STAGE.ink3}`, color: STAGE.cream })
const ERR = '#FF8FA3'
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function BirthdayStep({ onDone }: { onDone: (a: Age) => void }) {
  const navigate = useNavigate()
  const [m, setM] = useState(0)
  const [d, setD] = useState(0)
  const [y, setY] = useState(0)
  const [error, setError] = useState('')
  const today = format(new Date(), 'yyyy-MM-dd')
  const years = useMemo(() => Array.from({ length: 110 }, (_, i) => new Date().getFullYear() - i), [])
  const ready = m > 0 && d > 0 && y > 0

  function next() {
    const b = birthdayOf(y, m, d, today)
    if (!b) { setError('That day isn’t on the calendar.'); return }
    onDone(isUnder13(b, today) ? { birthday: b } : { year: y, md: b.slice(5) })
  }
  const pick = (label: string, value: number, set: (n: number) => void, options: [number, string][]) => (
    <select value={value || ''} aria-label={label} onChange={(e) => { set(Number(e.target.value)); setError('') }}
      className="min-w-0 appearance-none rounded-[16px] px-2 py-3.5 text-center text-[17px] font-extrabold outline-none" style={field(value > 0)}>
      <option value="">{label}</option>
      {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  )
  return (
    <Stage>
      <TopBar progress={0.04} onBack={() => navigate('/start')} />
      <Ask mood="happy">When’s your birthday?</Ask>
      <div className="grid grid-cols-[1.5fr_1fr_1.2fr] gap-2.5">
        {pick('Month', m, setM, MONTHS.map((t, i) => [i + 1, t]))}
        {pick('Day', d, setD, Array.from({ length: 31 }, (_, i) => [i + 1, String(i + 1)]))}
        {pick('Year', y, setY, years.map((n) => [n, String(n)]))}
      </div>
      {error && <p className="mt-3 text-[13.5px] font-bold" style={{ color: ERR }}>{error}</p>}
      <div className="mt-auto pt-4"><BigButton disabled={!ready} onClick={next}>CONTINUE</BigButton></div>
    </Stage>
  )
}

function ParentStep({ birthday, onAsked }: { birthday: string; onAsked: (a: Asked) => void }) {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ok || busy) return
    setBusy(true); setError('')
    try {
      const { token, devLink } = await family<{ token: string; devLink?: string }>('ask', { birthday, email: email.trim() })
      onAsked({ token, email: email.trim(), devLink })
    } catch (err) { setError((err as Error).message); setBusy(false) }
  }
  return (
    <Stage>
      <TopBar progress={0.08} onBack={() => navigate('/start')} />
      <form className="flex flex-1 flex-col" onSubmit={submit}>
        <Ask mood="wink">Let’s ask your parent first!</Ask>
        <h2 className="mb-3 text-[26px] font-black">Your parent’s email</h2>
        <input type="email" autoComplete="off" autoCapitalize="none" placeholder="Email" aria-label="Your parent’s email" value={email} onChange={(e) => { setEmail(e.target.value); setError('') }}
          className="w-full rounded-[16px] px-4 py-3.5 text-[16px] font-bold outline-none" style={field(!!email)} />
        <p className="mt-2 text-[13px] font-semibold" style={{ color: STAGE.muted }}>We only email them about your account.</p>
        {error && <p className="mt-3 text-[13.5px] font-bold" style={{ color: ERR }}>{error}</p>}
        <div className="mt-auto pt-4"><BigButton type="submit" disabled={!ok || busy}>{busy ? 'SENDING…' : 'ASK MY PARENT'}</BigButton></div>
      </form>
    </Stage>
  )
}

function Waiting({ asked, onAsked, onApproved, onGone }: { asked: Asked; onAsked: (a: Asked) => void; onApproved: () => void; onGone: () => void }) {
  const [wait, setWait] = useState(30)
  const [editing, setEditing] = useState(false)
  const [email, setEmail] = useState(asked.email)
  const [said, setSaid] = useState('')
  const [error, setError] = useState('')

  // Asked again every few seconds while this screen is open, and at once
  // on coming back to it.
  useEffect(() => {
    let live = true
    const check = () => {
      if (document.hidden) return
      family<{ status: string }>('status', { token: asked.token }).then(({ status }) => {
        if (!live) return
        if (status === 'approved') onApproved()
        if (status === 'gone') onGone()
      }).catch(() => {})
    }
    check()
    const t = setInterval(check, 5000)
    document.addEventListener('visibilitychange', check)
    return () => { live = false; clearInterval(t); document.removeEventListener('visibilitychange', check) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked.token])
  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  async function send(to: string) {
    setError(''); setSaid(''); setWait(30)
    try {
      const { devLink } = await family<{ devLink?: string }>('resend', { token: asked.token, email: to })
      onAsked({ ...asked, email: to, devLink: devLink ?? asked.devLink })
      setEditing(false); setSaid('Sent!')
    } catch (e) { setError((e as Error).message) }
  }
  return (
    <Stage>
      <div className="flex flex-1 flex-col pt-3">
        <Ask mood="focused">Now we wait for your parent!</Ask>
        <h2 className="text-[26px] font-black leading-tight">Check with your parent</h2>
        {editing ? (
          <form onSubmit={(e) => { e.preventDefault(); void send(email.trim()) }} className="mt-4">
            <input type="email" autoCapitalize="none" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Your parent’s email"
              className="w-full rounded-[16px] px-4 py-3.5 text-[16px] font-bold outline-none" style={field(!!email)} />
            <div className="mt-3"><BigButton type="submit" disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}>SEND</BigButton></div>
          </form>
        ) : (
          <>
            <p className="mt-2 text-[15px] font-semibold leading-relaxed" style={{ color: STAGE.muted }}>
              We emailed <b style={{ color: STAGE.cream }}>{asked.email}</b>. When they say yes, you’re in.
            </p>
            <button type="button" disabled={wait > 0} onClick={() => void send(asked.email)} className="mt-5 self-start text-[14px] font-bold disabled:opacity-50" style={{ color: STAGE.sky }}>
              {wait > 0 ? `Send it again in ${wait}s` : 'Send it again'}
            </button>
            <button type="button" onClick={() => setEditing(true)} className="mt-3 self-start text-[14px] font-bold" style={{ color: STAGE.sky }}>Wrong email?</button>
          </>
        )}
        {said && <p className="mt-3 text-[14px] font-bold" style={{ color: STAGE.sky }}>{said}</p>}
        {error && <p className="mt-3 text-[13.5px] font-bold" style={{ color: ERR }}>{error}</p>}
        {asked.devLink && <a href={asked.devLink} target="_blank" rel="noreferrer" className="mt-4 break-all text-[12px]" style={{ color: STAGE.muted }}>Emulator: the parent’s link</a>}
      </div>
    </Stage>
  )
}
