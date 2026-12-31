import type { Reaction } from '@/types'
import { publicOrigin } from '@/lib/native'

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
export const QUICK_REPLIES = ['Bravo!', 'Your turn!', 'Same time tomorrow?', 'Practicing now', 'Done for today', 'Nice!'] as const
/** What's saved for a quick reply. The security rules list the British
 *  'Practising now', so that is still what's stored; mask() shows it as
 *  'Practicing now'. Drop this once the rules list the new spelling. */
export const quickSaved = (q: string) => (q === 'Practicing now' ? 'Practising now' : q)

/** Femata stickers a friend can send — the rules hold the same list. */
export const FRIEND_STICKERS = ['happy', 'excited', 'proud', 'wink', 'in-love', 'celebrate', 'cool', 'sleepy'] as const

/** What you can put on a message — the rules hold the same keys. */
export const CHAT_REACTIONS: Record<string, string> = { love: '❤️', like: '👍', clap: '👏', laugh: '😂', wow: '😮', music: '🎵' }

/** The secret part of an invite link, from a link, a scan or the address bar. An ID's 6 letters (early links) pass too: the server only asks with those. */
export function inviteFrom(text: string): string | null {
  const code = (/\/f\/([0-9A-Za-z]+)/.exec(text)?.[1] ?? text).replace(/[^0-9A-Za-z]/g, '').toUpperCase()
  return code.length === 12 || code.length === 6 ? code : null
}
export const inviteUrl = (invite: string) => `${publicOrigin()}/f/${invite}`
