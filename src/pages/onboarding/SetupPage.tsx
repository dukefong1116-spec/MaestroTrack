import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { isNativeApp } from '@/lib/native'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Medal, Music2, Search, Sprout, Trophy, X } from 'lucide-react'
import Femata from '@/components/femata/Femata'
import { Ask, BigButton, Choice, STAGE, Stage, TapToCommit, TopBar } from '@/components/onboarding/stage'
import Confetti from '@/components/celebration/Confetti'
import { EXPERIENCE, MINUTES, MINUTE_LINES, findInstruments, instrumentFields } from '@/lib/onboarding/catalog'
import { instrumentArt } from '@/lib/onboarding/instrumentArt'
import { signUp, socialSignUp, type SocialProvider } from '@/lib/firebase/auth'
import { CodeStep, EmailStep, PasswordStep, PhotoStep } from '@/components/onboarding/AccountSteps'
import { childEmail } from '@/lib/family/age'
import { enter, family, isChildNow, saveAsk, savedAge, savedAsk } from '@/lib/family/family'
import { IdStep } from '@/components/friends/ChooseId'
import { FRIENDS_ON } from '@/lib/friends/flag'
import { takePendingInvite } from '@/lib/utils/pendingInvite'
import { useAuth } from '@/hooks/useAuth'
import type { ExperienceLevel } from '@/types'
import { enableNotifications } from '@/lib/notify/push'
import { enterKey } from '@/lib/utils/typing'

/**
 * The first-run setup, one question a screen: what you play, your name,
 * how experienced you are, how often and how long you practice, your
 * account, then the commitment, the welcome, reminders and the widget.
 * The tour carries on in the app afterwards.
 *
 * Answers are kept for the visit (sessionStorage), so a reload mid-way
 * does not start over.
 */
type Step = 'instrument' | 'name' | 'experience' | 'days' | 'minutes' | 'email' | 'code' | 'password' | 'id' | 'photo' | 'commit' | 'welcome' | 'notify' | 'widget'
const ADULT_ORDER: Step[] = ['instrument', 'name', 'experience', 'days', 'minutes', 'email', 'code', 'password', ...(FRIENDS_ON ? ['id' as const] : []), 'photo', 'commit', 'welcome', 'notify', 'widget']
/** Under 13 (BirthdayGate: a parent has said yes): no email or photo, and they sign in with their Femata ID. */
const CHILD_ORDER: Step[] = ['instrument', 'name', 'experience', 'days', 'minutes', 'id', 'password', 'commit', 'welcome', 'notify', 'widget']

interface Answers {
  picked: string[]; other: string; name: string
  level: ExperienceLevel | null; days: number | null; minutes: number
  /** The account: its email, the Terms ticked, and the ticket its code earned. */
  email: string; legal: boolean; ticket: string; devCode?: string
  /** Under 13: the Femata ID picked, before there is an account to save it on. */
  id: string
}
const START: Answers = { picked: [], other: '', name: '', level: null, days: null, minutes: 30, email: '', legal: false, ticket: '', id: '' }
const KEY = 'femata_setup'

function load(order: Step[]): { step: Step; a: Answers } {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    if (saved?.a && order.includes(saved.step)) return { step: saved.step, a: { ...START, ...saved.a } }
  } catch { /* nothing kept, or no storage */ }
  return { step: 'instrument', a: START }
}

const LEVEL_ICON = { beginner: Sprout, intermediate: Music2, advanced: Trophy, professional: Medal }

export default function SetupPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [child] = useState(() => isChildNow() || 'birthday' in (savedAge() ?? {}))
  const ORDER = child ? CHILD_ORDER : ADULT_ORDER
  const initial = useMemo(() => load(ORDER), [ORDER])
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
    if (user && !accountMade) navigate('/student', { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [idError, setIdError] = useState('')

  const go = (to: Step) => { setDir(ORDER.indexOf(to) >= ORDER.indexOf(step) ? 1 : -1); setStep(to) }
  const next = () => go(ORDER[ORDER.indexOf(step) + 1])
  const back = step === 'instrument' ? () => navigate('/start') : accountMade ? undefined
    // With 0 days, "how long a day" was skipped, so back goes past it too.
    : (step === 'email' || (child && step === 'id')) && a.days === 0 ? () => go('days')
      : () => go(ORDER[ORDER.indexOf(step) - 1])
  const progress = (ORDER.indexOf(step) + 1) / ORDER.length

  const picks = useMemo(() => {
    const other = a.other.trim()
    return other ? [...a.picked, other] : a.picked
  }, [a.picked, a.other])
  const mainLabel = useMemo(() => (picks.length ? (instrumentFields(picks).instrumentName ?? instrumentFields(picks).instruments[0]) : ''), [picks])
  const first = a.name.trim().split(/\s+/)[0]

  function finish() {
    try { sessionStorage.removeItem(KEY) } catch { /* fine */ }
    const invited = child ? null : takePendingInvite()
    navigate(invited ? `/join/${invited}` : '/student', { replace: true })
  }

  /** The setup's answers, for whichever way the account is made. */
  function newAccount(legalAccepted: boolean) {
    const fields = instrumentFields(picks)
    const age = savedAge()
    return {
      instrument: fields.instrument,
      experienceLevel: a.level ?? 'beginner',
      dailyGoalMinutes: a.minutes,
      // The app reads the day's goal as a seventh of the week's, so the
      // week's is seven of the minutes they chose.
      weeklyGoalMinutes: Math.max(30, a.minutes * 7),
      legalAccepted,
      extra: { instruments: fields.instruments, practiceDaysPerWeek: a.days ?? 5, ...(age && 'year' in age ? { birthYear: age.year, ...(age.md ? { birthMonthDay: age.md } : {}) } : {}), ...(fields.instrumentName ? { instrumentName: fields.instrumentName } : {}) },
    }
  }

  /** Under 13: the server makes the account, against the parent's yes. */
  async function childAccount(password: string) {
    const { legalAccepted: _, extra, ...answers } = newAccount(true)
    try {
      const { login } = await family<{ login: string }>('create', { token: savedAsk()?.token ?? '', id: a.id, password, name: a.name.trim(), answers: { ...answers, ...extra } })
      await enter(login)
      saveAsk(null)
    } catch (e) {
      if (/taken/.test((e as Error).message)) { setIdError((e as Error).message); go('id') }
      throw e
    }
    return null
  }

  /** Google or Apple: no code or password. One that already has an account just goes home. */
  async function social(p: SocialProvider, legal: boolean) {
    if (!legal) throw new Error('Please agree to the Terms and acknowledge the Privacy Notice first.')
    const { user, existing } = await socialSignUp(p, a.name, 'student', newAccount(legal))
    if (existing) { navigate('/', { replace: true }); return }
    localStorage.setItem(`maestro_role_${user.uid}`, 'student')
    go(FRIENDS_ON ? 'id' : 'photo')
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
          {step === 'instrument' && (
            <InstrumentStep a={a} set={set} onNext={next} canGo={picks.length > 0} />
          )}
          {step === 'name' && (
            <form className="flex flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); if (a.name.trim().length >= 2) next() }}>
              <Ask mood="happy">What should I call you?</Ask>
              <h2 className="mb-3 text-[26px] font-black">What's your name?</h2>
              <input
                autoFocus
                value={a.name}
                onChange={(e) => set({ name: e.target.value })}
                placeholder="Your name"
                autoComplete="given-name"
                maxLength={40}
                className="w-full rounded-[16px] px-4 py-3.5 text-[18px] font-extrabold outline-none placeholder:font-bold"
                style={{ background: 'rgba(14,22,38,.55)', border: `2px solid ${a.name ? STAGE.sky : STAGE.ink3}`, color: STAGE.cream }}
              />
              <p className="mt-2 text-[13px] font-semibold" style={{ color: STAGE.muted }}>You can change it later in your profile.</p>
              <div className="mt-auto pt-4"><BigButton type="submit" disabled={a.name.trim().length < 2}>CONTINUE</BigButton></div>
            </form>
          )}
          {step === 'experience' && (
            <div className="flex flex-1 flex-col">
              <Ask mood="thinking">How long have you played{first ? `, ${first}` : ''}?</Ask>
              <div className="flex flex-col gap-2.5">
                {EXPERIENCE.map((x) => {
                  const Icon = LEVEL_ICON[x.value]
                  return (
                    <Choice key={x.value} on={a.level === x.value} onClick={() => set({ level: x.value })}>
                      <Icon size={22} className="shrink-0" style={{ color: a.level === x.value ? STAGE.skyDeep : STAGE.sky }} />
                      <span>{x.label}<span className="block text-[12.5px] font-bold opacity-60">{x.line}</span></span>
                    </Choice>
                  )
                })}
              </div>
              <div className="mt-auto pt-4"><BigButton disabled={!a.level} onClick={next}>CONTINUE</BigButton></div>
            </div>
          )}
          {step === 'days' && (
            <div className="flex min-h-0 flex-1 flex-col">
              <Ask mood="focused">How many days a week do you practice right now?</Ask>
              <div className="no-scrollbar -mx-1 flex min-h-0 flex-col gap-2 overflow-y-auto px-1 pb-2">
                {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <Choice
                    key={n}
                    on={a.days === n}
                    onClick={() => set({ days: n })}
                    right={(
                      <span className="flex gap-[4px]" aria-hidden>
                        {Array.from({ length: 7 }, (_, k) => (
                          <i key={k} className="h-[8px] w-[8px] rounded-full" style={{ background: k < n ? (a.days === n ? STAGE.skyDeep : STAGE.sky) : (a.days === n ? '#D5DCE6' : STAGE.ink3) }} />
                        ))}
                      </span>
                    )}
                  >
                    {n === 0 ? 'Not yet — 0 days' : `${n} day${n > 1 ? 's' : ''}`}
                  </Choice>
                ))}
              </div>
              <div className="mt-auto pt-3"><BigButton disabled={a.days === null} onClick={() => (a.days === 0 ? go(user ? 'commit' : child ? 'id' : 'email') : next())}>CONTINUE</BigButton></div>
            </div>
          )}
          {step === 'minutes' && (
            <div className="flex min-h-0 flex-1 flex-col">
              <Ask mood="happy">And how long, on a usual day?</Ask>
              <MinutePicker value={a.minutes} onChange={(m) => set({ minutes: m })} />
              <div className="mt-3"><BigButton onClick={() => (user ? go('commit') : next())}>CONTINUE</BigButton></div>
            </div>
          )}
          {step === 'email' && (
            <EmailStep ask={`Last thing${first ? `, ${first}` : ''}: let's save your spot!`} email={a.email} legal={a.legal}
              onSocial={social} onDone={(email, legal, devCode) => { set({ email, legal, devCode, ticket: '' }); next() }} />
          )}
          {step === 'code' && <CodeStep email={a.email} devCode={a.devCode} onDone={(ticket) => { set({ ticket, devCode: undefined }); next() }} />}
          {step === 'password' && (
            <PasswordStep email={child ? childEmail(a.id) : a.email} shownAs={child ? a.id : undefined} ticket={a.ticket} button="CREATE ACCOUNT" onDone={next}
              create={child ? childAccount : async (password) => {
                const u = await signUp(a.email, password, a.name.trim(), 'student', newAccount(a.legal))
                localStorage.setItem(`maestro_role_${u.uid}`, 'student')
                return u
              }} />
          )}
          {step === 'id' && (child
            ? <IdStep pick={(id) => { set({ id }); setIdError('') }} initial={a.id} problem={idError} onDone={next} />
            : <IdStep onDone={next} />)}
          {step === 'photo' && <PhotoStep ask="Add a photo for your profile 📸" initial={a.name.trim()} onDone={next} />}
          {step === 'commit' && (
            <div className="flex flex-1 flex-col items-center text-center">
              {/* Femata dead center; the words sit above her, the hint below. */}
              <div className="flex flex-1 flex-col items-center justify-end pb-20">
              <h2 className="text-[26px] font-black">I'll use Femata to…</h2>
              <p className="mt-2 max-w-[300px] text-[16px] font-bold leading-snug" style={{ color: STAGE.muted }}>
                {a.days === 0
                  ? <>start <b style={{ color: STAGE.cream }}>practicing</b>{mainLabel ? <>, on my {mainLabel.toLowerCase()}</> : null}</>
                  : <>practice <b style={{ color: STAGE.cream }}>{a.days ?? 5} day{(a.days ?? 5) > 1 ? 's' : ''} a week</b>,{' '}
                    <b style={{ color: STAGE.cream }}>{a.minutes} minutes a day</b>{mainLabel ? <>, on my {mainLabel.toLowerCase()}</> : null}</>}
              </p>
              </div>
              <TapToCommit onBurst={setBurstAt} onDone={() => go('welcome')} />
              {/* Same padding as above, so the two halves match and she's exactly centered. */}
              <div className="flex-1 pt-20" />
            </div>
          )}
          {step === 'welcome' && <WelcomeBurst onDone={next} />}
          {step === 'notify' && (
            <div className="flex flex-1 flex-col">
              <Ask mood="wink">Can I give you a nudge when it's practice time?</Ask>
              <div className="mx-auto mt-6 w-full max-w-[300px] rounded-[18px] p-3.5" style={{ background: 'rgba(255,255,255,.08)' }}>
                <div className="flex items-center gap-3">
                  <img src="/apple-touch-icon.png" alt="" className="h-10 w-10 shrink-0 rounded-[11px]" draggable={false} />
                  <span className="min-w-0 text-[14px] font-extrabold leading-tight">Your streak is on the line!
                    <span className="block text-[12.5px] font-bold" style={{ color: STAGE.muted }}>{Math.min(10, a.minutes)} minutes keeps it going.</span>
                  </span>
                </div>
              </div>
              <p className="mx-auto mt-4 max-w-[300px] text-center text-[13px] font-semibold" style={{ color: STAGE.muted }}>
                {child ? 'Reminders and streak saves.' : 'Reminders, streak saves and messages from your teacher.'} You can change this any time in Settings.
              </p>
              <div className="mt-auto flex flex-col gap-1 pt-4">
                {/* The system's own prompt, now, when the reason is on screen. Reminders
                    then come around when they usually practice (a set time is in Settings). */}
                <BigButton onClick={() => { void enableNotifications().finally(next) }}>TURN ON REMINDERS</BigButton>
                <BigButton kind="ghost" onClick={next}>NOT NOW</BigButton>
              </div>
            </div>
          )}
          {step === 'widget' && <WidgetStep onDone={finish} />}
        </motion.div>
      </AnimatePresence>
      {/* Out here so the ribbons keep falling over the welcome screen. */}
      {burstAt && <Confetti origin={burstAt} count={220} delay={0} />}
    </Stage>
  )
}

/* ── What do you play? ────────────────────────────────────── */
/** Also the teacher's "What do you teach?" (TeacherSetupPage), with its own words. */
export function InstrumentStep({ a, set, onNext, canGo, title = 'What do you play?', hint = 'Pick everything you play. The first one is your main instrument.' }: {
  a: Pick<Answers, 'picked' | 'other'>
  set: (p: Partial<Pick<Answers, 'picked' | 'other'>>) => void
  onNext: () => void
  canGo: boolean
  title?: string
  hint?: string
}) {
  const toggle = (id: string) => set({ picked: a.picked.includes(id) ? a.picked.filter((x) => x !== id) : [...a.picked, id] })
  const [query, setQuery] = useState('')
  const found = useMemo(() => findInstruments(query), [query])
  const list = useRef<HTMLDivElement>(null)
  /** Not on the list: into the "Other" box, and down to it, so it is seen to be there. */
  const addOther = () => {
    set({ other: query.trim() })
    setQuery('')
    requestAnimationFrame(() => list.current?.scrollTo({ top: list.current.scrollHeight }))
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <h2 className="text-[26px] font-black">{title}</h2>
      <p className="mb-2 mt-1 text-[14px] font-semibold" style={{ color: STAGE.muted }}>{hint}</p>
      <label className="mb-1 mt-1 flex h-11 shrink-0 items-center gap-2.5 rounded-[14px] px-3.5" style={{ border: `2px solid ${STAGE.ink3}`, background: 'rgba(14,22,38,.55)' }}>
        <Search size={18} strokeWidth={2.6} style={{ color: STAGE.muted }} aria-hidden="true" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (enterKey(e)) e.currentTarget.blur() }}
          placeholder="Search instruments"
          aria-label="Search instruments"
          enterKeyHint="search"
          autoComplete="off"
          maxLength={30}
          className="min-w-0 flex-1 bg-transparent text-[16px] font-bold outline-none"
          style={{ color: STAGE.cream }}
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="-mr-2 grid h-9 w-9 shrink-0 place-items-center" style={{ color: STAGE.muted }}>
            <X size={18} strokeWidth={2.6} />
          </button>
        )}
      </label>
      <div ref={list} className="no-scrollbar -mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-3">
        {found.length === 0 && (
          <div className="mt-6 text-center text-[14px] font-bold" style={{ color: STAGE.muted }}>
            No “{query.trim()}” here yet.
            <button type="button" onClick={addOther} className="mx-auto mt-3 block rounded-[14px] px-4 py-2.5 text-[15px] font-extrabold" style={{ border: `2px solid ${STAGE.sky}`, color: STAGE.sky }}>
              Add it anyway
            </button>
          </div>
        )}
        {found.map((g) => (
          <div key={g.title}>
            <div className="mb-2 mt-4 text-[11.5px] font-black uppercase tracking-[.14em]" style={{ color: STAGE.muted }}>{g.title}</div>
            <div className="grid grid-cols-3 gap-2">
              {g.items.map((i) => {
                const n = a.picked.indexOf(i.id)
                const on = n >= 0
                return (
                  <button
                    key={i.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(i.id)}
                    className="relative flex flex-col items-center gap-1.5 rounded-[14px] px-1 pb-2.5 pt-3 text-[12.5px] font-extrabold leading-tight transition-[transform,background] duration-150 active:scale-95"
                    style={{ border: `2px solid ${on ? STAGE.sky : STAGE.ink3}`, background: on ? 'rgba(61,181,245,.16)' : 'rgba(14,22,38,.55)' }}
                  >
                    <img src={instrumentArt(i.id)} alt="" width={52} height={52} draggable={false} />
                    {i.label}
                    {n === 0 && (
                      <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full px-2 py-[2px] text-[9px] font-black tracking-[.08em]" style={{ background: STAGE.sky, color: '#04223A' }}>MAIN</span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
        <div className="mb-2 mt-5 text-[11.5px] font-black uppercase tracking-[.14em]" style={{ color: STAGE.muted }}>Not listed?</div>
        <label className="flex items-center gap-2 rounded-[14px] px-4 py-3" style={{ border: `2px dashed ${a.other.trim() ? STAGE.sky : STAGE.ink3}` }}>
          <span className="text-[15px] font-extrabold" style={{ color: STAGE.muted }}>Other:</span>
          <input
            value={a.other}
            onChange={(e) => set({ other: e.target.value })}
            placeholder="Type your instrument"
            maxLength={30}
            className="min-w-0 flex-1 bg-transparent text-[15px] font-extrabold outline-none"
            style={{ color: STAGE.cream }}
          />
        </label>
      </div>
      <div className="pt-2"><BigButton disabled={!canGo} onClick={onNext}>CONTINUE</BigButton></div>
    </div>
  )
}

/* ── How long: our own vertical picker ────────────────────── */
const ROW = 58
// Most at the top, so the list moves the same way as the bar beside it:
// scroll up for more minutes. `i` stays an index into MINUTES; a row's
// place in the list is LAST - i.
const LAST = MINUTES.length - 1
function MinutePicker({ value, onChange }: { value: number; onChange: (m: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [i, setI] = useState(Math.max(0, MINUTES.indexOf(value)))
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = (LAST - Math.max(0, MINUTES.indexOf(value))) * ROW
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const onScroll = () => {
    const el = ref.current
    if (!el) return
    const k = LAST - Math.max(0, Math.min(LAST, Math.round(el.scrollTop / ROW)))
    if (k !== i) {
      setI(k)
      onChange(MINUTES[k])
      try { navigator.vibrate?.(5) } catch { /* not on this device */ }
    }
  }
  const fill = 8 + (i / LAST) * 84
  return (
    <>
      <div className="relative flex min-h-[260px] flex-1 items-stretch gap-4">
        <div className="relative w-[54px] shrink-0 rounded-[27px]" style={{ background: STAGE.ink2, border: `2px solid ${STAGE.ink3}` }}>
          {/* Moved with transform only (no height or bottom), so it stays
              smooth at any refresh rate: a full-height fill slides up inside
              its clipped track, and Femata rides a full-height layer. */}
          <div className="absolute inset-[5px] overflow-hidden rounded-[22px]">
            <div
              className="absolute inset-0 rounded-[22px] transition-transform duration-300 [transition-timing-function:cubic-bezier(.3,1.4,.5,1)]"
              style={{ transform: `translateY(${100 - fill}%)`, background: `linear-gradient(180deg, #7ACDF8, ${STAGE.skyDeep})` }}
            />
          </div>
          <div
            className="pointer-events-none absolute inset-0 transition-transform duration-300 [transition-timing-function:cubic-bezier(.3,1.4,.5,1)]"
            style={{ transform: `translateY(${100 - fill}%)` }}
          >
            <div className="absolute left-1/2 top-0 -ml-[26px]" style={{ transform: 'translateY(calc(-100% + 4px))' }}>
              <Femata mood={i >= 8 ? 'excited' : 'happy'} tone="glow" onDark size={52} />
            </div>
          </div>
        </div>
        <div className="relative min-w-0 flex-1">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 -mt-[29px] h-[58px] rounded-[18px]" style={{ background: 'rgba(61,181,245,.14)', border: `2px solid ${STAGE.sky}` }} />
          <div
            ref={ref}
            onScroll={onScroll}
            role="listbox"
            aria-label="Minutes a day"
            className="no-scrollbar absolute inset-0 snap-y snap-mandatory overflow-y-auto"
            style={{
              WebkitMaskImage: 'linear-gradient(180deg, transparent, #000 32%, #000 68%, transparent)',
              maskImage: 'linear-gradient(180deg, transparent, #000 32%, #000 68%, transparent)',
            }}
          >
            <div style={{ height: `calc(50% - ${ROW / 2}px)` }} />
            {MINUTES.map((m, k) => ({ m, k })).reverse().map(({ m, k }) => (
              <button
                key={m}
                type="button"
                role="option"
                aria-selected={k === i}
                onClick={() => ref.current?.scrollTo({ top: (LAST - k) * ROW, behavior: 'smooth' })}
                className="flex w-full snap-center items-center justify-center gap-1.5 font-black transition-[transform,color] duration-150"
                // Scaled, not resized: a font-size change relays out the row every frame.
                style={{ height: ROW, fontSize: 36, transform: k === i ? 'none' : 'scale(.611)', color: k === i ? STAGE.cream : STAGE.muted }}
              >
                {m}<span className="font-extrabold" style={{ fontSize: k === i ? 13 : 21 }}>min</span>
              </button>
            ))}
            <div style={{ height: `calc(50% - ${ROW / 2}px)` }} />
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-[14px] font-extrabold" style={{ color: STAGE.sky }}>{MINUTE_LINES[MINUTES[i]]}</p>
    </>
  )
}

/* ── Welcome to Femata! ───────────────────────────────────── */
/** Also the teacher's "your studio is open" (TeacherSetupPage), with its own words. */
export function WelcomeBurst({ onDone, title }: { onDone: () => void; title?: ReactNode }) {
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => { const t = setTimeout(() => done.current(), 2600); return () => clearTimeout(t) }, [])
  // The blue is one big circle, grown and shrunk with transform (smooth at
  // 120 Hz) rather than a clip-path, which is repainted every frame.
  const [d] = useState(() => Math.ceil(Math.hypot(window.innerWidth, window.innerHeight)) + 8)
  return (
    <motion.button
      type="button"
      onClick={() => done.current()}
      aria-label="Continue"
      className="fixed inset-0 z-10 flex flex-col items-center overflow-hidden"
      style={{ color: '#fff' }}
    >
      <motion.div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 rounded-full"
        style={{ width: d, height: d, marginLeft: -d / 2, marginTop: -d / 2, background: STAGE.sky, willChange: 'transform' }}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.75, ease: [0.6, 0, 0.2, 1] }}
        // Leaving: the blue closes back onto Femata's circle, then both go.
        exit={{ scale: [1, 190 / d, 0], transition: { duration: 0.8, times: [0, 0.72, 1], ease: [0.8, 0, 0.4, 1] } }}
      />
      {/* Femata dead center, the words above her. */}
      <div className="relative flex flex-1 flex-col justify-end pb-12">
      <motion.h2
        className="text-center text-[40px] font-black leading-[1.02]"
        style={{ textShadow: '0 3px 0 rgba(10,70,120,.35)' }}
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: 0.2 } }}
        transition={{ delay: 0.45, type: 'spring', stiffness: 300, damping: 20 }}
      >
        {title ?? <>WELCOME TO<br />FEMATA!</>}
      </motion.h2>
      </div>
      <motion.div
        className="relative grid h-[190px] w-[190px] place-items-center rounded-full"
        style={{ background: STAGE.ink }}
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0, opacity: 0, transition: { delay: 0.56, duration: 0.24, ease: 'easeIn' } }}
        transition={{ delay: 0.35, type: 'spring', stiffness: 260, damping: 14 }}
      >
        <motion.div animate={{ y: [0, -14, 0] }} transition={{ delay: 1, duration: 0.5, repeat: 2, ease: 'easeOut' }}>
          <div style={{ transform: 'translate(4%, -2%)' }}><Femata mood="celebrate" tone="sunrise" size={140} /></div>
        </motion.div>
      </motion.div>
      <div className="flex-1 pt-12" />
    </motion.button>
  )
}

/* ── The widget ───────────────────────────────────────────── */
/** Also the teacher's, with their own words and widget (TeacherSetupPage). */
export function WidgetStep({ onDone, ask = "I'll cheer you on from your Home Screen!", preview }: { onDone: () => void; ask?: string; preview?: ReactNode }) {
  const [how, setHow] = useState(false)
  const steps = [
    'Touch and hold an empty spot on your Home Screen.',
    'Tap Edit, then Add Widget.',
    'Search for Femata and pick a size.',
  ]
  return (
    <div className="flex flex-1 flex-col">
      <Ask mood="excited">{ask}</Ask>
      {!how ? (
        <div className="mx-auto mt-4 grid w-[230px] grid-cols-4 gap-3 rounded-[34px] p-5" style={{ background: STAGE.ink3 }}>
          <div className="relative col-span-2 row-span-2 flex aspect-square flex-col overflow-hidden rounded-[18px] bg-white p-2.5 text-[12px] font-black" style={{ color: '#14202E' }}>
            {preview ?? (
              <>
                <span className="text-[20px]" style={{ color: '#F2852A' }}>🔥 1</span>
                <span className="leading-tight">Ready to practice?</span>
              </>
            )}
            <span className="absolute -bottom-1 -right-1"><Femata mood="sleepy" size={54} /></span>
          </div>
          {Array.from({ length: 8 }, (_, k) => <div key={k} className="aspect-square rounded-[12px]" style={{ background: '#3A4866' }} />)}
        </div>
      ) : (
        <ol className="mx-auto mt-4 flex w-full max-w-[320px] flex-col gap-3">
          {steps.map((t, i) => (
            <li key={t} className="flex items-center gap-3 rounded-[16px] px-4 py-3 text-[15px] font-bold" style={{ background: 'rgba(14,22,38,.55)', border: `2px solid ${STAGE.ink3}` }}>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[14px] font-black" style={{ background: STAGE.sky, color: '#04223A' }}>{i + 1}</span>
              {t}
            </li>
          ))}
          {!isNativeApp && (
            <p className="text-center text-[13px] font-semibold" style={{ color: STAGE.muted }}>Widgets come with the Femata iPhone app.</p>
          )}
        </ol>
      )}
      <div className="mt-auto flex flex-col gap-1 pt-4">
        <BigButton onClick={() => { if (how) onDone(); else setHow(true) }}>{how ? "GOT IT, LET'S GO" : 'ADD WIDGET'}</BigButton>
        {!how && <BigButton kind="ghost" onClick={onDone}>NOT NOW</BigButton>}
      </div>
    </div>
  )
}
