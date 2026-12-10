import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, Plus } from 'lucide-react'
import PageHeader from '@/components/common/PageHeader'
import Femata from '@/components/femata/Femata'
import StreakFlame from '@/components/icons/StreakFlame'
import Sticker from '@/components/stickers/Sticker'
import { Panel, Legend } from '@/components/ui/Panel'
import InviteSheet from '@/components/friends/InviteSheet'
import FeedCard from '@/components/friends/FeedCard'
import { Chip, Face, NUDGE_SAID, dim, duetView, firstOf, ink, type DuetView } from '@/components/friends/bits'
import { useAuthStore } from '@/stores/authStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { useStreak } from '@/hooks/useStreak'
import { useFriendFeed } from '@/hooks/useFriendFeed'
import { nudgeFriend, setDuet } from '@/lib/firebase/friends'
import { DUET_MAX } from '@/lib/friends/duet'

const TABS = [{ id: 'duets', label: 'Duets' }, { id: 'feed', label: 'Feed' }] as const

/**
 * The Friends tab: duet streaks and friends, the feed of their practice,
 * and the way into the weekly league (which this tab took the place of).
 */
export default function FriendsPage() {
  const profile = useAuthStore((s) => s.profile)
  const uid = profile?.uid ?? ''
  const { friendships, loaded, justAdded, setJustAdded } = useFriendsStore()
  const streak = useStreak()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'feed' ? 'feed' : 'duets'
  const [inviting, setInviting] = useState(false)
  const [said, setSaid] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState('')

  const views = friendships.map((f) => duetView(f, uid, streak.todayMinutes, streak.today))
  const duets = views.filter((v) => v.on).sort((a, b) => b.count - a.count)
  const rest = views.filter((v) => !v.on)
  const feed = useFriendFeed([uid, ...views.map((v) => v.friend)], tab === 'feed' && !!uid)
  const people = {
    ...Object.fromEntries(friendships.flatMap((f) => Object.entries(f.people ?? {}))),
    [uid]: { name: profile?.displayName ?? 'You', avatar: profile?.avatar, instrument: profile?.instrument },
  }

  useEffect(() => {
    if (!justAdded) return
    const t = setTimeout(() => setJustAdded(null), 6000)
    return () => clearTimeout(t)
  }, [justAdded, setJustAdded])

  async function nudge(v: DuetView) {
    setBusy(v.friend)
    try {
      const r = await nudgeFriend(v.friend)
      setSaid((s) => ({ ...s, [v.friend]: r.sent ? `Nudged ${firstOf(v.person)}` : NUDGE_SAID[r.reason ?? 'already'] }))
    } catch (e) { setSaid((s) => ({ ...s, [v.friend]: (e as Error).message })) }
    setBusy('')
  }

  async function start(v: DuetView) {
    setBusy(v.friend)
    try { await setDuet(v.friend, true) } catch (e) { setSaid((s) => ({ ...s, [v.friend]: (e as Error).message })) }
    setBusy('')
  }

  const switcher = (mb: string) => (
    <div className={`${mb} flex p-1`} style={{ background: 'var(--clay-bg-deep)', borderRadius: 999 }} role="tablist">
      {TABS.map((t) => {
        const active = tab === t.id
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setParams(t.id === 'duets' ? {} : { tab: t.id }, { replace: true })}
            className="flex-1 py-2 text-center text-[13px] font-semibold transition-colors"
            style={{ borderRadius: 999, background: active ? 'var(--clay-surface)' : 'transparent', color: active ? ink : dim }}
          >
            {t.label}
          </button>
        )
      })}
    </div>
  )

  const row = (v: DuetView, i: number) => (
    <div key={v.friend} style={i ? { borderTop: '1px solid var(--clay-line)' } : undefined}>
      <div className="flex items-center gap-3 px-5 py-3.5">
        <button type="button" onClick={() => navigate(`/student/friends/${v.friend}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <Face p={v.person} size={40} />
          <span className="min-w-0 flex-1">
            <span className="block text-[15.5px] font-bold" style={{ color: ink }}>{firstOf(v.person)}</span>
            <span className="block truncate text-[12.5px]" style={{ color: v.them ? 'var(--clay-success-fg)' : dim }}>
              {v.on ? (v.them && v.me ? 'Both played today' : v.them ? 'Played today. Your turn!' : v.me ? 'You played. Waiting on them' : 'Not played yet')
                : v.them ? 'Practised today' : 'Friends'}
            </span>
          </span>
          {v.on && <span className="flex items-center gap-0.5 text-[15px] font-extrabold tabular-nums" style={{ color: ink }}><StreakFlame streak={v.count} size={19} still />{v.count}</span>}
        </button>
        {v.on ? (!v.them && <Chip onClick={() => nudge(v)} disabled={busy === v.friend} style={{ height: 30, fontSize: 12.5, paddingInline: 11 }}>Nudge</Chip>)
          : <Chip kind="grey" onClick={() => start(v)} disabled={busy === v.friend || duets.length >= DUET_MAX} style={{ height: 30, fontSize: 12.5, paddingInline: 11 }}>Start duet</Chip>}
      </div>
      {said[v.friend] && <p className="-mt-2 px-5 pb-3 text-[12px]" style={{ color: dim }}>{said[v.friend]}</p>}
    </div>
  )

  const league = (
    <Link to="/student/league" className="flex items-center gap-3 rounded-[var(--clay-r-md)] px-4 py-3.5" style={{ background: 'var(--clay-surface)', border: '1px solid var(--clay-line)' }}>
      <Sticker name="trophy" size={26} tone="accent" />
      <span className="flex-1">
        <span className="block text-[15px] font-bold" style={{ color: ink }}>Weekly league</span>
        <span className="block text-[12.5px]" style={{ color: dim }}>{profile?.leagueOptOut ? 'Switched off' : 'Your room and this week’s ranks'}</span>
      </span>
      <ChevronRight size={18} style={{ color: 'var(--clay-faint)' }} />
    </Link>
  )

  return (
    <div>
      <PageHeader
        title="Friends"
        actions={
          <div className="flex items-center gap-3">
            <div className="hidden w-[260px] lg:block">{switcher('mb-0')}</div>
            <button type="button" onClick={() => setInviting(true)} aria-label="Invite a friend" className="glass flex h-11 w-11 items-center justify-center rounded-full" style={{ color: ink }}><Plus size={22} /></button>
          </div>
        }
      />
      <div className="lg:hidden">{switcher('mb-4')}</div>

      {justAdded && (
        <p className="mb-4 rounded-[var(--clay-r-md)] px-4 py-3 text-[14px] font-semibold" style={{ background: 'rgba(75,192,142,.14)', color: 'var(--clay-success-fg)' }}>
          You and {justAdded.split(' ')[0]} are friends now 🎉
        </p>
      )}

      {tab === 'duets' ? (
        <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
          <div className="space-y-4">
            <div className="flex items-center gap-3 overflow-hidden rounded-[var(--clay-r-md)] p-4" style={{ background: 'radial-gradient(120% 120% at 20% 0%, #1D3B6B 0%, #0E2347 70%)', color: '#F5F1E6' }}>
              <Femata mood="excited" tone="glow" onDark size={64} />
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold">Practise with a friend</p>
                <p className="text-[12.5px]" style={{ color: '#B9C8E6' }}>Start a duet streak. You both get a freeze.</p>
              </div>
              <Chip kind="solid" onClick={() => setInviting(true)}>Invite</Chip>
            </div>
            {league}
          </div>
          <div className="space-y-4">
            {loaded && !friendships.length && (
              <Panel>
                <div className="flex flex-col items-center px-6 py-8 text-center">
                  <Femata mood="happy" size={92} />
                  <p className="mt-2 text-[16px] font-bold" style={{ color: ink }}>No friends here yet</p>
                  <p className="mt-1 max-w-xs text-[13.5px]" style={{ color: dim }}>Send your link to someone who plays. Friends join only with your link, QR code or friend code.</p>
                </div>
              </Panel>
            )}
            {duets.length > 0 && (
              <Panel>
                <div className="px-5 pt-4"><Legend title={`Duet streaks · ${duets.length} of ${DUET_MAX}`} /></div>
                {duets.map(row)}
              </Panel>
            )}
            {rest.length > 0 && (
              <Panel>
                <div className="px-5 pt-4"><Legend title={`Friends · ${friendships.length}`} /></div>
                {rest.map(row)}
              </Panel>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3.5 lg:max-w-2xl">
          {!feed.length && (
            <Panel>
              <div className="flex flex-col items-center px-6 py-8 text-center">
                <Femata mood="sleepy" size={86} />
                <p className="mt-2 text-[15px] font-bold" style={{ color: ink }}>Nothing yet</p>
                <p className="mt-1 max-w-xs text-[13.5px]" style={{ color: dim }}>When you or a friend saves a practice session, it shows up here.</p>
              </div>
            </Panel>
          )}
          {feed.map((c) => c.big
            ? <FeedCard key={`${c.owner}/${c.id}`} card={c} person={people[c.owner]} me={uid} />
            : <Panel key={`${c.owner}/${c.id}`}><FeedCard card={c} person={people[c.owner]} me={uid} first /></Panel>)}
        </div>
      )}

      <InviteSheet open={inviting} onClose={() => setInviting(false)} />
    </div>
  )
}
