import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Camera, Eye, EyeOff } from 'lucide-react'
import type { User } from 'firebase/auth'
import ImageCropper from '@/components/profile/ImageCropper'
import SocialButtons from '@/components/auth/SocialButtons'
import { Ask, BigButton, STAGE } from '@/components/onboarding/stage'
import type { SocialProvider } from '@/lib/firebase/auth'
import { checkAvatarFile, uploadAvatar } from '@/lib/firebase/avatar'
import { apiUrl } from '@/lib/native'
import { haptic } from '@/lib/haptics'

/**
 * The account part of the sign-up, shared by the student and teacher
 * setups: the email (or Google / Apple), the 6-digit code sent to it, a
 * password, then a photo. No account exists until the password: the code
 * is checked against the address alone (api/auth/code.js), and the
 * ticket it returns marks the new account's email confirmed.
 */

const field = (on: boolean) => ({ background: 'rgba(14,22,38,.55)', border: `2px solid ${on ? STAGE.sky : STAGE.ink3}`, color: STAGE.cream })
const ERR = '#FF8FA3'
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function codeApi(body: object, user?: User): Promise<{ sent?: boolean; verified?: boolean; ticket?: string; devCode?: string; error?: string }> {
  try {
    const r = await fetch(apiUrl('/api/auth/code'), {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(user ? { authorization: `Bearer ${await user.getIdToken()}` } : {}) },
      body: JSON.stringify(body),
    })
    return await r.json()
  } catch {
    return { error: 'No connection. Try again.' }
  }
}

function Terms({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="mt-3 flex items-start gap-2 text-[12px] font-semibold leading-relaxed" style={{ color: STAGE.muted }}>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-0.5" />
      <span>I agree to the <a className="underline" href="https://femataus.com/terms" target="_blank" rel="noreferrer">Terms</a> and acknowledge the <a className="underline" href="https://femataus.com/privacy" target="_blank" rel="noreferrer">Privacy Notice</a>.</span>
    </label>
  )
}

/** The email (a code goes to it), or Google / Apple instead. */
export function EmailStep({ ask, email: start, legal: legalStart, onSocial, onDone }: {
  ask: string
  email: string
  legal: boolean
  onSocial: (p: SocialProvider, legal: boolean) => Promise<void>
  onDone: (email: string, legal: boolean, devCode?: string) => void
}) {
  const [email, setEmail] = useState(start)
  const [legal, setLegal] = useState(legalStart)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ok = EMAIL.test(email.trim()) && legal

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!ok || busy) return
    setBusy(true)
    setError('')
    const address = email.trim()
    const r = await codeApi({ action: 'sendEmail', email: address })
    setBusy(false)
    // A code sent moments ago (Back, then Continue again) is still good.
    if (r.sent || /just sent/.test(r.error ?? '')) onDone(address, legal, r.devCode)
    else setError(r.error ?? 'Something went wrong. Try again.')
  }

  return (
    <form className="flex flex-1 flex-col" onSubmit={submit}>
      <Ask mood="excited">{ask}</Ask>
      <h2 className="mb-3 text-[26px] font-black">What's your email?</h2>
      <input type="email" autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)}
        className="w-full rounded-[16px] px-4 py-3.5 text-[16px] font-bold outline-none" style={field(!!email)} />
      <p className="mt-2 text-[13px] font-semibold" style={{ color: STAGE.muted }}>We'll send a 6-digit code to confirm it's yours.</p>
      <Terms on={legal} set={setLegal} />
      {error && <p className="mt-3 text-[13.5px] font-bold" style={{ color: ERR }}>{error}</p>}
      <SocialButtons dark run={(p) => onSocial(p, legal)} />
      <p className="mt-3 text-[13px] font-semibold" style={{ color: STAGE.muted }}>
        Already have an account? <Link to="/login" className="font-extrabold" style={{ color: STAGE.sky }}>Log in</Link>
      </p>
      <div className="mt-auto pt-4"><BigButton type="submit" disabled={!ok || busy}>{busy ? 'SENDING…' : 'SEND CODE'}</BigButton></div>
    </form>
  )
}

/** The 6-digit code from that email. */
export function CodeStep({ email, devCode, onDone }: { email: string; devCode?: string; onDone: (ticket: string) => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [wait, setWait] = useState(30)
  const [dev, setDev] = useState(devCode ?? '')

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  async function check(c: string) {
    if (busy) return
    setBusy(true)
    setError('')
    const r = await codeApi({ action: 'checkEmail', email, code: c })
    setBusy(false)
    if (r.ticket) { haptic('success'); onDone(r.ticket); return }
    setError(r.error ?? 'Something went wrong.')
    setCode('')
  }

  async function resend() {
    setError('')
    setWait(30)
    const r = await codeApi({ action: 'sendEmail', email })
    if (r.error) setError(r.error)
    if (r.devCode) setDev(r.devCode)
  }

  return (
    <div className="flex flex-1 flex-col">
      <Ask mood="happy">Check your email!</Ask>
      <h2 className="text-[26px] font-black leading-tight">Enter your code</h2>
      <p className="mt-2 text-[15px] font-semibold leading-relaxed" style={{ color: STAGE.muted }}>
        We sent a 6-digit code to <b style={{ color: STAGE.cream }}>{email}</b>.
      </p>
      <input
        value={code}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 6)
          setCode(v)
          if (v.length === 6) void check(v)
        }}
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label="6-digit code"
        placeholder="••••••"
        autoFocus
        disabled={busy}
        className="mt-5 w-full rounded-[16px] py-4 text-center text-[32px] font-extrabold tracking-[.4em] outline-none"
        style={{ background: STAGE.ink2, border: `1.5px solid ${error ? ERR : STAGE.ink3}`, color: STAGE.cream }}
      />
      {error && <p className="mt-2 text-[14px] font-semibold" style={{ color: ERR }}>{error}</p>}
      {dev && <p className="mt-2 text-[12px]" style={{ color: STAGE.muted }}>Emulator code: {dev}</p>}
      <button type="button" disabled={wait > 0} onClick={() => void resend()}
        className="mt-5 text-left text-[14px] font-bold disabled:opacity-50" style={{ color: STAGE.sky }}>
        {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
      </button>
      <p className="mt-2 text-[13px] font-semibold" style={{ color: STAGE.muted }}>Not there? Check your spam folder. Wrong email? Go back.</p>
      <div className="mt-auto pt-4"><BigButton disabled={code.length !== 6 || busy} onClick={() => void check(code)}>{busy ? 'CHECKING…' : 'CONFIRM'}</BigButton></div>
    </div>
  )
}

/** A password — and with it, the account. */
export function PasswordStep({ email, shownAs, ticket, create, onDone, button }: {
  email: string
  /** Under 13: the Femata ID they sign in with; there is no email to confirm. */
  shownAs?: string
  ticket: string
  /** Makes the account with this password. */
  create: (password: string) => Promise<User | null>
  onDone: () => void
  button: string
}) {
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const mismatch = again.length > 0 && again !== password
  const ok = password.length >= 8 && again === password

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!ok || busy) return
    setBusy(true)
    setError('')
    try {
      const user = await create(password)
      // The code entered a moment ago confirms this account's email. If
      // that fails, the app asks for a fresh code at the door instead.
      if (user) {
        const r = await codeApi({ action: 'claim', ticket }, user)
        if (r.verified) { await user.reload().catch(() => {}); await user.getIdToken(true).catch(() => {}) }
      }
      onDone()
    } catch (err: unknown) {
      const ex = err as { code?: string; message?: string }
      setError(ex.code === 'auth/email-already-in-use' ? 'That email already has an account. Log in instead.'
        : ex.code === 'auth/weak-password' ? 'Pick a stronger password: at least 8 characters.'
          : ex.message ?? 'Something went wrong. Try again.')
      setBusy(false)
    }
  }

  return (
    <form className="flex flex-1 flex-col" onSubmit={submit}>
      <Ask mood="excited">{shownAs ? 'Nice ID! Now a password.' : 'Email confirmed! Now a password.'}</Ask>
      <h2 className="mb-1 text-[26px] font-black">Choose a password</h2>
      <p className="mb-3 text-[14px] font-semibold" style={{ color: STAGE.muted }}>For {shownAs ?? email}</p>
      {/* The address again, for password managers to save with it. */}
      <input type={shownAs ? 'text' : 'email'} autoComplete="username" value={shownAs ?? email} readOnly hidden />
      <div className="flex flex-col gap-2.5">
        <div className="relative">
          <input type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="Password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)}
            autoFocus className="w-full rounded-[16px] py-3.5 pl-4 pr-12 text-[16px] font-bold outline-none" style={field(!!password)} />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}
            className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center" style={{ color: STAGE.muted }}>
            {show ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>
        <input type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="Re-enter password" value={again} onChange={(e) => setAgain(e.target.value)}
          aria-invalid={mismatch || undefined}
          className="w-full rounded-[16px] px-4 py-3.5 text-[16px] font-bold outline-none" style={{ ...field(!!again), ...(mismatch ? { borderColor: ERR } : {}) }} />
      </div>
      {mismatch && <p className="mt-2 text-[13px] font-bold" style={{ color: ERR }}>The passwords don't match yet.</p>}
      {error && <p className="mt-3 text-[13.5px] font-bold" style={{ color: ERR }}>{error}</p>}
      <div className="mt-auto pt-4"><BigButton type="submit" disabled={!ok || busy}>{busy ? 'CREATING…' : button}</BigButton></div>
    </form>
  )
}

/** A profile photo, optional. */
export function PhotoStep({ ask, initial, onDone }: { ask: string; initial: string; onDone: () => void }) {
  const pick = useRef<HTMLInputElement>(null)
  const [cropping, setCropping] = useState<File | null>(null)
  const [shown, setShown] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => { if (shown) URL.revokeObjectURL(shown) }, [shown])

  async function save(file: File) {
    setBusy(true)
    setError('')
    setShown(URL.createObjectURL(file))
    try {
      await uploadAvatar(file)
      haptic('success')
    } catch {
      setShown(null)
      setError('That photo did not upload. Try another, or skip for now.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <Ask mood="happy">{ask}</Ask>
      <button type="button" onClick={() => pick.current?.click()} aria-label="Choose a photo"
        className="mx-auto mt-6 grid h-[150px] w-[150px] place-items-center overflow-hidden rounded-full"
        style={{ background: STAGE.ink2, border: `3px dashed ${shown ? STAGE.sky : STAGE.ink3}` }}>
        {shown
          ? <img src={shown} alt="" className="h-full w-full object-cover" />
          : <span className="flex flex-col items-center gap-1.5 text-[13px] font-extrabold" style={{ color: STAGE.muted }}><Camera size={30} />{(initial || 'Photo').charAt(0).toUpperCase()}</span>}
      </button>
      <input ref={pick} type="file" accept="image/*" className="hidden" onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (!f) return
        const problem = checkAvatarFile(f)
        if (problem) { setError(problem); return }
        setCropping(f)
      }} />
      {error && <p className="mt-3 text-center text-[13.5px] font-bold" style={{ color: ERR }}>{error}</p>}
      <div className="mt-auto flex flex-col gap-1 pt-4">
        {shown
          ? <BigButton disabled={busy} onClick={onDone}>{busy ? 'SAVING…' : 'CONTINUE'}</BigButton>
          : <BigButton onClick={() => pick.current?.click()}>CHOOSE A PHOTO</BigButton>}
        {!shown && <BigButton kind="ghost" onClick={onDone}>SKIP FOR NOW</BigButton>}
      </div>
      {cropping && (
        <ImageCropper file={cropping} aspect={1} round outputWidth={800} title="Move and zoom your photo"
          onCancel={() => setCropping(null)} onDone={(f) => { setCropping(null); void save(f) }} />
      )}
    </div>
  )
}
