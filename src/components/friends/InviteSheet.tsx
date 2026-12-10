import { useEffect, useState } from 'react'
import { Copy, Lock, QrCode, Share } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import QRCode from '@/components/ui/QRCode'
import QRScanner from '@/components/ui/QRScanner'
import Femata from '@/components/femata/Femata'
import { useAuthStore } from '@/stores/authStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { getMyCode, redeemCode } from '@/lib/firebase/friends'
import { updateUserProfile } from '@/lib/firebase/teacher'
import { inviteUrl, prettyCode } from '@/lib/friends/flag'
import { shareLink } from '@/lib/share/destinations'
import { BigButton, dim, ink } from './bits'

/**
 * Your invite: a QR code, a link and a code — and the box for a friend's
 * code. Asks a birth year first, once: it decides what a pair can send
 * each other (under 13s get stickers and quick replies only).
 */
export default function InviteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useAuthStore((s) => s.profile)
  const [code, setCode] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [said, setSaid] = useState('')
  const [theirs, setTheirs] = useState('')
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [year, setYear] = useState('')
  const hasYear = Number.isInteger(profile?.birthYear)

  useEffect(() => {
    if (!open || !hasYear || code) return
    getMyCode().then(setCode).catch((e) => setError(e.message))
  }, [open, hasYear, code])

  useEffect(() => { if (!open) { setSaid(''); setError(''); setTheirs(''); setScanning(false) } }, [open])

  async function saveYear() {
    const y = Number(year)
    if (!profile || !y) return
    setBusy(true)
    try {
      await updateUserProfile(profile.uid, { birthYear: y })
      useAuthStore.getState().setProfile({ ...profile, birthYear: y })
    } catch { setError('That didn’t save. Try again.') }
    setBusy(false)
  }

  async function add(raw: string) {
    const m = /\/f\/([0-9A-Za-z]{6})/.exec(raw)
    const c = (m ? m[1] : raw).replace(/[^0-9A-Za-z]/g, '').toUpperCase()
    if (c.length !== 6) { setError('A friend code is 6 letters and numbers.'); return }
    setBusy(true); setError('')
    try {
      const r = await redeemCode(c)
      useFriendsStore.getState().setJustAdded(r.friend.name)
      setSaid(r.already ? `You and ${r.friend.name.split(' ')[0]} are already friends.` : `You and ${r.friend.name.split(' ')[0]} are friends now 🎉`)
      setTheirs('')
    } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  async function share() {
    if (!code) return
    const out = await shareLink(inviteUrl(code), `Practise with me on Femata! We can keep a duet streak going. My code is ${code}.`)
    if (out === 'copied') setSaid('Invite copied.')
  }

  const thisYear = new Date().getFullYear()
  return (
    <Modal open={open} onClose={onClose} title="Invite a friend" size="sm">
      {!hasYear ? (
        <div className="flex flex-col items-center text-center">
          <Femata mood="thinking" size={76} />
          <p className="mt-2 text-[16px] font-bold" style={{ color: ink }}>First, what year were you born?</p>
          <p className="mt-1 text-[13.5px]" style={{ color: dim }}>It keeps friends safe: under 13s chat with stickers and quick replies. Nobody sees it.</p>
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            aria-label="Year you were born"
            className="mt-4 h-12 w-full rounded-[var(--clay-r-md)] px-4 text-[16px]"
            style={{ background: 'var(--clay-bg)', color: ink }}
          >
            <option value="">Choose a year</option>
            {Array.from({ length: 95 }, (_, i) => thisYear - 4 - i).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <div className="mt-4 w-full"><BigButton onClick={saveYear} disabled={!year || busy}>Continue</BigButton></div>
          {error && <p className="mt-2 text-[13px]" style={{ color: 'var(--clay-danger-fg, #c0392b)' }}>{error}</p>}
        </div>
      ) : scanning ? (
        <QRScanner onFound={(t) => { setScanning(false); void add(t) }} onCancel={() => setScanning(false)} />
      ) : (
        <div className="flex flex-col items-center text-center">
          <Femata mood="wink" size={64} />
          <p className="mt-1 text-[14px]" style={{ color: dim }}>They scan this or open your link. Practise 10 minutes on the same days and your duet streak grows. You each get a freeze.</p>
          <div className="mt-4 rounded-[20px] bg-white p-3" style={{ border: '1px solid var(--clay-line)' }}>
            {code ? <QRCode value={inviteUrl(code)} size={164} /> : <div className="h-[164px] w-[164px]" />}
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-full px-4 py-2" style={{ background: 'var(--clay-bg)' }}>
            <span className="text-[12px] font-bold uppercase tracking-widest" style={{ color: dim }}>Code</span>
            <span className="text-[17px] font-extrabold tracking-[.18em]" style={{ color: ink }}>{code ? prettyCode(code) : '······'}</span>
          </div>
          <div className="mt-4 flex w-full gap-2.5">
            <BigButton onClick={share} disabled={!code}><Share size={19} />Share invite</BigButton>
            <button
              type="button"
              aria-label="Copy invite link"
              disabled={!code}
              onClick={() => code && navigator.clipboard?.writeText(inviteUrl(code)).then(() => setSaid('Link copied.'), () => {})}
              className="flex min-h-[54px] w-[64px] shrink-0 items-center justify-center rounded-[var(--clay-r-md)]"
              style={{ background: 'var(--clay-bg)', color: ink }}
            ><Copy size={20} /></button>
          </div>

          <div className="mt-5 w-full border-t pt-4 text-left" style={{ borderColor: 'var(--clay-line)' }}>
            <p className="text-[13px] font-bold" style={{ color: ink }}>Got a friend’s code?</p>
            <div className="mt-2 flex gap-2">
              <input
                value={theirs}
                onChange={(e) => setTheirs(e.target.value.toUpperCase())}
                onKeyDown={(e) => { if (e.key === 'Enter') void add(theirs) }}
                placeholder="e.g. 7K2Q FM"
                maxLength={9}
                autoCapitalize="characters"
                className="h-11 min-w-0 flex-1 rounded-full px-4 text-[15px] font-bold tracking-widest"
                style={{ background: 'var(--clay-bg)', color: ink }}
              />
              <button type="button" onClick={() => add(theirs)} disabled={busy || !theirs} className="h-11 rounded-full px-4 text-[14px] font-bold disabled:opacity-50" style={{ background: 'var(--clay-accent)', color: 'var(--clay-on-accent)' }}>Add</button>
              <button type="button" onClick={() => setScanning(true)} aria-label="Scan a friend’s code" className="flex h-11 w-11 items-center justify-center rounded-full" style={{ background: 'var(--clay-bg)', color: ink }}><QrCode size={19} /></button>
            </div>
          </div>
          {said && <p className="mt-3 text-[13.5px] font-semibold" style={{ color: 'var(--clay-success-fg)' }}>{said}</p>}
          {error && <p className="mt-3 text-[13px]" style={{ color: 'var(--clay-danger-fg, #c0392b)' }}>{error}</p>}
          <p className="mt-4 flex items-center gap-1.5 text-[12px]" style={{ color: dim }}><Lock size={12} />Nobody can find you by searching.</p>
        </div>
      )}
    </Modal>
  )
}
