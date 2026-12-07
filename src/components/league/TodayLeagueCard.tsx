import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { useLeagueStore } from '@/stores/leagueStore'
import { themeFor } from '@/lib/league/themes'
import { moveCounts } from '@/lib/league/rules'
import { TierTrophy } from '@/components/league/TierArt'

function ordinal(n: number) {
  const t = n % 100
  if (t >= 11 && t <= 13) return `${n}th`
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}

/** This week's league on Today, for wide screens: tier, place, XP and what it takes to move up. */
export default function TodayLeagueCard() {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const result = useLeagueStore((s) => s.result)
  const stored = useLeagueStore((s) => s.room)
  const room = stored?.status === 'open' ? stored : null
  if (!profile || profile.leagueOptOut || result?.optedOut || !room) return null

  const uid = profile.uid
  const members = Object.entries(room.members ?? {}).sort((a, b) => b[1].xp - a[1].xp || a[1].xpAt.localeCompare(b[1].xpAt))
  const place = members.findIndex(([id]) => id === uid) + 1
  const xp = room.members?.[uid]?.xp ?? result?.xp ?? 0
  const theme = themeFor(result?.tier ?? profile.league?.tier ?? 0)
  const { up } = moveCounts(members.length)
  const days = Math.max(0, Math.ceil((room.endsAt - Date.now()) / 86_400_000))

  return (
    <button
      type="button"
      onClick={() => navigate('/student/league')}
      className="flex w-full items-center gap-4 p-4 text-left transition-opacity active:opacity-80"
      style={{ background: theme.background, borderRadius: 'var(--clay-r-md)', color: theme.ink }}
    >
      <TierTrophy tier={result?.tier ?? profile.league?.tier ?? 0} size={52} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">{theme.name} league</span>
        <span className="mt-0.5 block text-[13px] tabular-nums" style={{ color: theme.sub }}>
          {place > 0 ? <><b style={{ color: theme.ink }}>{ordinal(place)}</b> · </> : null}{xp} XP
        </span>
        {up > 0 && (
          <span className="mt-0.5 block text-[12px]" style={{ color: theme.sub }}>
            Top {up} move up · {days === 0 ? 'ends today' : `${days} day${days === 1 ? '' : 's'} left`}
          </span>
        )}
      </span>
    </button>
  )
}
