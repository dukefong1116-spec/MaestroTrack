import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Femata from '@/components/femata/Femata'
import StreakFlame from '@/components/icons/StreakFlame'
import { useAuthStore } from '@/stores/authStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { Face, firstOf } from './bits'

const KEY = 'femata_duet_seen'
const seen = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } }

/** A duet reaching 7, 30 or 100 days: shown once, from any page. */
export default function DuetMoment() {
  const profile = useAuthStore((s) => s.profile)
  const friendships = useFriendsStore((s) => s.friendships)
  const navigate = useNavigate()
  const [show, setShow] = useState<{ pair: string; n: number } | null>(null)

  useEffect(() => {
    if (show) return
    const s = seen()
    const f = friendships.find((x) => x.duet?.on && (x.duet.milestone ?? 0) > (s[x.id] ?? 0))
    if (f) setShow({ pair: f.id, n: f.duet.milestone! })
  }, [friendships, show])

  if (!show || !profile) return null
  const f = friendships.find((x) => x.id === show.pair)
  const friend = f?.members.find((m) => m !== profile.uid) ?? ''
  const person = f?.people?.[friend]
  const close = (to?: string) => {
    try { localStorage.setItem(KEY, JSON.stringify({ ...seen(), [show.pair]: show.n })) } catch { /* private mode */ }
    setShow(null)
    if (to) navigate(to)
  }

  return (
    <div className="fixed inset-0 z-[90] flex flex-col items-center px-6 text-center" style={{ background: 'radial-gradient(120% 70% at 50% 34%, #1D3B6B 0%, #0E2347 62%)', color: '#F5F1E6', paddingTop: 'calc(56px + env(safe-area-inset-top))' }}>
      <div className="flex items-center">
        <span className="rounded-full" style={{ boxShadow: '0 0 0 4px #0E2347' }}><Face p={{ name: profile.displayName, avatar: profile.avatar, instrument: profile.instrument }} size={76} /></span>
        <span className="relative z-10 -mx-4"><StreakFlame streak={show.n} size={128} /></span>
        <span className="rounded-full" style={{ boxShadow: '0 0 0 4px #0E2347' }}><Face p={person} size={76} /></span>
      </div>
      <p className="mt-4 text-[88px] font-black leading-none">{show.n}</p>
      <p className="text-[24px] font-bold">day duet with {firstOf(person)}</p>
      <p className="mt-2 text-[15px]" style={{ color: '#9FB3D6' }}>{show.n} days of practising on the same days. Keep it going!</p>
      <div className="mt-6"><Femata mood="celebrate" tone="glow" onDark size={120} /></div>
      <div className="mt-auto w-full max-w-sm space-y-2.5" style={{ marginBottom: 'calc(40px + env(safe-area-inset-bottom))' }}>
        <button type="button" onClick={() => close(`/student/friends/${friend}`)} className="flex min-h-[54px] w-full items-center justify-center rounded-full text-[16px] font-black tracking-wide" style={{ background: '#4BB6EC', color: '#0E2347' }}>SEE OUR DUET</button>
        <button type="button" onClick={() => close()} className="flex min-h-[50px] w-full items-center justify-center rounded-full text-[15px] font-bold" style={{ color: '#9FB3D6', boxShadow: 'inset 0 0 0 2px #24406E' }}>Close</button>
      </div>
    </div>
  )
}
