import { useEffect, useState } from 'react'
import { Copy, Lock, Share } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import QRCode from '@/components/ui/QRCode'
import Femata from '@/components/femata/Femata'
import { useAuthStore } from '@/stores/authStore'
import { getMyCode } from '@/lib/firebase/friends'
import { inviteUrl } from '@/lib/friends/flag'
import { shareLink } from '@/lib/share/destinations'
import { BigButton, dim, ink } from './bits'
import { MyId } from './AddFriends'
import BirthYear from './BirthYear'

/**
 * Your invite: a QR code, a link and your Femata ID. Opening the link or
 * scanning the code makes you friends straight away; someone who types
 * your ID sends a request you accept or ignore (AddFriends).
 */
export default function InviteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useAuthStore((s) => s.profile)
  const [code, setCode] = useState<string | null>(profile?.friendCode ?? null)
  const [error, setError] = useState('')
  const [said, setSaid] = useState('')
  const hasYear = Number.isInteger(profile?.birthYear)

  useEffect(() => {
    if (!open || code) return
    getMyCode().then(setCode).catch((e) => setError(e.message))
  }, [open, code])

  useEffect(() => { if (!open) { setSaid(''); setError('') } }, [open])

  async function share() {
    if (!code) return
    const out = await shareLink(inviteUrl(code), `Practise with me on Femata! We can keep a duet streak going. My Femata ID is ${code}.`)
    if (out === 'copied') setSaid('Invite copied.')
  }

  return (
    <Modal open={open} onClose={onClose} title="Invite a friend" size="sm">
      {!hasYear ? <BirthYear /> : (
        <div className="flex flex-col items-center text-center">
          <Femata mood="wink" size={64} />
          <p className="mt-1 text-[14px]" style={{ color: dim }}>They scan this or open your link. Practise 10 minutes on the same days and your duet streak grows. You each get a freeze.</p>
          <div className="mt-4 rounded-[20px] bg-white p-3" style={{ border: '1px solid var(--clay-line)' }}>
            {code ? <QRCode value={inviteUrl(code)} size={164} /> : <div className="h-[164px] w-[164px]" />}
          </div>
          <div className="mt-3"><MyId code={code} /></div>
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
          {said && <p className="mt-3 text-[13.5px] font-semibold" style={{ color: 'var(--clay-success-fg)' }}>{said}</p>}
          {error && <p className="mt-3 text-[13px]" style={{ color: 'var(--clay-danger-fg, #c0392b)' }}>{error}</p>}
          <p className="mt-4 flex items-center gap-1.5 text-[12px]" style={{ color: dim }}><Lock size={12} />Nobody can find you by searching. Only people you give your ID can ask.</p>
        </div>
      )}
    </Modal>
  )
}
