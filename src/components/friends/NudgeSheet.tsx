import { useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import Modal from '@/components/ui/Modal'
import Femata from '@/components/femata/Femata'
import { useAuthStore } from '@/stores/authStore'
import { nudgeFriend, type NudgeResult } from '@/lib/firebase/friends'
import type { FriendPerson } from '@/types'
import { Pips, YOU } from './art'
import { Face, NUDGES_PER_FRIEND, clock, dim, firstOf, ink, nudgeSaid } from './bits'

/**
 * Nudging a friend: sends it, then shows it went — Femata flying from you
 * to them, the push they get, and how many you have left today. When it
 * can't go, says why in a few words.
 */
export function useNudge(friend: string, person: FriendPerson | undefined, count: number): {
  nudge: () => Promise<void>
  busy: boolean
  said: string
  sheet: ReactNode
} {
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState('')
  const [sent, setSent] = useState<NudgeResult | null>(null)
  const name = firstOf(person)

  async function nudge() {
    setBusy(true); setSaid('')
    try {
      const r = await nudgeFriend(friend)
      if (r.sent) setSent(r)
      else setSaid(nudgeSaid(r.reason, name, r.next))
    } catch (e) { setSaid((e as Error).message) }
    setBusy(false)
  }

  const sheet = <NudgeSheet open={!!sent} onClose={() => setSent(null)} person={person} count={count} result={sent} />
  return { nudge, busy, said, sheet }
}

function NudgeSheet({ open, onClose, person, count, result }: { open: boolean; onClose: () => void; person?: FriendPerson; count: number; result: NudgeResult | null }) {
  const profile = useAuthStore((s) => s.profile)
  const reduced = useReducedMotion()
  const me = { name: profile?.displayName ?? 'You', avatar: profile?.avatar, instrument: profile?.instrument }
  const myName = firstOf(me)
  const left = result?.left ?? 0
  const body = count > 0 ? `Your ${count}-day duet needs your practice today.` : '10 minutes today makes day 1.'

  return (
    <Modal open={open} onClose={onClose} title="Nudge sent!" size="sm">
      <div className="relative mx-auto h-[150px] w-full max-w-[320px]">
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 320 150" fill="none" aria-hidden>
          <path d="M50 120 C 110 20, 210 20, 270 110" stroke={YOU} strokeWidth="3" strokeDasharray="2 9" strokeLinecap="round" />
        </svg>
        <span className="absolute bottom-0 left-[14px]"><span className="inline-flex rounded-full" style={{ boxShadow: '0 0 0 4px var(--clay-surface)' }}><Face p={me} size={62} /></span></span>
        <span className="absolute bottom-0 right-[14px]">
          <span className="inline-flex rounded-full" style={{ boxShadow: '0 0 0 4px var(--clay-surface)' }}><Face p={person} size={66} /></span>
          <motion.span className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-semibold text-white" style={{ background: YOU, boxShadow: '0 0 0 3px var(--clay-surface)' }}
            initial={reduced ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: reduced ? 0 : 0.9, type: 'spring', stiffness: 420, damping: 14 }}>
            {NUDGES_PER_FRIEND - left}
          </motion.span>
        </span>
        <motion.span className="absolute left-0 top-0"
          initial={reduced ? { x: 140, y: 6 } : { x: 34, y: 70, rotate: -20 }}
          animate={reduced ? { x: 140, y: 6 } : { x: [34, 140, 236], y: [70, 4, 56], rotate: [-20, 0, 18] }}
          transition={{ duration: 1, ease: 'easeInOut' }}>
          <Femata mood="excited" size={52} />
        </motion.span>
      </div>
      <div className="mt-4 flex items-start gap-3 rounded-[20px] px-3.5 py-3" style={{ background: 'color-mix(in srgb, var(--clay-accent) 10%, var(--clay-surface))', boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--clay-accent) 25%, transparent)' }}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px]" style={{ background: 'var(--clay-surface)' }}><Femata mood="happy" size={30} /></span>
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold" style={{ color: ink }}>Femata · now</span>
          <span className="block text-[13.5px] leading-snug" style={{ color: 'var(--clay-ink-soft)' }}>{myName} is waiting for you 🎵 {body}</span>
        </span>
      </div>
      <div className="mt-3 flex items-center gap-2.5 rounded-[18px] px-4 py-3" style={{ background: 'var(--clay-bg)' }}>
        <Pips left={left} of={NUDGES_PER_FRIEND} />
        <span className="flex-1 text-[14px] font-semibold" style={{ color: ink }}>{left ? `${left} left today` : 'None left today'}</span>
        {left > 0 && result?.next && <span className="text-[13px] font-medium" style={{ color: dim }}>next from {clock(Date.parse(result.next))}</span>}
      </div>
      <button type="button" onClick={onClose} className="mt-4 flex min-h-[54px] w-full items-center justify-center rounded-full text-[17px] font-semibold" style={{ background: 'var(--clay-ink)', color: 'var(--clay-page)' }}>Done</button>
    </Modal>
  )
}
