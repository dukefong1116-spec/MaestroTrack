import { useEffect, useState } from 'react'
import { takePendingInvite } from '@/lib/utils/pendingInvite'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { motion } from 'framer-motion'
import { signIn, getUserProfile, socialSignIn, socialProviders, sendSignInCode, signInWithCode } from '@/lib/firebase/auth'
import SocialButtons from '@/components/auth/SocialButtons'
import type { User } from 'firebase/auth'
import Input from '@/components/ui/Input'
import Femata from '@/components/femata/Femata'
import Button from '@/components/ui/Button'
import Avatar from '@/components/profile/Avatar'
import { lastLogin, forgetLogin } from '@/lib/lastLogin'
import { forgetAdultAge } from '@/lib/family/family'
import { isNativeApp } from '@/lib/native'
import { childEmail } from '@/lib/family/age'
import { cleanId, idProblem } from '@/lib/friends/ids'
import { useWide } from '@/hooks/useWide'
import type { InstrumentType } from '@/types'

const schema = z.object({
  // Under 13 sign in with their Femata ID.
  email: z.string().trim().refine((v) => z.string().email().safeParse(v).success || !idProblem(cleanId(v)), 'Enter your email or Femata ID'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})
type FormData = z.infer<typeof schema>

export default function LoginPage() {
  useEffect(forgetAdultAge, [])
  const navigate = useNavigate()
  // iPad and Mac: the brand on a blue half, the form on the other, social sign-in first.
  const wide = useWide()
  const [error, setError] = useState('')
  const { register, handleSubmit, setValue, setFocus, getValues, formState: { errors, isSubmitting } } = useForm<FormData>({ resolver: zodResolver(schema) })
  // Whoever last signed in here: their email filled in, only the password to type.
  const [last, setLast] = useState(lastLogin)
  /** What Firebase knows them by: an ID stands for the child's address. */
  const addressOf = (v: string) => (v.includes('@') ? v : childEmail(cleanId(v)))
  const byId = !!last && !last.email.includes('@')
  // Or a code to their email instead of the password.
  const [byCode, setByCode] = useState(false)
  const [codeTo, setCodeTo] = useState('')
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [devCode, setDevCode] = useState('')
  // Stay signed in on this device. Off: signed out when the browser closes.
  // (The iPhone app always remembers you, as apps do.)
  const [remember, setRemember] = useState(true)
  useEffect(() => {
    if (!last) return
    setValue('email', last.email)
    const t = setTimeout(() => setFocus('password'), 350)
    return () => clearTimeout(t)
  }, [last, setValue, setFocus])
  function notMe() {
    forgetLogin()
    setLast(null)
    setValue('email', '')
    setTimeout(() => setFocus('email'), 0)
  }

  async function onSubmit(data: FormData) {
    setError('')
    try {
      const user = await signIn(addressOf(data.email), data.password, isNativeApp || remember)
      await landOn(user)
    } catch (e: unknown) {
      const err = e as { code?: string; message?: string }
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
        // Signing in with Google once, on an email never confirmed, makes
        // Firebase drop that account's password (Google proves the address).
        setError(socialProviders.google
          ? "Invalid email or password. If you've used Continue with Google with this email, log in with Google or reset your password."
          : 'Invalid email or password.')
      } else if (err.code === 'auth/user-disabled') {
        setError('This account is paused. Ask your parent.')
      } else if (err.code === 'auth/too-many-requests') {
        setError('Too many attempts. Please wait and try again.')
      } else {
        setError(err.message ?? 'Sign-in failed. Please try again.')
      }
    }
  }

  async function sendCode() {
    setError('')
    const to = (last?.email ?? codeTo).trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { setError('Enter a valid email'); return }
    setBusy(true)
    try {
      const r = await sendSignInCode(to)
      setCodeTo(to); setSent(true); setDevCode(r.devCode ?? '')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send a code.')
    } finally { setBusy(false) }
  }

  async function useCode() {
    setError('')
    setBusy(true)
    try {
      await landOn(await signInWithCode(codeTo, code.trim(), isNativeApp || remember))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed. Please try again.')
    } finally { setBusy(false) }
  }

  /** Signed in, by any method: on to the right home (or the invitation). */
  async function landOn(user: User) {
    let role: string | null = null
    try {
      const profile = await getUserProfile(user.uid)
      role = profile?.role ?? null
    } catch { /* offline — fall through */ }
    if (!role) {
      try {
        const cached = localStorage.getItem(`maestro_profile_${user.uid}`)
        if (cached) role = JSON.parse(cached)?.role ?? null
      } catch { /* ignore */ }
    }
    if (!role) role = localStorage.getItem(`maestro_role_${user.uid}`)
    role = role ?? 'student'
    localStorage.setItem(`maestro_role_${user.uid}`, role)
    // Signed in from a teacher's invitation: finish that, not the
    // usual landing page. Teachers are sent on as normal — a teaching
    // account has no business claiming an invitation.
    const invited = role === 'teacher' ? null : takePendingInvite()
    navigate(invited ? `/join/${invited}` : role === 'teacher' ? '/teacher' : '/student')
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 lg:items-stretch lg:p-0" style={{ background: 'var(--clay-page)' }}>
      <div className="absolute inset-0 pointer-events-none lg:hidden" style={{ background: 'radial-gradient(ellipse at 60% 0%, rgba(232,80,58,.06) 0%, transparent 60%)' }} />
      {/* iPad and Mac: what Femata is, on a blue half beside the form. */}
      <div className="relative hidden w-1/2 flex-col p-12 lg:flex" style={{ background: 'var(--clay-accent)', color: '#fff' }}>
        <div className="flex items-center gap-3">
          <img src="/icon-192.png" alt="" className="h-11 w-11 rounded-[12px]" style={{ boxShadow: '0 6px 16px rgba(0,0,0,.15)' }} />
          <span className="text-[20px] font-bold">Femata</span>
        </div>
        <div className="flex flex-1 flex-col justify-center">
          <h1 className="text-[44px] font-bold leading-[1.08]">Practise a little.<br />Every day.</h1>
          <p className="mt-4 max-w-[440px] text-[17px] leading-relaxed" style={{ opacity: 0.9 }}>
            Time your practice, record takes, plan the next session and keep your streak going — with your teacher in the loop.
          </p>
        </div>
      </div>
      <div className="flex w-full items-center justify-center lg:w-1/2 lg:bg-[var(--clay-surface)] lg:p-12">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative w-full max-w-md"
      >
        <div className="text-center mb-8 lg:hidden">
          <div className="mb-3 flex justify-center"><Femata mood="happy" tone="pop" size={132} /></div>
          <h1 className="text-3xl font-bold" style={{ color: 'var(--clay-ink)' }}>Femata</h1>
          <p className="mt-2" style={{ color: 'var(--clay-dim)' }}>The practice intelligence platform for musicians</p>
        </div>

        <div className="rounded-2xl p-8 lg:!bg-transparent lg:p-0" style={{ background: 'var(--clay-surface)', border: 'none' }}>
          <h2 className="text-xl font-semibold mb-6 lg:mb-1.5 lg:text-[28px] lg:font-bold" style={{ color: 'var(--clay-ink)' }}>Welcome back</h2>
          <p className="mb-6 hidden text-[15px] lg:block" style={{ color: 'var(--clay-dim)' }}>Sign in to pick up where you left off.</p>
          {wide && <SocialButtons first run={async (p) => landOn(await socialSignIn(p))} />}

          {error && (
            <div className="mb-4 px-4 py-3 rounded-xl text-sm" style={{ background: 'var(--clay-accent-soft)', border: 'none', color: 'var(--clay-danger)' }}>
              {error}
            </div>
          )}

          {last && (
            <div className="mb-5 flex items-center gap-3 rounded-2xl p-3" style={{ background: 'var(--clay-bg)' }}>
              <Avatar src={last.avatar} name={last.name || last.email} instrument={last.instrument as InstrumentType | undefined} size={44} />
              <div className="min-w-0 flex-1">
                <p className="text-[11.5px] font-semibold uppercase tracking-[.08em]" style={{ color: 'var(--clay-dim)' }}>Last signed in as</p>
                <p className="truncate text-[15px] font-bold" style={{ color: 'var(--clay-ink)' }}>{last.name || last.email}</p>
                {last.name && <p className="truncate text-[12.5px]" style={{ color: 'var(--clay-dim)' }}>{last.email}</p>}
              </div>
              <button type="button" onClick={notMe} className="shrink-0 text-[13px] font-semibold" style={{ color: 'var(--clay-accent)' }}>Not you?</button>
            </div>
          )}
          {byCode ? (
            <div className="space-y-4">
              {!last && !sent && <Input label="Email" type="email" placeholder="you@example.com" autoComplete="username" value={codeTo} onChange={(e) => setCodeTo(e.target.value)} />}
              {sent ? (
                <>
                  <p className="text-[14px]" style={{ color: 'var(--clay-ink)' }}>If there’s a Femata account for <b>{codeTo}</b>, a 6-digit code is on its way. It lasts 10 minutes.</p>
                  {devCode && <p className="text-[12px]" style={{ color: 'var(--clay-dim)' }}>Emulator code: {devCode}</p>}
                  <Input label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
                  <Button type="button" className="w-full" size="lg" loading={busy} disabled={code.length !== 6} onClick={useCode}>Sign In</Button>
                  <button type="button" onClick={sendCode} disabled={busy} className="w-full text-center text-[13px] font-medium" style={{ color: 'var(--clay-accent)' }}>Send a new code</button>
                </>
              ) : (
                <Button type="button" className="w-full" size="lg" loading={busy} onClick={sendCode}>Email me a sign-in code</Button>
              )}
              <button type="button" onClick={() => { setByCode(false); setSent(false); setCode(''); setError('') }} className="w-full text-center text-[13px] font-medium" style={{ color: 'var(--clay-dim)' }}>Use my password instead</button>
            </div>
          ) : (
          <>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className={last ? 'hidden' : undefined}>
              <Input label="Email or Femata ID" type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" placeholder="you@example.com" autoComplete="username" error={errors.email?.message} {...register('email')} />
            </div>
            <Input label="Password" type="password" placeholder="••••••••" error={errors.password?.message} {...register('password')} />
            <div className="flex items-center justify-between">
              {!isNativeApp ? (
                <label className="flex cursor-pointer select-none items-center gap-2 text-sm" style={{ color: 'var(--clay-ink)' }}>
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4" style={{ accentColor: 'var(--clay-accent)' }} />
                  Remember me
                </label>
              ) : <span />}
              <Link to="/forgot-password" className="text-xs font-medium transition-colors" style={{ color: 'var(--clay-accent)' }}>
                Forgot password?
              </Link>
            </div>
            <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
              Sign In
            </Button>
          </form>
          {!byId && <button type="button" onClick={() => { setByCode(true); setCodeTo(getValues('email') ?? ''); setError('') }} className="mt-3 w-full text-center text-[13px] font-medium" style={{ color: 'var(--clay-accent)' }}>
            Email me a sign-in code instead
          </button>}
          </>
          )}
          {!wide && <SocialButtons run={async (p) => landOn(await socialSignIn(p))} />}

          <p className="text-center text-sm mt-6" style={{ color: 'var(--clay-dim)' }}>
            New here?{' '}
            <Link to="/start/setup" className="font-medium transition-colors" style={{ color: 'var(--clay-accent)' }}>
              Create an account
            </Link>
          </p>
        </div>
      </motion.div>
      </div>
    </div>
  )
}
