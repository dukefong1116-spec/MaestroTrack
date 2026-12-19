import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { Inbox, Plus, ScanLine, Share2, UserPlus } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import QRScanner from '@/components/ui/QRScanner'
import Femata from '@/components/femata/Femata'
import { useAuthStore } from '@/stores/authStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { acceptRequest, cancelRequest, ignoreRequest, redeemCode, sendRequest } from '@/lib/firebase/friends'
import { prettyCode } from '@/lib/friends/flag'
import type { FriendPerson, FriendRequest } from '@/types'
import { BigButton, Chip, Face, dim, firstOf, ink } from './bits'
import BirthYear from './BirthYear'

export type AddWhat = 'invite' | 'scan' | 'id' | 'requests'

/** The + in the Friends header: a small menu, like a messaging app's. */
export function AddMenu({ onPick }: { onPick: (what: AddWhat) => void }) {
  const [open, setOpen] = useState(false)
  const waiting = useFriendsStore((s) => s.incoming.length)
  const items: { id: AddWhat; label: string; icon: ReactNode }[] = [
    { id: 'invite', label: 'Share invite link', icon: <Share2 size={19} /> },
    { id: 'scan', label: 'Scan', icon: <ScanLine size={19} /> },
    { id: 'id', label: 'Add by ID', icon: <UserPlus size={19} /> },
    { id: 'requests', label: 'My requests', icon: <Inbox size={19} /> },
  ]
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-label="Add friends" aria-expanded={open}
        className="glass relative flex h-11 w-11 items-center justify-center rounded-full" style={{ color: ink }}>
        <Plus size={22} />
        {waiting > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold text-white" style={{ background: '#FA5151' }}>{waiting}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-[56]" onClick={() => setOpen(false)} aria-hidden />
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.92, y: -4 }}
              transition={{ duration: 0.14 }} style={{ transformOrigin: 'top right', background: 'var(--clay-surface)', border: '1px solid var(--clay-line)' }}
              className="absolute right-0 top-[54px] z-[57] w-[214px] rounded-[14px] py-1.5"
            >
              <span aria-hidden className="absolute -top-[7px] right-[15px] h-3 w-3 rotate-45" style={{ background: 'var(--clay-surface)', borderLeft: '1px solid var(--clay-line)', borderTop: '1px solid var(--clay-line)' }} />
              {items.map((it, i) => (
                <button key={it.id} type="button" onClick={() => { setOpen(false); onPick(it.id) }}
                  className="relative flex h-[50px] w-full items-center gap-3.5 px-4 text-left text-[15.5px] active:opacity-60" style={{ color: ink }}>
                  {it.icon}
                  <span className="flex-1">{it.label}</span>
                  {it.id === 'requests' && waiting > 0 && <span className="rounded-full px-1.5 text-[12px] font-semibold text-white" style={{ background: '#FA5151' }}>{waiting}</span>}
                  {i < items.length - 1 && <span aria-hidden className="absolute bottom-0 left-[52px] right-0 h-px" style={{ background: 'var(--clay-line)' }} />}
                </button>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}

const errText = (e: unknown) => (e as Error)?.message || 'Something went wrong. Try again.'

/** Asks to be friends with whoever owns a Femata ID. They accept or ignore it. */
export function AddByIdSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useAuthStore((s) => s.profile)
  const [id, setId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [said, setSaid] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { if (!open) { setId(''); setError(''); setSaid('') } }, [open])

  async function send() {
    const clean = id.replace(/[^0-9A-Za-z]/g, '').toUpperCase()
    if (clean.length !== 6) { setError('A Femata ID is 6 letters and numbers.'); return }
    setBusy(true); setError(''); setSaid('')
    try {
      const r = await sendRequest(clean)
      const name = firstOf(r.friend)
      if (r.friends) useFriendsStore.getState().setJustAdded(r.friend.name)
      setSaid(r.already ? `You and ${name} are already friends.` : r.friends ? `You and ${name} are friends now 🎉` : `Request sent to ${name}. They’ll see it in their requests.`)
      setId('')
    } catch (e) { setError(errText(e)) }
    setBusy(false)
  }

  return (
    <Modal open={open} onClose={onClose} title="Add by ID" size="sm">
      {!Number.isInteger(profile?.birthYear) ? <BirthYear /> : (
        <div>
          <p className="text-[14px]" style={{ color: dim }}>Ask a friend for their Femata ID. It’s in their Friends tab, under Share invite link.</p>
          <input
            ref={input}
            autoFocus
            value={id}
            onChange={(e) => { setId(e.target.value.toUpperCase()); setError('') }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); input.current?.blur(); void send() } }}
            placeholder="e.g. 7K2QFM"
            maxLength={9}
            autoCapitalize="characters"
            autoComplete="off"
            enterKeyHint="send"
            aria-label="Friend’s Femata ID"
            className="mt-4 h-12 w-full rounded-[var(--clay-r-md)] px-4 text-center text-[19px] font-extrabold tracking-[.2em] outline-none"
            style={{ background: 'var(--clay-bg)', color: ink }}
          />
          <div className="mt-3"><BigButton onClick={send} disabled={busy || !id.trim()}><UserPlus size={19} />Send request</BigButton></div>
          {said && <p className="mt-3 text-center text-[13.5px] font-semibold" style={{ color: 'var(--clay-success-fg)' }}>{said}</p>}
          {error && <p className="mt-3 text-center text-[13px]" style={{ color: 'var(--clay-danger-fg, #c0392b)' }}>{error}</p>}
        </div>
      )}
    </Modal>
  )
}

/** Scans a friend's invite QR: their link, so you're friends straight away. */
export function ScanSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useAuthStore((s) => s.profile)
  const [said, setSaid] = useState('')
  const [error, setError] = useState('')
  useEffect(() => { if (!open) { setSaid(''); setError('') } }, [open])

  async function found(text: string) {
    const m = /\/f\/([0-9A-Za-z]{6})/.exec(text)
    const code = (m ? m[1] : text).replace(/[^0-9A-Za-z]/g, '').toUpperCase()
    if (code.length !== 6) { setError('That isn’t a Femata invite code.'); return }
    try {
      const r = await redeemCode(code)
      useFriendsStore.getState().setJustAdded(r.friend.name)
      setSaid(r.already ? `You and ${firstOf(r.friend)} are already friends.` : `You and ${firstOf(r.friend)} are friends now 🎉`)
    } catch (e) { setError(errText(e)) }
  }

  return (
    <Modal open={open} onClose={onClose} title="Scan a friend’s code" size="sm">
      {!Number.isInteger(profile?.birthYear) ? <BirthYear /> : said || error ? (
        <div className="flex flex-col items-center text-center">
          <Femata mood={said ? 'excited' : 'thinking'} size={72} />
          <p className="mt-2 text-[15px] font-bold" style={{ color: said ? 'var(--clay-success-fg)' : 'var(--clay-danger-fg, #c0392b)' }}>{said || error}</p>
          <div className="mt-4 w-full">{said ? <BigButton onClick={onClose}>Done</BigButton> : <BigButton kind="grey" onClick={() => setError('')}>Scan again</BigButton>}</div>
        </div>
      ) : (
        <QRScanner onFound={(t) => void found(t)} onCancel={onClose} />
      )}
    </Modal>
  )
}

/** Someone's profile: who they are, and what you can do from here. */
export function PersonSheet({ person, onClose, children }: { person: FriendPerson | null; onClose: () => void; children?: ReactNode }) {
  return (
    <Modal open={!!person} onClose={onClose} title="Profile" size="sm">
      {person && (
        <div className="flex flex-col items-center text-center">
          <Face p={person} size={96} />
          <p className="mt-3 text-[20px] font-bold" style={{ color: ink }}>{person.name}</p>
          {person.instrument && <p className="mt-0.5 text-[14px] capitalize" style={{ color: dim }}>{person.instrument}</p>}
          {children && <div className="mt-5 flex w-full gap-2.5">{children}</div>}
        </div>
      )}
    </Modal>
  )
}

/** Requests sent to you (accept or ignore) and the ones you've sent (take back). */
export function RequestsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const uid = useAuthStore((s) => s.profile?.uid) ?? ''
  const hasYear = useAuthStore((s) => Number.isInteger(s.profile?.birthYear))
  const { incoming, outgoing } = useFriendsStore()
  const navigate = useNavigate()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [viewing, setViewing] = useState<FriendRequest | null>(null)

  async function act(r: FriendRequest, what: 'accept' | 'ignore' | 'cancel') {
    setBusy(r.id); setError('')
    try {
      if (what === 'accept') {
        const out = await acceptRequest(r.from)
        useFriendsStore.getState().setJustAdded(out.friend.name)
      } else if (what === 'ignore') await ignoreRequest(r.from)
      else await cancelRequest(r.to)
      setViewing(null)
    } catch (e) { setError(errText(e)) }
    setBusy('')
  }

  const other = (r: FriendRequest) => r.people?.[r.from === uid ? r.to : r.from]
  const row = (r: FriendRequest, mine: boolean) => (
    <div key={r.id} className="flex items-center gap-3 py-2.5">
      <button type="button" onClick={() => setViewing(r)} aria-label={`${other(r)?.name ?? 'Their'} profile`} className="rounded-full"><Face p={other(r)} size={46} /></button>
      <button type="button" onClick={() => setViewing(r)} className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[15px] font-bold" style={{ color: ink }}>{other(r)?.name ?? 'Someone'}</span>
        <span className="block truncate text-[12.5px]" style={{ color: dim }}>{mine ? 'Waiting for them' : 'Wants to be friends'}</span>
      </button>
      {mine ? <Chip kind="grey" disabled={busy === r.id} onClick={() => act(r, 'cancel')}>Cancel</Chip> : (
        <>
          <Chip kind="grey" disabled={busy === r.id} onClick={() => act(r, 'ignore')}>Ignore</Chip>
          <Chip kind="solid" disabled={busy === r.id || !hasYear} onClick={() => act(r, 'accept')}>Accept</Chip>
        </>
      )}
    </div>
  )

  return (
    <>
      <Modal open={open && !viewing} onClose={onClose} title="My requests" size="sm">
        {!hasYear && incoming.length > 0 && <div className="mb-4"><BirthYear compact /></div>}
        <p className="text-xs font-bold uppercase tracking-widest" style={{ color: dim }}>Received</p>
        {incoming.length ? incoming.map((r) => row(r, false)) : <p className="py-3 text-[13.5px]" style={{ color: dim }}>No requests right now.</p>}
        <p className="mt-4 text-xs font-bold uppercase tracking-widest" style={{ color: dim }}>Sent</p>
        {outgoing.length ? outgoing.map((r) => row(r, true)) : <p className="py-3 text-[13.5px]" style={{ color: dim }}>You haven’t sent any.</p>}
        {error && <p className="mt-2 text-[13px]" style={{ color: 'var(--clay-danger-fg, #c0392b)' }}>{error}</p>}
      </Modal>
      <PersonSheet person={viewing ? other(viewing) ?? { name: 'Someone' } : null} onClose={() => setViewing(null)}>
        {viewing && (viewing.from === uid
          ? <BigButton kind="grey" onClick={() => act(viewing, 'cancel')} disabled={busy === viewing.id}>Cancel request</BigButton>
          : <>
              <BigButton kind="grey" onClick={() => act(viewing, 'ignore')} disabled={busy === viewing.id}>Ignore</BigButton>
              <BigButton onClick={() => act(viewing, 'accept').then(() => { onClose(); navigate('/student/friends') })} disabled={busy === viewing.id || !hasYear}>Accept</BigButton>
            </>)}
      </PersonSheet>
    </>
  )
}

/** "Your ID" in big letters, for the invite sheet. */
export function MyId({ code }: { code: string | null }) {
  return (
    <div className="flex items-center gap-2 rounded-full px-4 py-2" style={{ background: 'var(--clay-bg)' }}>
      <span className="text-[12px] font-bold uppercase tracking-widest" style={{ color: dim }}>Femata ID</span>
      <span className="text-[17px] font-extrabold tracking-[.18em]" style={{ color: ink }}>{code ? prettyCode(code) : '······'}</span>
    </div>
  )
}
