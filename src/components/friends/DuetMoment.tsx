import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Femata from '@/components/femata/Femata'
import StreakFlame from '@/components/icons/StreakFlame'
import { useAuthStore } from '@/stores/authStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { useStreak } from '@/hooks/useStreak'
import { QUESTS, questOf } from '@/lib/friends/quests'
import { Chest, FreezeArt, Grain, TrophyArt, YOU } from './art'
import { Face, duetView, firstOf } from './bits'

const KEY = 'femata_duet_seen'
const NUDGE_KEY = 'femata_nudge_seen'
const QUEST_KEY = 'femata_quest_seen'
function read<T>(key: string): Record<string, T> { try { return JSON.parse(localStorage.getItem(key) || '{}') } catch { return {} } }
function write(key: string, id: string, v: unknown) { try { localStorage.setItem(key, JSON.stringify({ ...read(key), [id]: v })) } catch { /* private mode */ } }
const seen = () => read<number>(KEY)

type Show = { kind: 'duet'; pair: string; n: number } | { kind: 'nudge'; pair: string; at: string } | { kind: 'quest'; pair: string; start: string }

/**
 * A friend's big moments, from any page, one at a time and each once: a
 * duet reaching 7, 30 or 100 days, a quest you two finished, and a friend
 * nudging you on a day you haven't played yet.
 */
export default function DuetMoment() {
  const profile = useAuthStore((s) => s.profile)
  const friendships = useFriendsStore((s) => s.friendships)
  const streak = useStreak()
  const navigate = useNavigate()
  const [show, setShow] = useState<Show | null>(null)
  const uid = profile?.uid ?? ''

  useEffect(() => {
    if (show || !uid) return
    const s = seen()
    const m = friendships.find((x) => x.duet?.on && (x.duet.milestone ?? 0) > (s[x.id] ?? 0))
    if (m) { setShow({ kind: 'duet', pair: m.id, n: m.duet.milestone! }); return }
    const qs = read<string>(QUEST_KEY)
    const q = friendships.find((x) => { const quest = questOf(x); return quest?.done && quest.start !== qs[x.id] && streak.today <= quest.end })
    if (q) { setShow({ kind: 'quest', pair: q.id, start: questOf(q)!.start }); return }
    const ns = read<string>(NUDGE_KEY)
    const n = friendships.find((x) => {
      const friend = x.members.find((u) => u !== uid) ?? ''
      const at = x.nudged?.[friend]
      return at && Date.now() - Date.parse(at) < 20 * 3_600_000 && at !== ns[x.id] && !duetView(x, uid, streak.todayMinutes, streak.today).me
    })
    if (n) setShow({ kind: 'nudge', pair: n.id, at: n.nudged![n.members.find((u) => u !== uid)!] })
  }, [friendships, show, uid, streak.today, streak.todayMinutes])

  if (!show || !profile) return null
  if (show.kind !== 'duet') return <FriendMoment show={show} onClose={() => setShow(null)} />
  const f = friendships.find((x) => x.id === show.pair)
  const friend = f?.members.find((m) => m !== profile.uid) ?? ''
  const person = f?.people?.[friend]
  const close = (to?: string) => {
    write(KEY, show.pair, show.n)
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

/** "Ana nudged you", or the chest of a finished quest. */
function FriendMoment({ show, onClose }: { show: Exclude<Show, { kind: 'duet' }>; onClose: () => void }) {
  const profile = useAuthStore((s) => s.profile)
  const f = useFriendsStore((s) => s.friendships.find((x) => x.id === show.pair))
  const navigate = useNavigate()
  const uid = profile?.uid ?? ''
  const friend = f?.members.find((m) => m !== uid) ?? ''
  const person = f?.people?.[friend]
  const name = firstOf(person)
  const close = (to?: string) => {
    if (show.kind === 'nudge') write(NUDGE_KEY, show.pair, show.at)
    else write(QUEST_KEY, show.pair, show.start)
    onClose()
    if (to) navigate(to)
  }
  if (!f) return null
  const shell = 'fixed inset-0 z-[90] flex flex-col items-center px-6 text-center'
  const pad = { paddingTop: 'calc(72px + env(safe-area-inset-top))' }
  const bottom = { marginBottom: 'calc(40px + env(safe-area-inset-bottom))' }
  const primary = 'flex min-h-[56px] w-full items-center justify-center rounded-full text-[17px] font-black'

  if (show.kind === 'nudge') {
    const count = f.duet?.on ? f.duet.count ?? 0 : 0
    const end = new Date(); end.setHours(24, 0, 0, 0)
    const mins = Math.max(0, Math.round((end.getTime() - Date.now()) / 60_000))
    return (
      <div className={shell} style={{ ...pad, background: 'radial-gradient(120% 70% at 50% 30%, #1D3B6B 0%, #0E2347 65%)', color: '#F5F1E6' }}>
        <Grain o={0.14} blend="overlay" />
        <div className="relative">
          <span className="relative flex rounded-full" style={{ boxShadow: `0 0 0 5px ${YOU}, 0 0 0 12px rgba(75,182,236,.22)` }}><Face p={person} size={112} /></span>
          <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 rounded-full px-3 py-1 text-[12px] font-black tracking-wider" style={{ background: YOU, color: '#0E2347' }}>NUDGE</span>
          <span className="absolute -right-12 -top-7"><Femata mood="excited" tone="glow" onDark size={70} /></span>
        </div>
        <p className="relative mt-9 text-[32px] font-black leading-tight">{name} nudged you</p>
        {count > 0 && (
          <div className="relative mt-5 rounded-[20px] px-5 py-3" style={{ background: 'rgba(255,255,255,.08)' }}>
            <p className="text-[11.5px] font-black tracking-[.14em]" style={{ color: '#9AD3FF' }}>YOUR {count}-DAY DUET ENDS IN</p>
            <p className="mt-0.5 text-[30px] font-black tabular-nums">{Math.floor(mins / 60)}h {mins % 60}m</p>
          </div>
        )}
        <div className="relative mt-auto w-full max-w-sm space-y-2.5" style={bottom}>
          <button type="button" onClick={() => close('/student/session')} className={primary} style={{ background: YOU, color: '#0E2347', boxShadow: '0 6px 0 #2C7FAA' }}>Play 10 minutes</button>
          <button type="button" onClick={() => close(`/student/friends/${friend}/chat`)} className="flex min-h-[50px] w-full items-center justify-center rounded-full text-[15px] font-bold" style={{ color: '#D3DEF2', boxShadow: 'inset 0 0 0 2px rgba(255,255,255,.16)' }}>Send {name} a sticker</button>
          <button type="button" onClick={() => close()} className="w-full py-2 text-[14px] font-bold" style={{ color: '#9FB3D6' }}>Later</button>
        </div>
      </div>
    )
  }

  const q = questOf(f)
  const trust = q ? QUESTS[q.type]?.trust : false
  const freezes = trust ? 0 : q?.level === 'hard' ? 2 : 1
  const badge = trust || q?.level !== 'easy'
  return (
    <div className={shell} style={{ ...pad, background: 'radial-gradient(120% 70% at 50% 34%, #1D3B6B 0%, #0E2347 70%)', color: '#F5F1E6' }}>
      <Grain o={0.14} blend="overlay" />
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[22%] h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2" style={{ background: 'repeating-conic-gradient(from 0deg, rgba(154,211,255,.16) 0deg 9deg, transparent 9deg 22deg)', maskImage: 'radial-gradient(circle, #000 18%, transparent 62%)', WebkitMaskImage: 'radial-gradient(circle, #000 18%, transparent 62%)' }} />
      <p className="relative text-[13px] font-black tracking-[.22em]" style={{ color: '#FFD36B' }}>QUEST COMPLETE</p>
      <div className="relative mt-2"><Chest open size={190} /></div>
      <p className="relative text-[32px] font-black leading-tight">You and {name} did it</p>
      <div className="relative mt-6 grid w-full max-w-sm gap-3" style={{ gridTemplateColumns: freezes && badge ? '1fr 1fr' : '1fr' }}>
        {freezes > 0 && <div className="flex flex-col items-center rounded-[22px] px-3 py-4" style={{ background: 'rgba(255,255,255,.07)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.12)' }}><FreezeArt size={36} /><p className="mt-2 text-[16px] font-black">+{freezes} freeze{freezes > 1 ? 's' : ''}</p><p className="text-[12.5px]" style={{ color: '#A9BCE0' }}>each</p></div>}
        {badge && <div className="flex flex-col items-center rounded-[22px] px-3 py-4" style={{ background: 'rgba(255,255,255,.07)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.12)' }}><TrophyArt size={36} /><p className="mt-2 text-[16px] font-black">{q?.level === 'hard' && !trust ? 'Gold badge' : 'Quest badge'}</p><p className="text-[12.5px]" style={{ color: '#A9BCE0' }}>for both of you</p></div>}
      </div>
      <div className="relative mt-auto w-full max-w-sm space-y-2.5" style={bottom}>
        <button type="button" onClick={() => close(`/student/friends/${friend}`)} className={primary} style={{ background: YOU, color: '#0E2347', boxShadow: '0 6px 0 #2C7FAA' }}>Pick the next quest</button>
        <button type="button" onClick={() => close()} className="w-full py-2 text-[14px] font-bold" style={{ color: '#9FB3D6' }}>Close</button>
      </div>
    </div>
  )
}
