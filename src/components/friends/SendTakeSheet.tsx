import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import { useAuthStore } from '@/stores/authStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { getPrefs, sendFriendMessage, shareTake } from '@/lib/firebase/friends'
import { BigButton, Face, dim, firstOf, ink } from './bits'

/**
 * Send one take to friends who accept recordings. It goes into each chat,
 * and only those friends can play it — until it's unsent or the
 * friendship ends. Not for pairs with someone under 13.
 */
export default function SendTakeSheet({ takeId, onClose }: { takeId: string | null; onClose: () => void }) {
  const uid = useAuthStore((s) => s.profile?.uid) ?? ''
  const friendships = useFriendsStore((s) => s.friendships)
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const candidates = friendships.filter((f) => !f.kid).map((f) => ({ f, friend: f.members.find((m) => m !== uid) ?? '' }))

  useEffect(() => {
    if (!takeId) { setPicked([]); setDone(false); return }
    for (const { friend } of candidates) void getPrefs(friend).then((p) => setOpen((o) => ({ ...o, [friend]: p.takes }))).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [takeId])

  async function send() {
    if (!takeId) return
    setBusy(true)
    try {
      for (const friend of picked) {
        await shareTake(takeId, friend)
        await sendFriendMessage([uid, friend].sort().join('_'), { from: uid, kind: 'take', takeId })
      }
      setDone(true)
    } catch { /* shown by nothing changing */ }
    setBusy(false)
  }

  return (
    <Modal open={!!takeId} onClose={onClose} title="Send to a friend" size="sm">
      {done ? (
        <div className="text-center">
          <p className="text-[16px] font-bold" style={{ color: ink }}>Sent 🎧</p>
          <p className="mt-1 text-[13.5px]" style={{ color: dim }}>It’s in your chat. Only they can play it.</p>
          <div className="mt-4"><BigButton onClick={onClose}>Done</BigButton></div>
        </div>
      ) : (
        <>
          {!candidates.length && <p className="text-[14px]" style={{ color: dim }}>No friends to send to yet.</p>}
          <div className="space-y-1">
            {candidates.map(({ f, friend }) => {
              const ok = open[friend]
              const on = picked.includes(friend)
              return (
                <button
                  key={friend}
                  type="button"
                  disabled={!ok}
                  onClick={() => setPicked((p) => (on ? p.filter((x) => x !== friend) : [...p, friend]))}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left disabled:opacity-50"
                >
                  <Face p={f.people?.[friend]} size={38} />
                  <span className="flex-1">
                    <span className="block text-[15px] font-bold" style={{ color: ink }}>{firstOf(f.people?.[friend])}</span>
                    {!ok && <span className="block text-[12px]" style={{ color: dim }}>Doesn’t accept recordings</span>}
                  </span>
                  <span className="flex h-6 w-6 items-center justify-center rounded-full" style={on ? { background: 'var(--clay-accent)', color: '#fff' } : { boxShadow: 'inset 0 0 0 2px var(--clay-faint)' }}>{on && <Check size={14} strokeWidth={3} />}</span>
                </button>
              )
            })}
          </div>
          <div className="mt-4"><BigButton onClick={send} disabled={busy || !picked.length}>Send</BigButton></div>
        </>
      )}
    </Modal>
  )
}
