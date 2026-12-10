import { formatDistanceToNow } from 'date-fns'
import StreakFlame from '@/components/icons/StreakFlame'
import Femata from '@/components/femata/Femata'
import TakePlayer from '@/components/recordings/TakePlayer'
import { Block } from '@/components/ui/Panel'
import { getFriendTake, react } from '@/lib/firebase/friends'
import { recordingAudio } from '@/lib/firebase/recordings'
import { REACTIONS } from '@/lib/friends/flag'
import type { FriendCard, FriendPerson, Reaction } from '@/types'
import { Face, accent, accentInk, dim, firstOf, ink } from './bits'

/** A friend's saved session, with Bravo / Encore / Fermata. Your own shows who reacted. */
export default function FeedCard({ card, person, me, first }: { card: FriendCard; person?: FriendPerson; me: string; first?: boolean }) {
  const mine = card.owner === me
  const reactions = Object.values(card.bravos ?? {})
  const count = (k: Reaction) => reactions.filter((r) => r.k === k).length
  const own = card.bravos?.[me]?.k
  const when = formatDistanceToNow(new Date(card.createdAt), { addSuffix: true })
  const toggle = (k: Reaction) => { if (!mine) void react(card.owner, card.id, me, own === k ? null : k).catch(() => {}) }

  const chips = (dark: boolean) => (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {REACTIONS.map(({ k, label }) => {
        const n = count(k), on = own === k
        if (mine && !n) return null
        return (
          <button
            key={k}
            type="button"
            disabled={mine}
            onClick={() => toggle(k)}
            aria-pressed={on}
            className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold transition-transform active:scale-95"
            style={dark
              ? (on ? { background: accent, color: '#fff' } : { background: 'rgba(255,255,255,.12)', color: '#F5F1E6' })
              : (on ? { background: 'var(--clay-accent-soft)', color: accentInk } : { background: 'var(--clay-bg)', color: ink })}
          >
            {label}{n ? <span className="tabular-nums" style={{ opacity: 0.7 }}>{n}</span> : null}
          </button>
        )
      })}
    </div>
  )

  if (card.big) {
    return (
      <div className="flex items-center gap-3 rounded-[var(--clay-r-md)] p-4" style={{ background: 'radial-gradient(120% 120% at 20% 0%, #1D3B6B 0%, #0E2347 70%)', color: '#F5F1E6' }}>
        <Femata mood="celebrate" tone="glow" onDark size={68} />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-bold uppercase tracking-widest" style={{ color: '#8FC9F2' }}>{mine ? 'You' : firstOf(person)} · {when}</p>
          <p className="text-[17px] font-bold leading-snug">{card.big.label}</p>
          <p className="text-[12.5px]" style={{ color: '#B9C8E6' }}>{card.minutes} min practised</p>
          {chips(true)}
        </div>
      </div>
    )
  }

  return (
    <Block first={first}>
      <div className="flex items-center gap-3">
        <Face p={person} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold" style={{ color: ink }}>{mine ? 'You' : firstOf(person)}</p>
          <p className="text-[12px]" style={{ color: dim }}>{when}{person?.instrument ? ` · ${person.instrument}` : ''}</p>
        </div>
        {card.streak > 0 && <span className="flex items-center gap-0.5 text-[14px] font-extrabold" style={{ color: ink }}><StreakFlame streak={card.streak} size={18} still />{card.streak}</span>}
      </div>
      <p className="mt-3 text-[26px] font-extrabold leading-none tabular-nums" style={{ color: ink }}>{card.minutes} min</p>
      {(card.pieces.length > 0 || card.categories.length > 0) && (
        <p className="mt-1 text-[13.5px]" style={{ color: dim }}>{[...card.pieces, ...card.categories.filter((c) => !card.pieces.length || c !== 'Pieces')].slice(0, 4).join(' · ')}</p>
      )}
      {card.takeId && (
        <div className="mt-3">
          <TakePlayer
            label="A take from this session"
            wave
            load={async () => {
              const t = await getFriendTake(card.takeId!)
              if (!t) throw new Error('Not shared')
              return recordingAudio(t)
            }}
          />
        </div>
      )}
      {chips(false)}
    </Block>
  )
}
