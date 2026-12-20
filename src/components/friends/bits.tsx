import type { CSSProperties, ReactNode } from 'react'
import Avatar from '@/components/profile/Avatar'
import { DUET_MIN, localDay } from '@/lib/friends/duet'
import type { FriendPerson, Friendship } from '@/types'

export const ink = 'var(--clay-ink)'
export const dim = 'var(--clay-dim)'
export const accent = 'var(--clay-accent)'
export const accentInk = 'var(--clay-accent-ink)'
/** The friend's colour beside yours, on a duet's week. */
export const FRIEND_DOT = '#E07A9B'

export function Face({ p, size = 44 }: { p?: FriendPerson; size?: number }) {
  return <Avatar src={p?.avatar} name={p?.name ?? 'Friend'} instrument={p?.instrument} size={size} />
}

export const firstOf = (p?: FriendPerson) => (p?.name ?? 'Friend').split(' ')[0]

export function Chip({ children, kind = 'soft', onClick, disabled, style, label }: {
  children: ReactNode
  kind?: 'solid' | 'soft' | 'grey'
  onClick?: () => void
  disabled?: boolean
  style?: CSSProperties
  label?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="inline-flex h-[34px] shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-bold transition-transform active:scale-95 disabled:opacity-50"
      style={{
        ...(kind === 'solid' ? { background: accent, color: 'var(--clay-on-accent)' }
          : kind === 'soft' ? { background: 'var(--clay-accent-soft)', color: accentInk }
          : { background: 'var(--clay-bg)', color: ink }),
        ...style,
      }}
    >
      {children}
    </button>
  )
}

export function BigButton({ children, onClick, kind = 'solid', disabled }: { children: ReactNode; onClick?: () => void; kind?: 'solid' | 'grey'; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-[54px] w-full items-center justify-center gap-2.5 text-[17px] font-bold transition-transform active:scale-[.98] disabled:opacity-50"
      style={{ borderRadius: 'var(--clay-r-md)', ...(kind === 'solid' ? { background: accent, color: 'var(--clay-on-accent)' } : { background: 'var(--clay-bg)', color: ink }) }}
    >
      {children}
    </button>
  )
}

/** A friend's own calendar day right now. */
export function theirDay(f: Friendship, who: string, nowMs = Date.now()) {
  return localDay(nowMs, f.tz?.[who] ?? -new Date(nowMs).getTimezoneOffset())
}

export interface DuetView {
  f: Friendship
  friend: string
  person?: FriendPerson
  on: boolean
  count: number
  best: number
  me: boolean
  them: boolean
  /** A duet asked for and not answered: by you, or by them. */
  invite?: 'me' | 'them'
}

/**
 * One friendship as the app shows it: who the friend is, and where today
 * stands. The server's days, plus today's own minutes so your half shows
 * the moment you save (the server catches up on the next sync).
 */
export function duetView(f: Friendship, uid: string, myMinutesToday: number, today: string): DuetView {
  const friend = f.members.find((m) => m !== uid) ?? ''
  return {
    f,
    friend,
    person: f.people?.[friend],
    on: Boolean(f.duet?.on),
    count: f.duet?.on ? f.duet.count ?? 0 : 0,
    best: f.duet?.best ?? 0,
    me: myMinutesToday >= DUET_MIN || (f.days?.[uid] ?? []).includes(today),
    them: (f.days?.[friend] ?? []).includes(theirDay(f, friend)),
    invite: f.duet?.on || !f.duetInvite ? undefined : f.duetInvite.by === uid ? 'me' : 'them',
  }
}

/** A time of day, the way the phone shows it. */
export const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** Why a nudge didn't go, in a few words. `next` is when one can. */
export function nudgeSaid(reason: string | undefined, name: string, next?: string): string {
  const at = next ? clock(Date.parse(next)) : ''
  switch (reason) {
    case 'off': return `${name} has nudges off`
    case 'done': return `${name} already played today`
    case 'later': return at ? `Quiet hours · next from ${at}` : 'Quiet hours'
    case 'wait': return at ? `Next nudge from ${at}` : 'Wait a little'
    case 'daily': return 'All 6 nudges used today'
    default: return 'No nudges left today'
  }
}

/** You nudged them and can't again just yet: the button stays, and says so. */
export const alreadyNudged = (n: { left: number; next?: number }) => n.left === 0 || Boolean(n.next)

/** Under an "Already nudged" button: when you can again. */
export const nudgeAgain = (n: { left: number; next?: number }) => (n.left === 0 ? 'You can nudge again tomorrow' : n.next ? `Next nudge from ${clock(n.next)}` : '')

/** Nudges you can still send this friend today (their day), and when the next can go. */
export const NUDGES_PER_FRIEND = 2
export function nudgeLeft(f: Friendship, uid: string, friend: string, nowMs = Date.now()): { left: number; next?: number } {
  const day = theirDay(f, friend, nowMs)
  const tz = f.tz?.[friend] ?? -new Date(nowMs).getTimezoneOffset()
  const mine = (f.nudges?.[uid] ?? []).filter((t) => localDay(Date.parse(t), tz) === day)
  const last = mine.length ? Date.parse(mine[mine.length - 1]) + 3 * 3_600_000 : 0
  return { left: Math.max(0, NUDGES_PER_FRIEND - mine.length), next: last > nowMs ? last : undefined }
}
