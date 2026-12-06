import { useState } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { sendVerificationEmail } from '@/lib/firebase/auth'
import Button from '@/components/ui/Button'

const SEEN = 'femata_confirm_email_nudge_'

/**
 * Once per account: older email-and-password accounts never confirmed their
 * address. Until they do, signing in with Google on the same email makes
 * Firebase drop the password, so ask them to confirm it. Gone for good on
 * "Not now" or once the link is sent.
 */
export default function ConfirmEmailNudge() {
  const user = useAuthStore((s) => s.user)
  const [state, setState] = useState<'ask' | 'busy' | 'sent' | 'failed' | 'gone'>('ask')
  // Read as it renders: the account may arrive after this first shows.
  let seen = false
  try { seen = !!user && !!localStorage.getItem(SEEN + user.uid) } catch { /* not remembered */ }
  if (!user || user.emailVerified || !user.providerData.some((p) => p.providerId === 'password') || state === 'gone' || (seen && state !== 'sent')) return null

  function done(next: 'sent' | 'gone') {
    try { localStorage.setItem(SEEN + user!.uid, '1') } catch { /* asked again next time */ }
    setState(next)
  }
  async function send() {
    setState('busy')
    try { await sendVerificationEmail(); done('sent') } catch { setState('failed') }
  }

  return (
    <div className="mx-1 rounded-[18px] px-4 py-3.5" style={{ background: 'var(--clay-surface)', border: '1px solid var(--clay-line)' }}>
      <p className="text-[14px] font-bold" style={{ color: 'var(--clay-ink)' }}>Confirm your email</p>
      <p className="mt-1 text-[13px]" style={{ color: 'var(--clay-dim)' }}>
        {state === 'sent'
          ? `Sent to ${user.email}. Tap the link in it, then you're all set.`
          : 'So your password keeps working and a reset can always reach you.'}
      </p>
      {state === 'failed' && (
        <p className="mt-1 text-[13px] font-medium" style={{ color: 'var(--clay-danger)' }}>Could not send it. Try again in a minute.</p>
      )}
      {state !== 'sent' && (
        <div className="mt-3 flex gap-2">
          <Button size="sm" onClick={send} loading={state === 'busy'}>Send link</Button>
          <Button size="sm" variant="ghost" onClick={() => done('gone')}>Not now</Button>
        </div>
      )}
    </div>
  )
}
