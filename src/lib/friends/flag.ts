import type { Reaction } from '@/types'

/**
 * Friends is switched on per deploy (VITE_FRIENDS=1): on staging first,
 * production when it has been tried. Off, the app is exactly as before —
 * the League tab, no friend rows, no routes.
 */
export const FRIENDS_ON = import.meta.env.VITE_FRIENDS === '1' || import.meta.env.VITE_USE_EMULATOR === '1'

/**
 * The friends' practice feed, put away for now: the weekly league has its
 * tab. true brings back the tab, its two settings and the cards written
 * after each session.
 */
export const FEED_ON: boolean = false

export const REACTIONS: { k: Reaction; label: string }[] = [
  { k: 'bravo', label: 'Bravo' },
  { k: 'encore', label: 'Encore' },
  { k: 'fermata', label: 'Fermata' },
]

/** The only words a kid pair can send — the rules hold the same list. */
export const QUICK_REPLIES = ['Bravo!', 'Your turn!', 'Same time tomorrow?', 'Practising now', 'Done for today', 'Nice!'] as const

/** Femata stickers a friend can send. */
export const FRIEND_STICKERS = ['happy', 'excited', 'proud', 'wink', 'in-love', 'celebrate', 'cool', 'sleepy'] as const

export const inviteUrl = (code: string) => `https://femataus.com/f/${code}`
export const prettyCode = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`
