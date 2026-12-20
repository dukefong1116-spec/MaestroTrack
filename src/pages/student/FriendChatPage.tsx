import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Send, Smile } from 'lucide-react'
import Femata, { type FemataMood } from '@/components/femata/Femata'
import StreakFlame from '@/components/icons/StreakFlame'
import TakePlayer from '@/components/recordings/TakePlayer'
import { Face, accent, accentInk, dim, duetView, firstOf, ink } from '@/components/friends/bits'
import { useAuthStore } from '@/stores/authStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { useStreak } from '@/hooks/useStreak'
import { deleteFriendMessage, getFriendTake, sendFriendMessage, subscribeChat } from '@/lib/firebase/friends'
import { recordingAudio } from '@/lib/firebase/recordings'
import { updateUserProfile } from '@/lib/firebase/teacher'
import { FRIEND_STICKERS, QUICK_REPLIES } from '@/lib/friends/flag'
import { pairOf } from '@/lib/friends/duet'
import type { FriendMessage } from '@/types'

/**
 * A chat with one friend, full-screen like the studio's. Quick replies and
 * Femata stickers are always there; typed messages only when both of you
 * are 13 or over (the rules hold the same line).
 */
export default function FriendChatPage() {
  const { friend = '' } = useParams()
  const navigate = useNavigate()
  const uid = useAuthStore((s) => s.profile?.uid) ?? ''
  const { friendships, loaded } = useFriendsStore()
  const streak = useStreak()
  const [messages, setMessages] = useState<FriendMessage[]>([])
  const [text, setText] = useState('')
  const [stickers, setStickers] = useState(false)
  const [error, setError] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const pair = uid && friend ? pairOf(uid, friend) : ''
  const f = friendships.find((x) => x.id === pair)

  useEffect(() => (pair && f ? subscribeChat(pair, setMessages) : undefined), [pair, f])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [messages.length])
  // Seen: the bell stops showing this chat until a newer message arrives.
  const newest = messages[messages.length - 1]?.createdAt
  useEffect(() => {
    if (!uid || !pair || !newest) return
    const at = new Date().toISOString()
    const profile = useAuthStore.getState().profile
    if (profile) useAuthStore.getState().setProfile({ ...profile, friendChatsReadAt: { ...profile.friendChatsReadAt, [pair]: at } })
    void updateUserProfile(uid, { friendChatsReadAt: { [pair]: at } }).catch(() => {})
  }, [uid, pair, newest])

  const v = useMemo(() => (f ? duetView(f, uid, streak.todayMinutes, streak.today) : null), [f, uid, streak.todayMinutes, streak.today])
  if (!f || !v) return loaded ? <Navigate to="/student/friends" replace /> : null
  const name = firstOf(v.person)

  async function send(m: Omit<FriendMessage, 'id' | 'createdAt' | 'from'>) {
    setError('')
    try { await sendFriendMessage(pair, { from: uid, ...m }) } catch { setError('That didn’t send. Try again.') }
  }

  return (
    <div className="fixed inset-0 z-40 flex flex-col" style={{ background: 'var(--clay-page)', paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="flex items-center gap-3 px-4 py-3" style={{ borderBottom: '1px solid var(--clay-line)' }}>
        <button type="button" onClick={() => navigate(`/student/friends/${friend}`)} aria-label="Back" style={{ color: accentInk }}><ChevronLeft size={26} /></button>
        <Face p={v.person} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold" style={{ color: ink }}>{name}</p>
          {v.on && <p className="flex items-center gap-1 truncate text-[12.5px] font-semibold" style={{ color: '#B5650C' }}><StreakFlame streak={v.count} size={13} still />{v.count}-day duet · {v.them ? 'played today' : 'not played yet'}</p>}
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {!messages.length && <p className="pt-10 text-center text-[14px]" style={{ color: dim }}>Say hi to {name} 👋</p>}
        {messages.map((m) => <Bubble key={m.id} m={m} mine={m.from === uid} name={name} onDelete={() => deleteFriendMessage(pair, m.id)} />)}
        <div ref={end} />
      </div>

      {error && <p className="px-4 pb-1 text-[12.5px]" style={{ color: 'var(--clay-danger-fg)' }}>{error}</p>}
      {stickers && (
        <div className="grid grid-cols-4 gap-2 px-4 pb-2">
          {FRIEND_STICKERS.map((s) => (
            <button key={s} type="button" onClick={() => { setStickers(false); void send({ kind: 'sticker', sticker: s }) }} className="flex justify-center rounded-xl py-1" style={{ background: 'var(--clay-bg)' }} aria-label={s}>
              <Femata mood={s as FemataMood} size={52} />
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-1.5 overflow-x-auto px-4 pb-2">
        {QUICK_REPLIES.map((q) => (
          <button key={q} type="button" onClick={() => send({ kind: 'quick', text: q })} className="shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold" style={{ background: 'var(--clay-bg)', color: ink }}>{q}</button>
        ))}
      </div>
      <div className="flex items-center gap-2 px-4 pb-3">
        <button type="button" onClick={() => setStickers((s) => !s)} aria-label="Stickers" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--clay-bg)', color: ink }}><Smile size={20} /></button>
        {f.kid ? (
          <p className="flex-1 text-[12.5px]" style={{ color: dim }}>Stickers and quick replies keep chats friendly for everyone.</p>
        ) : (
          <>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { void send({ kind: 'text', text: text.trim().slice(0, 500) }); setText('') } }}
              placeholder={`Message ${name}…`}
              maxLength={500}
              className="h-10 min-w-0 flex-1 px-4 text-[14px]"
              style={{ background: 'var(--clay-bg)', color: ink, borderRadius: 20 }}
            />
            <button type="button" aria-label="Send" disabled={!text.trim()} onClick={() => { void send({ kind: 'text', text: text.trim().slice(0, 500) }); setText('') }} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:opacity-50" style={{ background: accent, color: '#fff' }}><Send size={18} /></button>
          </>
        )}
      </div>
    </div>
  )
}

function Bubble({ m, mine, name, onDelete }: { m: FriendMessage; mine: boolean; name: string; onDelete: () => void }) {
  const time = new Date(m.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (m.kind === 'sticker') {
    return (
      <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
        <Femata mood={FRIEND_STICKERS.find((s) => s === m.sticker) ?? 'happy'} size={84} />
      </div>
    )
  }
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`flex max-w-[85%] flex-col ${mine ? 'items-end' : 'items-start'}`}>
        <div
          onContextMenu={mine ? (e) => { e.preventDefault(); if (confirm('Delete this message?')) onDelete() } : undefined}
          className="max-w-full space-y-2 px-3.5 py-2.5"
          style={{ background: mine ? 'var(--clay-accent-soft)' : 'var(--clay-bg-deep)', color: ink, borderRadius: 16, borderBottomRightRadius: mine ? 4 : 16, borderBottomLeftRadius: mine ? 16 : 4 }}
        >
          {m.kind === 'take' && m.takeId ? (
            <div className="w-[250px] max-w-full">
              <TakePlayer label={mine ? 'A take you sent' : `A take from ${name}`} wave load={async () => {
                const t = await getFriendTake(m.takeId!)
                if (!t) throw new Error('Unsent')
                return recordingAudio(t)
              }} />
            </div>
          ) : m.kind === 'card' ? (
            <p className="text-[14px] font-semibold">Shared a practice session 🎵</p>
          ) : (
            <p className="whitespace-pre-wrap break-words text-[14px] leading-snug">{m.text}</p>
          )}
        </div>
        <p className="mt-1 px-1 text-[10.5px]" style={{ color: 'var(--clay-faint)' }}>{mine ? 'You' : name} · {time}</p>
      </div>
    </div>
  )
}
