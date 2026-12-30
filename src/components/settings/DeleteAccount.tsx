import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import { family, FamilyError } from '@/lib/family/family'
import { logOut, revokeAppleSignIn } from '@/lib/firebase/auth'
import { forgetLogin } from '@/lib/lastLogin'

/**
 * Delete account, at the foot of Edit profile (App Store guideline
 * 5.1.1(v)). Two steps: what goes, then typing DELETE. The server does
 * the deleting (api/family deleteMe); an under-13 account is the
 * parent's to delete, so it only says so.
 */
export default function DeleteAccount({ teacher = false, child = false }: { teacher?: boolean; child?: boolean }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  if (child) {
    return (
      <p className="mt-8 text-center text-[13px]" style={{ color: 'var(--clay-dim)' }}>
        To delete this account, ask your parent. They can do it from their parent page.
      </p>
    )
  }

  const close = () => { if (!busy) { setOpen(false); setTyped(''); setErr('') } }

  async function onDelete() {
    setBusy(true)
    setErr('')
    try {
      // An account made with Apple: Apple confirms, and its sign-in is revoked first.
      try { await revokeAppleSignIn() } catch (e) {
        const m = e instanceof Error ? e.message : String(e)
        throw new FamilyError(/cancel/i.test(m) ? 'Confirm with Apple to delete your account.' : `Apple: ${m}`)
      }
      await family('deleteMe', {}, true)
      await logOut().catch(() => {})
      forgetLogin() // no "Is this you?" for an account that is gone
      navigate('/', { replace: true })
    } catch (e) {
      setErr(e instanceof FamilyError ? e.message : 'That didn’t work. Check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-[15px] font-semibold transition-transform active:scale-[0.98]"
        style={{ background: 'var(--clay-danger-bg)', color: 'var(--clay-danger-fg)' }}
      >
        <Trash2 size={17} /> Delete account
      </button>

      <Modal open={open} onClose={close} title="Delete your account?" size="sm">
        <p className="mb-3 text-sm" style={{ color: 'var(--clay-dim)' }}>This can’t be undone. We delete:</p>
        <ul className="mb-4 list-disc space-y-1 pl-5 text-sm" style={{ color: 'var(--clay-ink)' }}>
          <li>Your profile, photo and sign-in</li>
          <li>Your practice history, pieces and recordings</li>
          <li>Your friends and chats</li>
          {teacher
            ? <li>Your studio: students, lessons, invoices and notes. Your students keep their own accounts.</li>
            : <li>Your messages and assignments with your teacher</li>}
        </ul>
        <div className="space-y-4">
          <Input
            id="delete-confirm"
            label="Type DELETE to confirm"
            autoComplete="off"
            autoCapitalize="characters"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          {err && <p className="text-sm" style={{ color: 'var(--clay-danger-fg)' }}>{err}</p>}
          <Button
            className="w-full"
            disabled={typed.trim().toUpperCase() !== 'DELETE'}
            loading={busy}
            onClick={onDelete}
            style={{ background: 'var(--clay-danger-fg)', color: '#FFFFFF' }}
          >
            Delete my account
          </Button>
        </div>
      </Modal>
    </>
  )
}
