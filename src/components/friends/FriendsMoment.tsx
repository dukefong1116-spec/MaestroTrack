import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Bell, Check } from 'lucide-react'
import StreakFlame from '@/components/icons/StreakFlame'
import { useAuthStore } from '@/stores/authStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { useStreak } from '@/hooks/useStreak'
import { nudgeFriend } from '@/lib/firebase/friends'
import { DUET_MIN, addDays } from '@/lib/friends/duet'
import type { FriendPerson } from '@/types'
import { questOf, questShares } from '@/lib/friends/quests'
import QuestIcon from './QuestIcon'
import { BigButton, Face, alreadyNudged, duetView, firstOf, nudgeLeft, nudgeSaid, type DuetView } from './bits'

const SOFT = 'var(--clay-dim)'
const INK = 'var(--clay-ink)'
const GOLD = '#E8890C'
const LINE = 'var(--clay-line)'

/**
 * After a session, straight after the streak: every friend, your duet
 * flames (one lights up here if this session completed today's pair),
 * this week's quests, and a nudge for whoever hasn't played yet.
 */
export default function FriendsMoment({ minutesBefore, onDone }: { minutesBefore: number; onDone: () => void }) {
  const profile = useAuthStore((s) => s.profile)
  const uid = profile?.uid ?? ''
  const friendships = useFriendsStore((s) => s.friendships)
  const streak = useStreak()
  const [said, setSaid] = useState('')
  const [nudged, setNudged] = useState<Record<string, boolean>>({})
  const [busy, setBusy] = useState(false)
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const views = friendships.map((f) => duetView(f, uid, streak.todayMinutes, streak.today))
    .sort((a, b) => Number(b.on) - Number(a.on) || b.count - a.count)
  // My half was already done before this session, so nothing new lit up.
  const wasMine = minutesBefore >= DUET_MIN
  const hero = views.find((v) => v.on && v.me && v.them)
  const unplayed = views.filter((v) => !v.them)
  const isNudged = (v: DuetView) => Boolean(nudged[v.friend]) || alreadyNudged(nudgeLeft(v.f, uid, v.friend))
  const waiting = unplayed.filter((v) => !isNudged(v))
  const dow = (new Date(`${streak.today}T12:00:00Z`).getUTCDay() + 6) % 7
  const monday = addDays(streak.today, -dow)
  const me = { name: profile?.displayName ?? 'You', avatar: profile?.avatar, instrument: profile?.instrument }

  async function nudgeAll() {
    setBusy(true)
    // Only what didn't go is worth words: the button itself says the rest.
    const not: string[] = []
    for (const v of waiting) {
      try {
        const r = await nudgeFriend(v.friend)
        if (r.sent || r.reason === 'wait' || r.reason === 'already') setNudged((n) => ({ ...n, [v.friend]: true }))
        else not.push(nudgeSaid(r.reason, firstOf(v.person), r.next))
      } catch { not.push(`Couldn’t nudge ${firstOf(v.person)}. Try again.`) }
    }
    setSaid([...new Set(not)].join(' · '))
    setBusy(false)
  }

  return (
    <motion.div className="fixed inset-0 z-[61] flex flex-col overflow-y-auto px-5 text-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      style={{ background: 'var(--clay-page)', color: INK, paddingTop: 'calc(24px + env(safe-area-inset-top))' }}>
      <div className="mx-auto my-auto w-full max-w-md py-4">
        {hero && <Hero v={hero} me={me} ignite={!wasMine} reduced={!!reduced} />}
        <p className="text-[12px] font-medium uppercase tracking-[.16em]" style={{ color: 'var(--clay-accent-ink)' }}>Your friends today</p>
        <h2 className="mt-1 text-[26px] font-semibold leading-tight">
          {views.some((v) => v.on && v.me && v.them) ? 'Duets lit 🔥' : views.some((v) => v.on && v.me) ? 'Your half is done!' : views.some((v) => v.on) ? `${DUET_MIN} minutes lights your half` : 'Practise together'}
        </h2>

        <div className="mt-5 space-y-3">
          {views.map((v, i) => (
            <Row key={v.friend} v={v} me={me} i={i} reduced={!!reduced} ignite={v.on && v.me && v.them && !wasMine} uid={uid} monday={monday} nudged={isNudged(v)} />
          ))}
        </div>

        {said && <p className="mt-4 text-[14px] font-medium" style={{ color: SOFT }}>{said}</p>}
      </div>

      <div className="mx-auto w-full max-w-md space-y-2.5 pt-4" style={{ paddingBottom: 'calc(28px + env(safe-area-inset-bottom))' }}>
        {unplayed.length > 0 && !waiting.length && (
          <BigButton kind="grey" disabled><Check size={19} />Already nudged</BigButton>
        )}
        {waiting.length > 0 && (
          <BigButton onClick={nudgeAll} disabled={busy}><Bell size={19} />{waiting.length === 1 ? `Nudge ${firstOf(waiting[0].person)}` : `Nudge ${waiting.length} friends`}</BigButton>
        )}
        <BigButton kind={waiting.length ? 'grey' : 'solid'} onClick={onDone}>Continue</BigButton>
      </div>
    </motion.div>
  )
}

function Row({ v, me, i, reduced, ignite, uid, monday, nudged }: {
  v: DuetView; me: FriendPerson; i: number; reduced: boolean; ignite: boolean; uid: string; monday: string; nudged: boolean
}) {
  // Igniting: the flame sits unlit, then catches.
  const [lit, setLit] = useState(!ignite && v.me && v.them)
  useEffect(() => {
    if (!ignite) return
    const t = setTimeout(() => setLit(true), reduced ? 0 : 700 + i * 350)
    return () => clearTimeout(t)
  }, [ignite, i, reduced])
  const name = firstOf(v.person)
  const quest = questOf(v.f)
  const q = quest && quest.end >= monday ? quest : null
  const share = q ? questShares(q, uid, v.friend).total : 0
  const status = !v.on ? (v.them ? `${name} practised today` : `${name} hasn’t practised yet`)
    : v.me && v.them ? `${v.count}-day duet` : `${name}’s turn · ${v.count}-day duet`

  return (
    <motion.div className="relative overflow-hidden rounded-[20px] px-4 py-3.5 text-left" style={v.on && v.me && v.them
        ? { background: 'linear-gradient(135deg,#FFF1DA 0%,var(--clay-surface) 70%)', boxShadow: 'inset 0 0 0 1.5px rgba(255,138,61,.35)' }
        : { background: 'var(--clay-surface)', boxShadow: `inset 0 0 0 1px ${LINE}` }}
      initial={reduced ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.12 }}>
      {ignite && lit && !reduced && (
        <motion.span aria-hidden className="pointer-events-none absolute left-[52px] top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(255,170,60,.35), transparent 65%)' }}
          initial={{ scale: 0.2, opacity: 1 }} animate={{ scale: 1.6, opacity: 0 }} transition={{ duration: 1.1, ease: 'easeOut' }} />
      )}
      <div className="relative flex items-center gap-3">
        <div className="flex shrink-0 items-center">
          <span className="rounded-full" style={{ boxShadow: `0 0 0 2.5px ${v.me ? '#F5B83D' : LINE}` }}><Face p={me} size={38} /></span>
          <motion.span className="relative z-10 -mx-2" key={lit ? 'lit' : 'unlit'}
            initial={ignite && lit && !reduced ? { scale: 0.3, rotate: -15 } : false} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 11 }}>
            <StreakFlame streak={Math.max(1, v.count)} size={40} state={v.on && lit ? 'lit' : 'unlit'} still={reduced || !(v.on && lit)} />
          </motion.span>
          <span className="rounded-full" style={{ boxShadow: `0 0 0 2.5px ${v.them ? '#FF8A3D' : LINE}` }}><Face p={v.person} size={38} /></span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-medium">{v.person?.name ?? name}</p>
          <p className="text-[13px]" style={{ color: v.on && lit ? GOLD : SOFT }}>{status}</p>
        </div>
        {v.on && (
          <motion.span key={`${v.count}-${lit}`} className="text-[26px] font-semibold tabular-nums" style={{ color: lit ? GOLD : SOFT }}
            initial={ignite && lit && !reduced ? { scale: 1.8, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }}>
            {v.count}
          </motion.span>
        )}
        {!v.them && nudged && <span className="flex items-center gap-1 text-[12.5px] font-medium" style={{ color: SOFT }}><Check size={13} strokeWidth={3} />Nudged</span>}
      </div>
      {q && (
        <div className="relative mt-3">
          <div className="flex items-center justify-between text-[12px] font-medium" style={{ color: SOFT }}>
            <span className="flex items-center gap-1"><QuestIcon type={q.type} size={18} />Friend quest</span>
            <span className="tabular-nums">{q.done ? 'Done! 🎉' : `${Math.round(share * 100)}%`}</span>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full" style={{ background: '#FFE3C2' }}>
            <motion.div className="h-full rounded-full" style={{ background: 'linear-gradient(90deg,#FFE08A,#FF8A3D)', boxShadow: '0 0 8px rgba(255,170,60,.45)' }}
              initial={{ width: 0 }} animate={{ width: `${Math.min(100, share * 100)}%` }} transition={{ duration: reduced ? 0 : 1.1, delay: reduced ? 0 : 0.4 + i * 0.12, ease: 'easeOut' }} />
          </div>
        </div>
      )}
    </motion.div>
  )
}

/** The big flame: the best duet lit today, catching fire if this session lit it. */
function Hero({ v, me, ignite, reduced }: { v: DuetView; me: FriendPerson; ignite: boolean; reduced: boolean }) {
  const [lit, setLit] = useState(!ignite || reduced)
  useEffect(() => {
    if (lit) return
    const t = setTimeout(() => setLit(true), 550)
    return () => clearTimeout(t)
  }, [lit])
  return (
    <div className="relative mb-4 flex flex-col items-center">
      <span aria-hidden className="pointer-events-none absolute top-[60px] h-56 w-56 -translate-y-1/2 rounded-full transition-opacity duration-700"
        style={{ background: 'radial-gradient(circle, rgba(255,200,92,.45), rgba(255,138,61,.12) 45%, transparent 70%)', opacity: lit ? 1 : 0.25 }} />
      {lit && !reduced && ignite && (
        <>
          <motion.span aria-hidden className="pointer-events-none absolute top-[60px] h-64 w-64 -translate-y-1/2 rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(255,170,60,.4), transparent 62%)' }}
            initial={{ scale: 0.2, opacity: 1 }} animate={{ scale: 1.5, opacity: 0.35 }} transition={{ duration: 1.2, ease: 'easeOut' }} />
          {Array.from({ length: 10 }, (_, k) => {
            const a = (k / 10) * Math.PI * 2
            return (
              <motion.span key={k} aria-hidden className="pointer-events-none absolute left-1/2 top-[60px] h-2 w-2 rounded-full" style={{ background: k % 2 ? '#FFE08A' : '#FF8A3D' }}
                initial={{ x: 0, y: 0, opacity: 1, scale: 1 }} animate={{ x: Math.cos(a) * 95, y: Math.sin(a) * 75 - 20, opacity: 0, scale: 0.4 }} transition={{ duration: 0.9, ease: 'easeOut' }} />
            )
          })}
        </>
      )}
      <div className="relative flex items-center">
        <span className="rounded-full" style={{ boxShadow: '0 0 0 4px var(--clay-surface)' }}><Face p={me} size={64} /></span>
        <motion.span className="relative z-10 -mx-4" key={lit ? 'lit' : 'unlit'}
          initial={lit && ignite && !reduced ? { scale: 0.4, y: 10 } : false} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 10 }}>
          <StreakFlame streak={Math.max(1, v.count)} size={112} state={lit ? 'lit' : 'unlit'} still={reduced || !lit} />
        </motion.span>
        <span className="rounded-full" style={{ boxShadow: '0 0 0 4px var(--clay-surface)' }}><Face p={v.person} size={64} /></span>
      </div>
      <motion.p key={`n-${lit}`} className="text-[64px] font-semibold leading-none tabular-nums" style={{ color: lit ? GOLD : SOFT, textShadow: lit ? '0 0 22px rgba(255,170,60,.35)' : 'none' }}
        initial={lit && ignite && !reduced ? { scale: 1.6, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 13 }}>
        {v.count}
      </motion.p>
      <p className="text-[15px] font-medium">{lit ? `day duet with ${firstOf(v.person)} — still burning!` : `day duet with ${firstOf(v.person)}`}</p>
    </div>
  )
}
