import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { Download, KeyRound, Mic, Pause, Play, Trash2 } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import { family } from '@/lib/family/family'
import { ageOn } from '@/lib/family/age'

/**
 * An under-13's parent, with no account or password: everything here
 * opens from a private link we email them (api/_lib/family.js).
 *
 *   /parent#approve=…  their yes or no
 *   /parent#in=…       their child's data: see it, download it, stop, delete
 *   /parent            ask for that link
 *
 * The link's secret sits after the #, so it is never sent in a page
 * request or written to a server's log.
 */
export default function ParentPage() {
  const [how, token] = useLocation().hash.slice(1).split('=')
  useEffect(() => { document.title = 'Femata for parents' }, [])
  return (
    <div className="min-h-[100dvh] px-5 py-8" style={{ background: 'var(--clay-page)', color: 'var(--clay-ink)', fontFamily: 'var(--clay-font)' }}>
      <div className="mx-auto w-full max-w-[520px]">
        <div className="mb-6 flex items-center gap-3">
          <img src="/icon-192.png" alt="" className="h-11 w-11 rounded-[12px]" />
          <span className="text-[17px] font-bold">Femata for parents</span>
        </div>
        {how === 'approve' && token ? <Approve key={token} token={token} /> : how === 'in' && token ? <Kids key={token} link={token} /> : <AskLink />}
        <p className="mt-8 text-center text-[13px]" style={{ color: 'var(--clay-dim)' }}>
          <a href="https://femataus.com/privacy" className="underline">Privacy Notice</a> · help@femataus.com
        </p>
      </div>
    </div>
  )
}

const dim = { color: 'var(--clay-dim)' }
function Card({ children }: { children: ReactNode }) {
  return <section className="mb-4 rounded-[var(--clay-r-md)] p-5" style={{ background: 'var(--clay-surface)', border: '1px solid var(--clay-line)' }}>{children}</section>
}
const Wrong = ({ children }: { children: ReactNode }) => <p role="alert" className="mt-3 text-[14px] font-semibold" style={{ color: 'var(--clay-danger-fg, #c0392b)' }}>{children}</p>

/* ── The link, by email ── */
function AskLink({ why }: { why?: string }) {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState<{ devLink?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try { setSent(await family<{ devLink?: string }>('link', { email: email.trim() })) } catch (err) { setError((err as Error).message) }
    setBusy(false)
  }
  return (
    <Card>
      {why && <p className="mb-4 text-[15px] font-semibold">{why}</p>}
      <h1 className="text-[24px] font-bold">Your child’s account</h1>
      {sent ? (
        <>
          <p className="mt-2 text-[15px]" style={dim}>If <b>{email}</b> approved an account, a link is on its way. It works for an hour.</p>
          {sent.devLink && <a href={sent.devLink} className="mt-3 block break-all text-[12px]" style={dim}>Emulator: open the parent page</a>}
        </>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-4">
          <Input label="Your email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" className="w-full" size="lg" loading={busy} disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}>Email me my link</Button>
          {error && <Wrong>{error}</Wrong>}
        </form>
      )}
    </Card>
  )
}

/* ── Yes or no ── */
function Approve({ token }: { token: string }) {
  const [info, setInfo] = useState<{ status: string; age: number } | null>(null)
  const [error, setError] = useState('')
  const [adult, setAdult] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<'yes' | 'no' | null>(null)

  useEffect(() => {
    family<{ status: string; age: number }>('peek', { approve: token })
      .then((r) => { setInfo(r); if (r.status === 'approved') setDone('yes') })
      .catch((e) => setError(e.message))
  }, [token])

  async function answer(yes: boolean) {
    setBusy(true); setError('')
    try {
      await family(yes ? 'approve' : 'decline', { approve: token, adult })
      setDone(yes ? 'yes' : 'no')
    } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  if (!info) return error ? <AskLink why={error} /> : <Card><p className="text-[15px]" style={dim}>One moment…</p></Card>
  if (done === 'yes') return <Card><h1 className="text-[24px] font-bold">Approved</h1><p className="mt-2 text-[15px]" style={dim}>Your child can finish signing up on their device now. We’ll email you once more, with your parent page.</p></Card>
  if (done === 'no') return <Card><h1 className="text-[24px] font-bold">Done</h1><p className="mt-2 text-[15px]" style={dim}>We’ve deleted your email address and their birthday. No account was made.</p></Card>
  const row = (title: string, text: string) => <div className="py-3" style={{ borderTop: '1px solid var(--clay-line)' }}><p className="text-[15px] font-bold">{title}</p><p className="mt-0.5 text-[14.5px] leading-relaxed" style={dim}>{text}</p></div>
  return (
    <Card>
      <h1 className="text-[24px] font-bold leading-tight">Your child wants to use Femata</h1>
      <p className="mb-4 mt-2 text-[15px]" style={dim}>A music practice app. They told us they’re {info.age}, so we need your permission first.</p>
      {row('What we keep', 'Their first name, instrument, practice log and goals, notes, recordings and pictures they add, and basic device details that make the app work.')}
      {row('Who sees it', 'Only them and you. No friends, league, teacher or share links until they turn 13. We don’t sell it or show ads.')}
      {row('You stay in charge', 'See it, download it, stop it or delete it any time from your parent page.')}
      <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-[14px] p-3.5 text-[15px] font-semibold" style={{ background: 'var(--clay-bg)' }}>
        <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" style={{ accentColor: 'var(--clay-accent)' }} />
        I’m their parent or guardian, I’m 18 or older, and I agree to the Terms and Privacy Notice for them.
      </label>
      <Button className="mt-4 w-full" size="lg" disabled={!adult} loading={busy} onClick={() => void answer(true)}>Approve</Button>
      <Button variant="ghost" className="mt-1 w-full" disabled={busy} onClick={() => void answer(false)}>No, or this isn’t my child</Button>
      {error && <Wrong>{error}</Wrong>}
    </Card>
  )
}

/* ── Their child's data ── */
interface Kid {
  uid: string; name: string; id: string; status: 'approved' | 'stopped'; birthday: string; since: string; deletesOn?: string
  instrument: string; sessions: number; minutes: number; pieces: string[]; recordings: { id: string; name: string; date: string }[]
}
const day = (d: string) => format(parseISO(d), 'd MMM yyyy')

function Kids({ link }: { link: string }) {
  const [kids, setKids] = useState<Kid[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => family<{ kids: Kid[] }>('kids', { link }).then((r) => setKids(r.kids)).catch((e) => setError(e.message)), [link])
  useEffect(() => { void load() }, [load])
  if (!kids) return error ? <AskLink why={error} /> : <Card><p className="text-[15px]" style={dim}>One moment…</p></Card>
  if (!kids.length) return <Card><h1 className="text-[22px] font-bold">Nothing here</h1><p className="mt-2 text-[15px]" style={dim}>There’s no child’s account under your email.</p></Card>
  return <>{kids.map((k) => <KidCard key={k.uid} kid={k} link={link} reload={load} />)}</>
}

function KidCard({ kid, link, reload }: { kid: Kid; link: string; reload: () => Promise<void> }) {
  const [open, setOpen] = useState<'password' | 'stop' | 'delete' | null>(null)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [said, setSaid] = useState('')
  const [playing, setPlaying] = useState<{ id: string; url: string } | null>(null)
  const stopped = kid.status === 'stopped'
  const who = { link, uid: kid.uid }

  async function act(run: () => Promise<unknown>, then = '') {
    setBusy(true); setError(''); setSaid('')
    try { await run(); setOpen(null); setSaid(then) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  async function download() {
    const all = await family<object>('everything', who)
    const url = URL.createObjectURL(new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: `femata-${kid.id || 'child'}.json` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
  const stat = (n: string | number, l: string) => <div className="rounded-[14px] py-3 text-center" style={{ background: 'var(--clay-bg)' }}><p className="text-[20px] font-bold leading-none">{n}</p><p className="mt-1.5 text-[12px]" style={dim}>{l}</p></div>
  const button = (icon: ReactNode, label: string, onClick: () => void, danger = false) => (
    <button type="button" disabled={busy} onClick={onClick} className="flex min-h-[50px] w-full items-center gap-3 text-left text-[16px] font-semibold disabled:opacity-50"
      style={{ borderTop: '1px solid var(--clay-line)', color: danger ? 'var(--clay-danger-fg, #c0392b)' : 'var(--clay-ink)' }}>{icon}{label}</button>
  )

  return (
    <Card>
      <h1 className="text-[24px] font-bold">{kid.name}</h1>
      <p className="mt-1 text-[14.5px]" style={dim}>
        ID {kid.id} · {ageOn(kid.birthday, format(new Date(), 'yyyy-MM-dd'))} years old · <span className="capitalize">{kid.instrument}</span> · since {day(kid.since)}
      </p>
      {stopped && <p className="mt-3 rounded-[14px] px-4 py-3 text-[14.5px] font-semibold" style={{ background: 'var(--clay-accent-soft)' }}>Paused. {kid.name} can’t use Femata, and everything is deleted on {day(kid.deletesOn!)}.</p>}
      <div className="mt-4 grid grid-cols-4 gap-2">
        {stat(kid.sessions, 'sessions')}{stat(kid.minutes, 'minutes')}{stat(kid.pieces.length, 'pieces')}{stat(kid.recordings.length, 'recordings')}
      </div>
      {kid.pieces.length > 0 && <><h2 className="mt-5 text-[15px] font-bold">Pieces</h2><p className="mt-1 text-[14.5px] leading-relaxed" style={dim}>{kid.pieces.join(', ')}</p></>}
      {kid.recordings.length > 0 && (
        <>
          <h2 className="mt-5 text-[15px] font-bold">Recordings</h2>
          {kid.recordings.map((r) => (
            <div key={r.id} className="py-1.5">
              <button type="button" className="flex w-full items-center gap-3 py-1 text-left text-[15px]" aria-label={`Play ${r.name}`}
                onClick={() => void act(async () => setPlaying({ id: r.id, url: (await family<{ url: string }>('take', { ...who, id: r.id })).url }))}>
                <Mic size={18} style={{ color: 'var(--clay-accent)' }} /><span className="min-w-0 flex-1 truncate">{r.name}</span><span className="text-[13px]" style={dim}>{r.date && day(r.date)}</span>
              </button>
              {playing?.id === r.id && <audio controls autoPlay src={playing.url} className="mt-1 w-full" />}
            </div>
          ))}
        </>
      )}
      <div className="mt-5">
        {button(<Download size={19} />, 'Download their data', () => void act(download))}
        {!stopped && button(<KeyRound size={19} />, 'Set a new password', () => setOpen(open === 'password' ? null : 'password'))}
        {open === 'password' && (
          <form className="pb-4" onSubmit={(e) => { e.preventDefault(); void act(async () => { await family('password', { ...who, password }); setPassword('') }, 'New password saved.') }}>
            <Input label={`New password for ${kid.name}`} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button type="submit" className="mt-3 w-full" loading={busy} disabled={password.length < 8}>Save password</Button>
          </form>
        )}
        {stopped
          ? button(<Play size={19} />, 'Approve again', () => void act(async () => { await family('resume', who); await reload() }, `${kid.name} can use Femata again.`))
          : button(<Pause size={19} />, 'Stop my approval', () => setOpen(open === 'stop' ? null : 'stop'))}
        {open === 'stop' && (
          <Sure text={`${kid.name} is signed out and we stop collecting anything. After 30 days everything is deleted. You can approve again before then.`} yes="Stop my approval" busy={busy}
            onYes={() => void act(async () => { await family('stop', who); await reload() })} />
        )}
        {button(<Trash2 size={19} />, 'Delete the account now', () => setOpen(open === 'delete' ? null : 'delete'), true)}
        {open === 'delete' && (
          <Sure text={`This deletes ${kid.name}’s account, practice log, recordings and pictures for good. It can’t be undone.`} yes="Delete everything" busy={busy}
            onYes={() => void act(async () => { await family('remove', who); await reload() })} />
        )}
      </div>
      {said && <p className="mt-2 text-[14px] font-semibold" style={{ color: 'var(--clay-success-fg)' }}>{said}</p>}
      {error && <Wrong>{error}</Wrong>}
    </Card>
  )
}

const Sure = ({ text, yes, busy, onYes }: { text: string; yes: string; busy: boolean; onYes: () => void }) => (
  <div className="pb-4"><p className="mb-3 text-[14.5px] leading-relaxed" style={dim}>{text}</p><Button variant="danger" className="w-full" loading={busy} onClick={onYes}>{yes}</Button></div>
)
