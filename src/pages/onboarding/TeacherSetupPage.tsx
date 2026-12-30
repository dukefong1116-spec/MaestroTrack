import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import QRCode from '@/components/ui/QRCode'
import { Ask, BigButton, Choice, STAGE, Stage, TapToCommit, TopBar } from '@/components/onboarding/stage'
import Confetti from '@/components/celebration/Confetti'
import { InstrumentStep, WelcomeBurst, WidgetStep } from '@/pages/onboarding/SetupPage'
import { instrumentFields } from '@/lib/onboarding/catalog'
import { signUp, socialSignUp, type SocialProvider } from '@/lib/firebase/auth'
import { CodeStep, EmailStep, PasswordStep, PhotoStep } from '@/components/onboarding/AccountSteps'
import { saveStudioSettings } from '@/lib/firebase/studio'
import { createInvite, type NewInvite } from '@/lib/firebase/invites'
import { DEFAULT_LESSON_TYPES } from '@/lib/studio/settings'
import { enableNotifications } from '@/lib/notify/push'
import { isNativeApp } from '@/lib/native'
import { useAuth } from '@/hooks/useAuth'
import { savedAge } from '@/lib/family/family'

/**
 * A teacher's first run, on the same night stage as a student's (SetupPage):
 * one question a screen, Femata asking. Their name as students will see
 * it, the studio's name (with a preview of how it looks to a student),
 * what they teach, a usual lesson and its price (so Billing works from
 * the first day), then the account — asked last, once they have put
 * something in. After it: a photo, holding to open the studio, the
 * welcome, a first invitation, notifications and (in the iPhone app) the
 * widget. The teacher tutorial carries on in the app.
 *
 * Answers are kept for the visit (sessionStorage), so a reload mid-way
 * does not start over.
 */
type Step = 'name' | 'studio' | 'teach' | 'lesson' | 'email' | 'code' | 'password' | 'photo' | 'commit' | 'welcome' | 'invite' | 'notify' | 'widget'
const ORDER: Step[] = ['name', 'studio', 'teach', 'lesson', 'email', 'code', 'password', 'photo', 'commit', 'welcome', 'invite', 'notify', ...(isNativeApp ? ['widget' as const] : [])]

interface Answers {
  name: string; studio: string; picked: string[]; other: string; minutes: number; price: string
  /** The account: its email, the Terms ticked, and the ticket its code earned. */
  email: string; legal: boolean; ticket: string; devCode?: string
}
const START: Answers = { name: '', studio: '', picked: [], other: '', minutes: 30, price: '', email: '', legal: false, ticket: '' }
const KEY = 'femata_studio_setup'
const LENGTHS = [30, 45, 60]

/** The birthday's month and day from the first screen, for a celebration. */
function birthdayMd(): { birthMonthDay?: string } {
  const age = savedAge()
  return age && 'md' in age && age.md ? { birthMonthDay: age.md } : {}
}

function load(): { step: Step; a: Answers } {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    if (saved?.a && ORDER.includes(saved.step)) return { step: saved.step, a: { ...START, ...saved.a } }
  } catch { /* nothing kept, or no storage */ }
  return { step: 'name', a: START }
}

const TITLE = /^(ms|mrs|mr|miss|dr|prof)\.?$/i
/** "Ms Harper" → "Harper"; "Duke" → "Duke": the word a studio is usually named after. */
function studioWord(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  return (TITLE.test(words[0] ?? '') ? words[words.length - 1] : words[0]) ?? ''
}
/** What Femata calls them: "Ms Harper" stays whole; "Duke Fong" → "Duke". */
function callName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  return TITLE.test(words[0] ?? '') ? words.join(' ') : words[0] ?? ''
}

const input = (on: boolean) => ({ background: 'rgba(14,22,38,.55)', border: `2px solid ${on ? STAGE.sky : STAGE.ink3}`, color: STAGE.cream })
const fieldCls = 'w-full rounded-[16px] px-4 py-3.5 text-[18px] font-extrabold outline-none placeholder:font-bold'

export default function TeacherSetupPage() {
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const initial = useMemo(load, [])
  const [step, setStep] = useState<Step>(initial.step)
  const [burstAt, setBurstAt] = useState<{ x: number; y: number } | null>(null)
  const [a, setA] = useState<Answers>(initial.a)
  const [dir, setDir] = useState(1)
  const set = (patch: Partial<Answers>) => setA((x) => ({ ...x, ...patch }))

  useEffect(() => {
    try { sessionStorage.setItem(KEY, JSON.stringify({ step, a })) } catch { /* fine without it */ }
  }, [step, a])

  // Someone already signed in has nothing to set up here — unless they
  // are partway through the screens after the account (photo onwards).
  const accountMade = ORDER.indexOf(step) > ORDER.indexOf('password')
  useEffect(() => {
    if (user && !accountMade) navigate(profile?.role === 'student' ? '/student' : '/teacher', { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const go = (to: Step) => { setDir(ORDER.indexOf(to) >= ORDER.indexOf(step) ? 1 : -1); setStep(to) }
  const next = () => {
    const at = ORDER.indexOf(step)
    if (at === ORDER.length - 1) return finish()
    go(ORDER[at + 1])
  }
  const back = step === 'name' ? () => navigate('/start') : accountMade ? undefined : () => go(ORDER[ORDER.indexOf(step) - 1])
  const progress = (ORDER.indexOf(step) + 1) / ORDER.length
  const picks = useMemo(() => {
    const other = a.other.trim()
    return other ? [...a.picked, other] : a.picked
  }, [a.picked, a.other])
  const word = studioWord(a.name)
  const studio = a.studio.trim() || (word ? `${word}'s Studio` : 'Your studio')

  function finish() {
    try { sessionStorage.removeItem(KEY) } catch { /* fine */ }
    navigate('/teacher', { replace: true })
  }

  /** The setup's answers, for whichever way the account is made. */
  function newAccount(legalAccepted: boolean) {
    const fields = instrumentFields(picks)
    return {
      studioName: studio,
      instrument: fields.instrument,
      legalAccepted,
      extra: { instruments: fields.instruments, ...birthdayMd(), ...(fields.instrumentName ? { instrumentName: fields.instrumentName } : {}) },
    }
  }

  async function opened(uid: string) {
    localStorage.setItem(`maestro_role_${uid}`, 'teacher')
    // The usual lesson and its price: the other lengths priced in
    // proportion, so Billing has a price for whichever one a student has.
    const price = Number(a.price)
    await saveStudioSettings(uid, {
      defaultLessonMinutes: a.minutes,
      ...(price > 0 ? {
        lessonTypes: DEFAULT_LESSON_TYPES.map((t) => ({ ...t, priceCents: Math.round((price * t.minutes) / a.minutes) * 100 })),
      } : {}),
    }).catch((err) => console.warn('[setup] could not save the lesson settings', err))
  }

  /** Google or Apple: no code or password. One that already has an account just goes home. */
  async function social(p: SocialProvider, legal: boolean) {
    if (!legal) throw new Error('Please agree to the Terms and acknowledge the Privacy Notice first.')
    const { user, existing } = await socialSignUp(p, a.name, 'teacher', newAccount(legal))
    if (existing) { navigate('/', { replace: true }); return }
    await opened(user.uid)
    go('photo')
  }

  const full = step === 'welcome'
  return (
    <Stage staff={step === 'commit'}>
      {!full && step !== 'commit' && <TopBar progress={progress} onBack={back} />}
      <AnimatePresence mode="wait" custom={dir} initial={false}>
        <motion.div
          key={step}
          custom={dir}
          // The commit and welcome moments fade where they are; the rest slide.
          initial={{ opacity: 0, x: step === 'commit' || step === 'welcome' ? 0 : 40 * dir }}
          animate={{ opacity: 1, x: 0 }}
          // Welcome closes itself (WelcomeBurst's own exit), so it isn't faded here.
          exit={{ opacity: step === 'welcome' ? 1 : 0, x: step === 'commit' || step === 'welcome' ? 0 : -40 * dir }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="flex min-h-0 flex-1 flex-col"
        >
          {step === 'name' && (
            <form className="flex flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); if (a.name.trim().length >= 2) next() }}>
              <Ask mood="happy">Welcome, maestro! 🎼 What should your students call you?</Ask>
              <h2 className="mb-3 text-[26px] font-black">Your name</h2>
              <input autoFocus value={a.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ms Harper"
                autoComplete="name" maxLength={40} className={fieldCls} style={input(!!a.name)} />
              <p className="mt-2 text-[13px] font-semibold" style={{ color: STAGE.muted }}>Students see this on their Studio page.</p>
              <div className="mt-auto pt-4"><BigButton type="submit" disabled={a.name.trim().length < 2}>CONTINUE</BigButton></div>
            </form>
          )}

          {step === 'studio' && (
            <form className="flex flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); next() }}>
              <Ask mood="excited">What's your studio called?</Ask>
              <h2 className="mb-3 text-[26px] font-black">Studio name</h2>
              <input autoFocus value={a.studio} onChange={(e) => set({ studio: e.target.value })} placeholder={studio}
                maxLength={60} className={fieldCls} style={input(!!a.studio)} />
              {/* How it looks to a student, as they type. */}
              <p className="mb-2 mt-5 text-[11.5px] font-black uppercase tracking-[.14em]" style={{ color: STAGE.muted }}>Your students will see</p>
              <div className="flex items-center gap-3 rounded-[18px] p-3.5" style={{ background: STAGE.cream, color: '#14202E' }}>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[17px] font-black" style={{ background: '#E6DDFB', color: '#5B3FA8' }}>
                  {studio.trim().charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[16px] font-black">{studio}</span>
                  <span className="block truncate text-[12.5px] font-bold" style={{ color: '#6B7280' }}>{a.name.trim() || 'Your name'}</span>
                </span>
              </div>
              <div className="mt-auto pt-4"><BigButton type="submit">CONTINUE</BigButton></div>
            </form>
          )}

          {step === 'teach' && (
            <InstrumentStep a={a} set={set} onNext={next} canGo={picks.length > 0}
              title="What do you teach?" hint="Pick everything you teach. The first one is your main instrument." />
          )}

          {step === 'lesson' && (
            <form className="flex flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); next() }}>
              <Ask mood="focused">A usual lesson: how long, and what do you charge?</Ask>
              <div className="flex gap-2.5">
                {LENGTHS.map((m) => (
                  <div key={m} className="flex-1">
                    <Choice on={a.minutes === m} onClick={() => set({ minutes: m })}>
                      <span className="w-full text-center">{m}<span className="text-[13px] font-extrabold"> min</span></span>
                    </Choice>
                  </div>
                ))}
              </div>
              <label className="mt-4 flex items-center gap-2 rounded-[16px] px-4 py-3.5" style={input(!!a.price)}>
                <span className="text-[20px] font-black" style={{ color: STAGE.muted }}>$</span>
                <input value={a.price} onChange={(e) => set({ price: e.target.value.replace(/[^\d.]/g, '').slice(0, 7) })}
                  inputMode="decimal" placeholder={String((DEFAULT_LESSON_TYPES.find((t) => t.minutes === a.minutes)?.priceCents ?? 3000) / 100)}
                  aria-label="Price per lesson" className="min-w-0 flex-1 bg-transparent text-[20px] font-black outline-none placeholder:font-bold" style={{ color: STAGE.cream }} />
                <span className="text-[14px] font-extrabold" style={{ color: STAGE.muted }}>per lesson</span>
              </label>
              <p className="mt-2 text-[13px] font-semibold" style={{ color: STAGE.muted }}>Billing uses this. You can change it any time.</p>
              <div className="mt-auto flex flex-col gap-1 pt-4">
                <BigButton type="submit" disabled={!!a.price && !(Number(a.price) > 0)}>CONTINUE</BigButton>
                <BigButton kind="ghost" onClick={() => { set({ price: '' }); next() }}>SET LATER</BigButton>
              </div>
            </form>
          )}

          {step === 'email' && (
            <EmailStep ask={`Last thing${a.name.trim() ? `, ${callName(a.name)}` : ''}: let's save your studio!`} email={a.email} legal={a.legal}
              onSocial={social} onDone={(email, legal, devCode) => { set({ email, legal, devCode, ticket: '' }); next() }} />
          )}
          {step === 'code' && <CodeStep email={a.email} devCode={a.devCode} onDone={(ticket) => { set({ ticket, devCode: undefined }); next() }} />}
          {step === 'password' && (
            <PasswordStep email={a.email} ticket={a.ticket} button="CREATE STUDIO" onDone={next}
              create={async (password) => {
                const u = await signUp(a.email, password, a.name.trim(), 'teacher', newAccount(a.legal))
                await opened(u.uid)
                return u
              }} />
          )}

          {step === 'photo' && <PhotoStep ask="Add a photo so your students recognise you 📸" initial={studioWord(a.name)} onDone={next} />}

          {step === 'commit' && (
            <div className="flex flex-1 flex-col items-center text-center">
              {/* Femata dead centre; the words sit above her, the hint below. */}
              <div className="flex flex-1 flex-col items-center justify-end pb-20">
              <h2 className="text-[26px] font-black">{studio}</h2>
              <p className="mt-2 max-w-[300px] text-[16px] font-bold leading-snug" style={{ color: STAGE.muted }}>
                is ready for its first students.
              </p>
              </div>
              <TapToCommit onBurst={setBurstAt} onDone={() => go('welcome')} />
              {/* Same padding as above, so the two halves match and she's exactly centred. */}
              <div className="flex-1 pt-20" />
            </div>
          )}

          {step === 'welcome' && (
            <WelcomeBurst onDone={next} title={<span className="block max-w-[320px] break-words">{studio.toUpperCase()}<br />IS OPEN!</span>} />
          )}

          {step === 'invite' && <InviteStep studio={studio} name={a.name} onDone={next} profileReady={!!profile} />}

          {step === 'notify' && (
            <div className="flex flex-1 flex-col">
              <Ask mood="wink">Can I tell you when students hand in work?</Ask>
              <div className="mx-auto mt-6 w-full max-w-[300px] rounded-[18px] p-3.5" style={{ background: 'rgba(255,255,255,.08)' }}>
                <div className="flex items-center gap-3">
                  <img src="/apple-touch-icon.png" alt="" className="h-10 w-10 shrink-0 rounded-[11px]" draggable={false} />
                  <span className="min-w-0 text-[14px] font-extrabold leading-tight">Ana handed in her scales 🎻
                    <span className="block text-[12.5px] font-bold" style={{ color: STAGE.muted }}>Tap to listen and review.</span>
                  </span>
                </div>
              </div>
              <p className="mx-auto mt-4 max-w-[300px] text-center text-[13px] font-semibold" style={{ color: STAGE.muted }}>
                Handed-in work, messages and lesson reminders. You can change this any time in Settings.
              </p>
              <div className="mt-auto flex flex-col gap-1 pt-4">
                <BigButton onClick={() => { void enableNotifications().finally(next) }}>TURN ON NOTIFICATIONS</BigButton>
                <BigButton kind="ghost" onClick={next}>NOT NOW</BigButton>
              </div>
            </div>
          )}

          {step === 'widget' && (
            <WidgetStep onDone={finish} ask="Your next lesson, right on your Home Screen!" preview={(
              <>
                <span className="text-[11px]" style={{ color: '#1F8FD1' }}>NEXT LESSON</span>
                <span className="text-[15px] leading-tight">4:00 PM</span>
                <span className="font-bold leading-tight" style={{ color: '#6B7280' }}>Ana · 45 min</span>
              </>
            )} />
          )}
        </motion.div>
      </AnimatePresence>
      {/* Out here so the ribbons keep falling over the welcome screen. */}
      {burstAt && <Confetti origin={burstAt} count={220} delay={0} />}
    </Stage>
  )
}

/* ── A first student ──────────────────────────────────────── */
function InviteStep({ studio, name, onDone, profileReady }: { studio: string; name: string; onDone: () => void; profileReady: boolean }) {
  const { profile } = useAuth()
  const [invite, setInvite] = useState<NewInvite | null>(null)
  const [error, setError] = useState('')
  const asked = useRef(false)
  // One invitation, made once the new profile has arrived.
  useEffect(() => {
    if (!profileReady || !profile || asked.current) return
    asked.current = true
    createInvite(profile).then(setInvite).catch(() => setError('The invitation could not be made. You can invite students from the app.'))
  }, [profileReady, profile])

  async function share() {
    if (!invite) return
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: `Join ${studio} on Femata`, text: `${name.trim()} has invited you to join ${studio} on Femata.`, url: invite.url })
      } else {
        await navigator.clipboard.writeText(invite.url)
      }
    } catch { /* a cancelled share is not a failure */ }
  }

  return (
    <div className="flex flex-1 flex-col">
      <Ask mood="wink">Invite your first student? They scan, you accept.</Ask>
      <div className="mx-auto mt-4 grid h-[212px] w-[212px] place-items-center rounded-[22px] bg-white p-3">
        {invite ? <QRCode value={invite.url} size={188} />
          : error ? <p className="px-3 text-center text-[13px] font-bold" style={{ color: '#B3263C' }}>{error}</p>
            : <div className="h-8 w-8 animate-spin rounded-full" style={{ border: '3px solid #D5DCE6', borderTopColor: STAGE.skyDeep }} />}
      </div>
      {invite && (
        <p className="mt-3 text-center text-[14px] font-bold" style={{ color: STAGE.muted }}>
          Or the code <span className="font-black tracking-[.12em]" style={{ color: STAGE.cream }}>{invite.code}</span> · good for 7 days
        </p>
      )}
      <div className="mt-auto flex flex-col gap-1 pt-4">
        <BigButton disabled={!invite} onClick={() => { void share() }}>SHARE INVITE LINK</BigButton>
        <BigButton kind="ghost" onClick={onDone}>{invite ? 'DONE' : 'LATER'}</BigButton>
      </div>
    </div>
  )
}
