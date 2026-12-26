import { useState, type FormEvent, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronRight, Mail, Share } from 'lucide-react'
import Femata from '@/components/femata/Femata'
import Sticker, { type StickerName } from '@/components/stickers/Sticker'
import StreakFlame from '@/components/icons/StreakFlame'
import { CodeStep, codeApi } from '@/components/onboarding/AccountSteps'
import { Ask, BigButton, STAGE, Stage, TopBar } from '@/components/onboarding/stage'
import { useAuthStore } from '@/stores/authStore'
import { useTour } from '@/hooks/useTour'
import { enter, family } from '@/lib/family/family'

/**
 * The 13th birthday: what opened up, one thing a screen with a picture of
 * it, then an email of their own (they have signed in with an ID until
 * now), then the list with a way into each. Coming back from the bell
 * goes straight to the list.
 */
const NEW: { icon: StickerName | 'share'; title: string; line: string; to: string }[] = [
  { icon: 'users', title: 'Friends', line: 'Keep a duet streak going together.', to: '/student/friends' },
  { icon: 'trophy', title: 'Weekly league', line: 'Earn XP and climb.', to: '/student/league' },
  { icon: 'gradcap', title: 'Your teacher', line: 'Assignments, notes and messages.', to: '/student/settings/join' },
  { icon: 'share', title: 'Share cards', line: 'Show off a streak or a session.', to: '/student/streak' },
]
type Step = 'hello' | 0 | 1 | 2 | 3 | 'email' | 'code' | 'list'

export default function UnlockedPage() {
  const navigate = useNavigate()
  const profile = useAuthStore((s) => s.profile)
  const { markSeen } = useTour()
  const needsEmail = !!profile?.turned13At && !profile.email
  const [step, setStep] = useState<Step>(() => (profile?.onboarding?.seen?.includes('turned13') ? 'list' : 'hello'))
  const [email, setEmail] = useState('')
  const [devCode, setDevCode] = useState<string>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!profile?.turned13At) return profile ? <Navigate to="/student" replace /> : null
  const leave = (to: string) => { markSeen('turned13'); navigate(to, { replace: true }) }
  const first = profile.displayName.split(' ')[0]
  const order: Step[] = ['hello', 0, 1, 2, 3, ...(needsEmail ? ['email' as const] : []), 'list']
  const next = () => setStep(order[order.indexOf(step) + 1] ?? 'list')

  async function send(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    const r = await codeApi({ action: 'sendEmail', email: email.trim() })
    setBusy(false)
    if (r.sent || /just sent/.test(r.error ?? '')) { setDevCode(r.devCode); setStep('code') } else setError(r.error ?? 'Something went wrong. Try again.')
  }
  async function save(ticket: string) {
    try {
      const { login } = await family<{ login: string }>('addEmail', { email: email.trim(), ticket }, true)
      await enter(login)
      setStep('list')
    } catch (e) { setError((e as Error).message); setStep('email') }
  }

  if (step === 'hello') {
    return (
      <div className="fixed inset-0 z-[60] flex flex-col items-center px-6 text-center" style={{ background: STAGE.sky, color: '#fff', fontFamily: 'var(--clay-font)', paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}>
        <div className="flex flex-1 flex-col items-center justify-center gap-7">
          <h1 className="text-[40px] font-black leading-[1.02]">HAPPY 13TH,<br />{first.toUpperCase()}!</h1>
          <motion.div className="grid h-[190px] w-[190px] place-items-center rounded-full" style={{ background: STAGE.ink }}
            initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
            <motion.div animate={{ y: [0, -14, 0] }} transition={{ delay: 0.5, duration: 0.5, repeat: 2 }}><Femata mood="celebrate" tone="sunrise" size={140} /></motion.div>
          </motion.div>
          <p className="text-[18px] font-extrabold">4 new things just opened up.</p>
        </div>
        <button type="button" onClick={next} className="min-h-[54px] w-full max-w-[420px] rounded-[16px] text-[16px] font-black" style={{ background: '#fff', color: STAGE.skyDeep }}>SHOW ME</button>
      </div>
    )
  }

  const at = order.indexOf(step === 'code' ? 'email' : step)
  return (
    <Stage>
      {step !== 'list' && <TopBar progress={at / (order.length - 1)} onBack={() => setStep(step === 'code' ? 'email' : order[at - 1])} />}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={step} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.2 }} className="flex min-h-0 flex-1 flex-col">
          {typeof step === 'number' && (
            <>
              <div className="flex flex-1 flex-col items-center justify-center text-center">
                <Picture i={step} name={first} />
                <h2 className="mt-8 text-[30px] font-black">{NEW[step].title}</h2>
                <p className="mt-1.5 text-[16px] font-bold" style={{ color: STAGE.muted }}>{NEW[step].line}</p>
              </div>
              <BigButton onClick={next}>NEXT</BigButton>
            </>
          )}
          {step === 'email' && (
            <form className="flex flex-1 flex-col" onSubmit={send}>
              <Ask mood="wink">Add your own email, so you never lose your account.</Ask>
              <h2 className="mb-3 text-[26px] font-black">What’s your email?</h2>
              <input type="email" autoComplete="email" placeholder="Email" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-[16px] px-4 py-3.5 text-[16px] font-bold outline-none" style={{ background: 'rgba(14,22,38,.55)', border: `2px solid ${email ? STAGE.sky : STAGE.ink3}`, color: STAGE.cream }} />
              <p className="mt-2 text-[13px] font-semibold" style={{ color: STAGE.muted }}>You’ll sign in with it from now on.</p>
              {error && <p className="mt-3 text-[13.5px] font-bold" style={{ color: '#FF8FA3' }}>{error}</p>}
              <div className="mt-auto flex flex-col gap-1 pt-4">
                <BigButton type="submit" disabled={busy || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}>{busy ? 'SENDING…' : 'SEND CODE'}</BigButton>
                <BigButton kind="ghost" onClick={() => setStep('list')}>LATER</BigButton>
              </div>
            </form>
          )}
          {step === 'code' && <CodeStep email={email.trim()} devCode={devCode} onDone={(t) => void save(t)} />}
          {step === 'list' && (
            <>
              <div className="flex min-h-0 flex-1 flex-col justify-center">
                <div className="mb-5 flex flex-col items-center"><Femata mood="excited" tone="glow" onDark size={84} /><h2 className="mt-2 text-[26px] font-black">Where first?</h2></div>
                <div className="flex flex-col gap-2.5">
                  {NEW.map((n) => <Row key={n.title} icon={<Icon name={n.icon} size={24} />} title={n.title} onClick={() => leave(n.to)} />)}
                  {needsEmail && <Row icon={<Mail size={24} />} title="Add your email" onClick={() => setStep('email')} />}
                </div>
              </div>
              <BigButton onClick={() => leave('/student')}>GO TO TODAY</BigButton>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </Stage>
  )
}

const Icon = ({ name, size }: { name: StickerName | 'share'; size: number }) => (name === 'share' ? <Share size={size} /> : <Sticker name={name} size={size} tone="onAccent" />)

function Row({ icon, title, onClick }: { icon: ReactNode; title: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3.5 rounded-[16px] px-3 py-2.5 text-left text-[17px] font-extrabold active:opacity-70" style={{ background: 'rgba(14,22,38,.55)', border: `2px solid ${STAGE.ink3}` }}>
      <span className="grid h-11 w-11 place-items-center rounded-[13px]" style={{ background: STAGE.skyDeep, color: '#fff' }}>{icon}</span>
      <span className="flex-1">{title}</span>
      <ChevronRight size={20} style={{ color: STAGE.muted }} />
    </button>
  )
}

/* ── A small picture of each, as it looks in the app ── */
const card = { background: '#fff', color: STAGE.ink } as const
const PINK = '#E07A9B'
function Picture({ i, name }: { i: 0 | 1 | 2 | 3; name: string }) {
  const face = (letter: string, bg: string, size = 72) => <span className="grid place-items-center rounded-full font-black text-white" style={{ width: size, height: size, background: bg, fontSize: size * 0.42 }}>{letter}</span>
  const me = name.charAt(0).toUpperCase()
  if (i === 0) return (
    <div className="flex w-[290px] flex-col items-center rounded-[24px] px-5 py-6" style={card}>
      <div className="flex items-center gap-4">{face(me, STAGE.skyDeep)}<StreakFlame streak={7} size={48} />{face('L', PINK)}</div>
      <p className="mt-4 text-[34px] font-black leading-none">7 days</p>
      <p className="mt-1 text-[14px] font-bold" style={{ color: '#66738C' }}>Duet with Leo</p>
    </div>
  )
  if (i === 1) return (
    <div className="w-[290px] overflow-hidden rounded-[24px] p-3" style={card}>
      {([['L', 'Leo', 320, PINK], [me, name, 290, STAGE.skyDeep], ['A', 'Ana', 240, '#7A6BD8']] as const).map(([l, n, xp, c], k) => (
        <div key={n + k} className="flex items-center gap-3 rounded-[14px] px-3 py-2.5" style={{ background: k === 1 ? '#E3F2FC' : undefined }}>
          <span className="w-4 text-[17px] font-black">{k + 1}</span>{face(l, c, 38)}
          <span className="flex-1 truncate text-left text-[16px] font-extrabold">{n}</span><span className="text-[14px] font-bold" style={{ color: '#66738C' }}>{xp} XP</span>
        </div>
      ))}
    </div>
  )
  if (i === 2) return (
    <div className="w-[290px] rounded-[24px] p-5 text-left" style={card}>
      <div className="flex items-center gap-3">{face('T', '#2E9E77', 44)}<span className="text-[16px] font-extrabold">Your teacher</span></div>
      <p className="mt-4 w-fit rounded-[18px] rounded-tl-[6px] px-4 py-2.5 text-[15px] font-bold" style={{ background: '#EEF2F7' }}>Lovely tone today!</p>
      <p className="mt-2 flex items-center gap-2.5 rounded-[14px] px-4 py-3 text-[15px] font-bold" style={{ background: '#E3F2FC' }}><Sticker name="clipboard" size={22} tone="accent" />Scales, 10 min a day</p>
    </div>
  )
  return (
    <div className="flex h-[250px] w-[200px] -rotate-3 flex-col items-center justify-center rounded-[24px]" style={{ background: STAGE.skyDeep, color: '#fff' }}>
      <Femata mood="celebrate" tone="sunrise" size={92} />
      <p className="mt-3 text-[44px] font-black leading-none">12</p><p className="text-[15px] font-extrabold">day streak</p>
      <p className="mt-4 text-[13px] font-bold opacity-80">{name} · Femata</p>
    </div>
  )
}
