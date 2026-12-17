import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Bell, ChevronRight } from 'lucide-react'
import PageHeader from '@/components/common/PageHeader'
import Femata from '@/components/femata/Femata'
import StreakFlame from '@/components/icons/StreakFlame'
import Sticker from '@/components/stickers/Sticker'
import { Panel, Legend } from '@/components/ui/Panel'
import InviteSheet from '@/components/friends/InviteSheet'
import { AddByIdSheet, AddMenu, RequestsSheet, ScanSheet, type AddWhat } from '@/components/friends/AddFriends'
import FeedCard from '@/components/friends/FeedCard'
import { Chip, Face, dim, duetView, firstOf, ink, nudgeLeft, nudgeSaid, type DuetView } from '@/components/friends/bits'
import { Grain, Pips, SplitFlame, TrophyArt, YOU, THEM, card } from '@/components/friends/art'
import QuestIcon from '@/components/friends/QuestIcon'
import { QUESTS, questOf, questShares } from '@/lib/friends/quests'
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
  const [sheet, setSheet] = useState<AddWhat | null>(params.get('requests') ? 'requests' : null)
  const setInviting = (on: boolean) => setSheet(on ? 'invite' : null)
  const incoming = useFriendsStore((s) => s.incoming)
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
      setSaid((s) => ({ ...s, [v.friend]: r.sent ? `Nudged ${firstOf(v.person)} · ${r.left ?? 0} left today` : nudgeSaid(r.reason, firstOf(v.person), r.next) }))
    } catch (e) { setSaid((s) => ({ ...s, [v.friend]: (e as Error).message })) }
    setBusy('')
  }

  async function start(v: DuetView) {
    setBusy(v.friend)
    try {
      const r = await setDuet(v.friend, true)
      if (r.invited) setSaid((s) => ({ ...s, [v.friend]: `Duet invite sent. It starts when ${firstOf(v.person)} says yes.` }))
    } catch (e) { setSaid((s) => ({ ...s, [v.friend]: (e as Error).message })) }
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

  // Each duet its own coloured card; friends without one, plain.
  const TINTS = [
    { bg: 'linear-gradient(150deg,#DDF0FF,#BFE2FB)', ink: '#0F3F69', soft: '#3E6C93' },
    { bg: 'linear-gradient(150deg,#E6F7EF,#C3EBD7)', ink: '#0E5A3A', soft: '#3C7A5C' },
    { bg: 'linear-gradient(150deg,#F1EAFF,#DCCDFB)', ink: '#53206E', soft: '#7A4F92' },
    { bg: 'linear-gradient(150deg,#FFF1E4,#FFDDBF)', ink: '#7A3A10', soft: '#9A5A30' },
  ]
  const row = (v: DuetView, i: number) => {
    const t = v.on ? TINTS[i % TINTS.length] : null
    const name = firstOf(v.person)
    const q = questOf(v.f)
    const quest = q && !q.done && streak.today <= q.end ? q : null
    const share = quest ? questShares(quest, uid, v.friend) : null
    const { left } = nudgeLeft(v.f, uid, v.friend)
    const status = v.on ? (v.me && v.them ? 'Both played today' : v.me ? `Waiting for ${name}` : v.them ? `${name} played · your turn` : 'Nobody’s played yet')
      : v.invite === 'them' ? 'Wants to start a duet' : v.invite === 'me' ? 'Duet invite sent' : v.them ? 'Practised today' : 'Friends'
    return (
      <div key={v.friend} className="relative p-4" style={{ ...card, ...(t ? { background: t.bg, boxShadow: 'none' } : {}) }}>
        {t && <Grain o={0.07} />}
        <div className="relative flex items-center gap-3">
          <button type="button" onClick={() => navigate(`/student/friends/${v.friend}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <span className="inline-flex shrink-0 rounded-full" style={{ boxShadow: '0 0 0 3px rgba(255,255,255,.9)' }}><Face p={v.person} size={52} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[18px] font-black" style={{ color: t?.ink ?? ink }}>{name}</span>
              <span className="block truncate text-[13.5px] font-semibold" style={{ color: t?.soft ?? dim }}>{status}</span>
            </span>
            {v.on && (
              <span className="flex shrink-0 flex-col items-center">
                <SplitFlame left={v.them} right={v.me} size={38} streak={Math.max(1, v.count)} />
                <span className="text-[17px] font-black tabular-nums leading-none" style={{ color: t?.ink ?? ink }}>{v.count}</span>
              </span>
            )}
          </button>
          {!v.on && (v.invite === 'them' ? <Chip kind="solid" onClick={() => start(v)} disabled={busy === v.friend || duets.length >= DUET_MAX} style={{ height: 32, fontSize: 13 }}>Accept duet</Chip>
            : v.invite !== 'me' && <Chip kind="grey" onClick={() => start(v)} disabled={busy === v.friend || duets.length >= DUET_MAX} style={{ height: 32, fontSize: 13 }}>Start duet</Chip>)}
        </div>
        {quest && share && (
          <button type="button" onClick={() => navigate(`/student/friends/${v.friend}`)} className="relative mt-3 flex w-full items-center gap-2.5 rounded-[16px] px-3 py-2" style={{ background: 'rgba(255,255,255,.55)' }}>
            <QuestIcon type={quest.type} size={26} />
            <span className="shrink-0 text-[13.5px] font-extrabold" style={{ color: t?.ink ?? ink }}>{QUESTS[quest.type].title}</span>
            <span className="flex h-2 flex-1 overflow-hidden rounded-full" style={{ background: 'rgba(0,0,0,.08)' }}>
              <span style={{ width: `${share.mine * 100}%`, background: YOU }} /><span style={{ width: `${share.theirs * 100}%`, background: THEM }} />
            </span>
            <span className="text-[12.5px] font-black tabular-nums" style={{ color: t?.ink ?? ink }}>{Math.round(share.total * 100)}%</span>
          </button>
        )}
        {v.on && v.me && !v.them && (
          <button type="button" onClick={() => nudge(v)} disabled={busy === v.friend || left === 0}
            className="relative mt-3 flex h-[46px] w-full items-center justify-center gap-2 rounded-full text-[15px] font-black disabled:opacity-60" style={{ background: 'var(--clay-surface)', color: t?.ink ?? ink }}>
            <Bell size={17} />Nudge {name}<Pips left={left} />
          </button>
        )}
        {said[v.friend] && <p className="relative mt-2 text-center text-[12.5px] font-semibold" style={{ color: t?.soft ?? dim }}>{said[v.friend]}</p>}
      </div>
    )
  }

  const league = (
    <Link to="/student/league" className="flex items-center gap-3 px-4 py-3" style={card}>
      <span className="flex h-11 w-11 items-center justify-center rounded-[14px]" style={{ background: 'color-mix(in srgb, var(--clay-accent) 12%, var(--clay-surface))' }}><TrophyArt size={32} /></span>
      <span className="flex-1">
        <span className="block text-[15px] font-extrabold" style={{ color: ink }}>Weekly league</span>
        {profile?.leagueOptOut && <span className="block text-[12.5px]" style={{ color: dim }}>Switched off</span>}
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
            <AddMenu onPick={setSheet} />
          </div>
        }
      />
      <div className="lg:hidden">{switcher('mb-4')}</div>

      {incoming.length > 0 && (
        <button type="button" onClick={() => setSheet('requests')} className="mb-4 flex w-full items-center gap-3 rounded-[var(--clay-r-md)] px-4 py-3 text-left" style={{ background: 'var(--clay-accent-soft)' }}>
          <span className="flex -space-x-2">{incoming.slice(0, 3).map((r) => <span key={r.id} className="rounded-full" style={{ boxShadow: '0 0 0 2px var(--clay-surface)' }}><Face p={r.people?.[r.from]} size={30} /></span>)}</span>
          <span className="flex-1 text-[14px] font-bold" style={{ color: 'var(--clay-accent-ink)' }}>{incoming.length === 1 ? `${firstOf(incoming[0].people?.[incoming[0].from])} wants to be friends` : `${incoming.length} friend requests`}</span>
          <ChevronRight size={18} style={{ color: 'var(--clay-accent-ink)' }} />
        </button>
      )}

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
                  <p className="mt-1 max-w-xs text-[13.5px]" style={{ color: dim }}>Send your link to someone who plays. Share your link, or tap + to add someone by their Femata ID.</p>
                </div>
              </Panel>
            )}
            {duets.length > 0 && <div className="space-y-3">{duets.map(row)}</div>}
            {rest.length > 0 && (
              <div className="space-y-3">
                <Legend title={`Friends · ${rest.length}`} />
                {rest.map((v, i) => row(v, i))}
              </div>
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

      <InviteSheet open={sheet === 'invite'} onClose={() => setSheet(null)} />
      <ScanSheet open={sheet === 'scan'} onClose={() => setSheet(null)} />
      <AddByIdSheet open={sheet === 'id'} onClose={() => setSheet(null)} />
      <RequestsSheet open={sheet === 'requests'} onClose={() => { setSheet(null); if (params.get('requests')) setParams({}, { replace: true }) }} />
    </div>
  )
}
