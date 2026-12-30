import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Copy, MessageCircleWarning, Trash2, X } from 'lucide-react'
import Femata from '@/components/femata/Femata'
import StreakFlame from '@/components/icons/StreakFlame'
import TakePlayer from '@/components/recordings/TakePlayer'
import ChatBox from '@/components/friends/ChatBox'
import { Face, accentInk, dim, duetView, firstOf, ink } from '@/components/friends/bits'
import { useAuthStore } from '@/stores/authStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { useKeyboardFit } from '@/hooks/useKeyboardFit'
import { useStreak } from '@/hooks/useStreak'
import { getFriendTake, reactToMessage, reportFriend, subscribeChat } from '@/lib/firebase/friends'
import { recordingAudio } from '@/lib/firebase/recordings'
import { updateUserProfile } from '@/lib/firebase/teacher'
import { CHAT_REACTIONS, FRIEND_STICKERS } from '@/lib/friends/flag'
import { mediaUrl, unsend } from '@/lib/friends/media'
import { pairOf } from '@/lib/friends/duet'
import { mask } from '@/lib/friends/kind'
import { nativeKeyboardBar } from '@/lib/nativeGlass'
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
  const [viewing, setViewing] = useState<FriendMessage | null>(null)
  const fit = useKeyboardFit()
  const [held, setHeld] = useState<{ id: string; top: number; bottom: number; room: number } | null>(null)
  const [said, setSaid] = useState('')
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(''), 4000); return () => clearTimeout(t) }, [said])
  const page = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const atEnd = useRef(true)
  const size = useRef('')
  const pair = uid && friend ? pairOf(uid, friend) : ''
  const f = friendships.find((x) => x.id === pair)
  const ready = !!f

  useEffect(() => (pair && f ? subscribeChat(pair, setMessages) : undefined), [pair, f])
  const toEnd = () => { if (list.current) list.current.scrollTop = list.current.scrollHeight }
  useLayoutEffect(() => { atEnd.current = true; toEnd() }, [messages.length])
  // Only you scrolling counts, not the list changing size under you.
  const onScroll = () => {
    const l = list.current!
    const now = `${l.clientHeight} ${l.scrollHeight}`
    if (now === size.current) atEnd.current = l.scrollHeight - l.scrollTop - l.clientHeight < 60
    size.current = now
  }
  // Stays on the newest message as the keyboard opens or a player loads,
  // unless you've scrolled up to read.
  useEffect(() => {
    if (!list.current || !inner.current) return
    const seen = new ResizeObserver(() => { if (atEnd.current) toEnd() })
    seen.observe(list.current)
    seen.observe(inner.current)
    return () => seen.disconnect()
  }, [ready])
  // As in any chat: no bar of arrows and a tick over the keyboard, and on
  // a phone holding a message selects no text, here or behind.
  useEffect(() => {
    nativeKeyboardBar(false)
    document.documentElement.classList.add('chat-hold')
    return () => { nativeKeyboardBar(true); document.documentElement.classList.remove('chat-hold') }
  }, [])
  // Seen: the bell stops showing this chat until something newer arrives.
  const reactedAt = f?.reacted?.[friend]?.at ?? ''
  const newest = `${messages[messages.length - 1]?.createdAt ?? ''}${reactedAt}`
  useEffect(() => {
    if (!uid || !pair || !newest) return
    // Never before the reaction itself, if this clock runs behind the server's.
    const now = new Date().toISOString()
    const at = now > reactedAt ? now : reactedAt
    const profile = useAuthStore.getState().profile
    if (profile) useAuthStore.getState().setProfile({ ...profile, friendChatsReadAt: { ...profile.friendChatsReadAt, [pair]: at } })
    void updateUserProfile(uid, { friendChatsReadAt: { [pair]: at } }).catch(() => {})
  }, [uid, pair, newest, reactedAt])

  const v = useMemo(() => (f ? duetView(f, uid, streak.todayMinutes, streak.today) : null), [f, uid, streak.todayMinutes, streak.today])
  if (!f || !v) return loaded ? <Navigate to="/student/friends" replace /> : null
  const name = firstOf(v.person)
  const holding = held && messages.find((m) => m.id === held.id)
  const hold = (id: string, el: HTMLElement) => {
    const at = page.current!.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    setHeld({ id, top: r.top - at.top, bottom: r.bottom - at.top, room: at.height })
  }

  return (
    <div ref={page} className="fixed inset-0 z-40 flex flex-col" style={{ background: 'var(--clay-page)', paddingTop: 'env(safe-area-inset-top)', ...(fit ? { top: fit.top, height: fit.height, bottom: 'auto' } : { paddingBottom: 'env(safe-area-inset-bottom)' }) }}>
      <div className="flex items-center gap-3 px-4 py-3" style={{ borderBottom: '1px solid var(--clay-line)' }}>
        <button type="button" onClick={() => navigate(`/student/friends/${friend}`)} aria-label="Back" style={{ color: accentInk }}><ChevronLeft size={26} /></button>
        <Face p={v.person} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold" style={{ color: ink }}>{name}</p>
          {v.on && <p className="flex items-center gap-1 truncate text-[12.5px] font-semibold" style={{ color: '#B5650C' }}><StreakFlame streak={v.count} size={13} still />{v.count}-day duet · {v.them ? 'played today' : 'not played yet'}</p>}
        </div>
      </div>

      <div ref={list} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div ref={inner} className="space-y-3 px-4 py-4">
        {/* Guideline 1.2: how to report and block, where it is needed. */}
        <p className="text-center text-[12px]" style={{ color: dim }}>Be kind 💛 Hold a message to report it. You can block {name} from their page.</p>
        {!messages.length && <p className="pt-10 text-center text-[14px]" style={{ color: dim }}>Say hi to {name} 👋</p>}
        {messages.map((m) => <Bubble key={m.id} pair={pair} m={m} mine={m.from === uid} name={name} onView={() => setViewing(m)} onHold={(el) => hold(m.id, el)} />)}
        </div>
      </div>

      {said && <p role="status" className="px-4 pb-2 text-center text-[12.5px] font-semibold" style={{ color: ink }}>{said}</p>}
      <ChatBox key={pair} pair={pair} uid={uid} friend={friend} name={name} kid={!!f.kid} />
      {held && holding && <MessageMenu held={{ ...held, m: holding }} uid={uid} pair={pair} name={name} onClose={() => setHeld(null)} onDelete={() => void unsend(pair, holding, messages)} onReport={() => {
        if (!confirm(`Report this message from ${name}? We’ll look at it. You can also block ${name} from their page.`)) return
        void reportFriend(friend, `Reported a message: ${holding.text ?? holding.kind}`.slice(0, 480)).then(() => setSaid('Thanks. We’ll look into it.'), (e) => setSaid(e instanceof Error && e.message ? e.message : 'That didn’t send. Try again.'))
      }} />}
      {viewing && <PhotoView pair={pair} m={viewing} onClose={() => setViewing(null)} onDelete={viewing.from === uid ? () => { setViewing(null); void unsend(pair, viewing, messages) } : undefined} />}
    </div>
  )
}

/**
 * One message. Hold it, or tap a written one or its time, for reactions
 * and the rest; a tap on a photo opens it.
 */
function Bubble({ pair, m, mine, name, onView, onHold }: { pair: string; m: FriendMessage; mine: boolean; name: string; onView: () => void; onHold: (el: HTMLElement) => void }) {
  const body = useRef<HTMLDivElement>(null)
  const hold = useRef<{ t?: ReturnType<typeof setTimeout>; x: number; y: number; held: boolean }>({ x: 0, y: 0, held: false })
  const open = () => { if (body.current) onHold(body.current) }
  const stop = () => clearTimeout(hold.current.t)
  useEffect(() => () => clearTimeout(hold.current.t), [])
  const time = new Date(m.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const written = m.kind === 'text' || m.kind === 'quick' || m.kind === 'card'
  const reactions = Object.values(m.reactions ?? {}).map((r) => CHAT_REACTIONS[r]).filter(Boolean)
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`flex max-w-[85%] flex-col ${mine ? 'items-end' : 'items-start'}`}>
        <div
          ref={body}
          className="max-w-full"
          onPointerDown={(e) => { stop(); hold.current = { x: e.clientX, y: e.clientY, held: false, t: setTimeout(() => { hold.current.held = true; open() }, 420) } }}
          onPointerMove={(e) => { if (Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 8) stop() }}
          onPointerUp={stop}
          onPointerCancel={stop}
          onContextMenu={(e) => { e.preventDefault(); stop(); hold.current.held = true; open() }}
          onClickCapture={(e) => { if (hold.current.held) { hold.current.held = false; e.preventDefault(); e.stopPropagation() } }}
          onClick={() => { if (m.kind === 'photo') onView(); else if (written && !getSelection()?.toString()) open() }}
        >
          <BubbleBody pair={pair} m={m} mine={mine} name={name} />
        </div>
        {reactions.length > 0 && (
          <button type="button" onClick={open} aria-label={`Reactions: ${reactions.join(' ')}`} className={`relative z-[1] -mt-2.5 flex h-[26px] items-center gap-0.5 rounded-full px-2 text-[14px] leading-none ${mine ? 'mr-2' : 'ml-2'}`} style={{ background: 'var(--clay-bg)', border: '2px solid var(--clay-page)' }}>
            {reactions.map((r, i) => <span key={i}>{r}</span>)}
          </button>
        )}
        {m.kind !== 'sticker' && <button type="button" onClick={open} className="mt-1 px-1 text-[10.5px]" style={{ color: 'var(--clay-faint)' }}>{mine ? 'You' : name} · {time}</button>}
      </div>
    </div>
  )
}

/** What a message shows: a sticker, a photo or video, or a bubble of words, a take or a card. */
function BubbleBody({ pair, m, mine, name }: { pair: string; m: FriendMessage; mine: boolean; name: string }) {
  return m.kind === 'sticker' ? <Femata mood={FRIEND_STICKERS.find((s) => s === m.sticker) ?? 'happy'} size={84} />
    : m.media ? <MediaView pair={pair} m={m} />
      : (
        <div className="max-w-full space-y-2 px-3.5 py-2.5" style={{ background: mine ? 'var(--clay-accent-soft)' : 'var(--clay-bg-deep)', color: ink, borderRadius: 16, borderBottomRightRadius: mine ? 4 : 16, borderBottomLeftRadius: mine ? 16 : 4 }}>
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
            <p className="whitespace-pre-wrap break-words text-[14px] leading-snug">{mask(m.text)}</p>
          )}
        </div>
      )
}

const BAR_H = 56
const ROW_H = 50
const GAP = 10

/**
 * Holding a message: it stays sharp over the blurred chat, its reactions
 * in a pill above it and what you can do in a card below (as in iMessage
 * or Instagram). Near the top or bottom, the message moves to make room.
 */
function MessageMenu({ held, uid, pair, name, onClose, onDelete, onReport }: { held: { m: FriendMessage; top: number; bottom: number; room: number }; uid: string; pair: string; name: string; onClose: () => void; onDelete: () => void; onReport: () => void }) {
  const { m, top, bottom, room } = held
  const mine = m.from === uid
  const words = m.kind === 'text' || m.kind === 'quick'
  const chosen = m.reactions?.[uid]
  const actions: { label: string; icon: ReactNode; danger?: boolean; run: () => void }[] = [
    ...(words ? [{ label: 'Copy', icon: <Copy size={20} />, run: () => void navigator.clipboard?.writeText(mask(m.text) ?? '').catch(() => {}) }] : []),
    ...(mine ? [{ label: 'Delete', icon: <Trash2 size={20} />, danger: true, run: onDelete }] : [{ label: 'Report', icon: <MessageCircleWarning size={20} />, danger: true, run: onReport }]),
  ]
  const cardH = 38 + actions.length * ROW_H
  const edge = 16
  // The message, no taller than what is left once the pill and card fit.
  const msgH = Math.min(bottom - top, room - BAR_H - cardH - GAP * 2 - edge * 2)
  let y = top
  if (y + msgH + GAP + cardH > room - edge) y = room - edge - cardH - GAP - msgH
  if (y - GAP - BAR_H < edge) y = edge + BAR_H + GAP
  const d = new Date(m.createdAt)
  const when = `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
  const side = mine ? 'right-4' : 'left-4'
  return (
    <div className="absolute inset-0 z-50" style={{ background: 'rgba(14,22,38,.28)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' }} onMouseDown={(e) => e.preventDefault()} onClick={onClose}>
      <div role="group" aria-label="React" onClick={(e) => e.stopPropagation()} className={`absolute flex items-center gap-1 rounded-full px-2 ${side}`} style={{ top: y - GAP - BAR_H, height: BAR_H, maxWidth: 'calc(100% - 32px)', background: 'var(--clay-surface)', boxShadow: '0 8px 28px rgba(14,22,38,.18)' }}>
        {Object.entries(CHAT_REACTIONS).map(([k, e]) => (
          <button key={k} type="button" aria-label={k} aria-pressed={chosen === k} onClick={() => { onClose(); void reactToMessage(pair, m.id, uid, chosen === k ? null : k).catch(() => {}) }} className="flex h-11 w-11 items-center justify-center rounded-full text-[26px] leading-none transition-transform active:scale-90" style={{ background: chosen === k ? 'var(--clay-accent-soft)' : undefined }}>{e}</button>
        ))}
      </div>
      <div className={`pointer-events-none absolute inset-x-4 flex ${mine ? 'justify-end' : 'justify-start'}`} style={{ top: y }}>
        <div className="max-w-[85%] overflow-hidden" style={{ maxHeight: msgH }}><BubbleBody pair={pair} m={m} mine={mine} name={name} /></div>
      </div>
      <div role="menu" aria-label="Message" onClick={(e) => e.stopPropagation()} className={`absolute overflow-hidden rounded-[18px] ${side}`} style={{ top: y + msgH + GAP, width: 230, background: 'var(--clay-surface)', boxShadow: '0 8px 28px rgba(14,22,38,.18)' }}>
        <p className="px-4 pb-1 pt-3 text-[11.5px] font-semibold uppercase tracking-wide" style={{ color: dim }}>{when}</p>
        {actions.map((a) => (
          <button key={a.label} type="button" role="menuitem" className="flex w-full items-center gap-3.5 px-4 text-left text-[16px] font-medium active:opacity-60" style={{ height: ROW_H, color: a.danger ? 'var(--clay-danger-fg)' : ink }} onClick={() => { onClose(); a.run() }}>
            {a.icon}{a.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** A photo, or a video behind its first frame, at its own shape from the start so nothing jumps. */
function MediaView({ pair, m }: { pair: string; m: FriendMessage }) {
  const { w, h } = m.media!
  const [src, setSrc] = useState('')
  const [still, setStill] = useState('')
  const [gone, setGone] = useState(false)
  useEffect(() => {
    let here = true
    mediaUrl(pair, m).then((u) => here && setSrc(u)).catch(() => here && setGone(true))
    if (m.kind === 'video') mediaUrl(pair, m, true).then((u) => here && setStill(u)).catch(() => {})
    return () => { here = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pair, m.id])
  // Within 240 × 300, never thinner than a finger.
  const width = Math.max(120, Math.round(Math.min(240, (300 * w) / h)))
  const frame = { width, maxWidth: '100%', aspectRatio: `${w} / ${h}`, maxHeight: 300, background: 'var(--clay-bg-deep)' }
  if (gone) return <p className="rounded-2xl px-3.5 py-2.5 text-[14px]" style={{ background: 'var(--clay-bg-deep)', color: dim }}>{m.kind === 'photo' ? 'Photo' : 'Video'} not available</p>
  if (m.kind === 'video') return <video key={src} src={src || undefined} poster={still || undefined} controls playsInline preload="none" className="block rounded-2xl object-cover" style={frame} aria-label="Video" />
  return <button type="button" aria-label="Open photo" className="block overflow-hidden rounded-2xl" style={frame}>{src && <img src={src} alt="" draggable={false} className="h-full w-full object-cover" />}</button>
}

/** One photo, filling the screen. */
function PhotoView({ pair, m, onClose, onDelete }: { pair: string; m: FriendMessage; onClose: () => void; onDelete?: () => void }) {
  const [src, setSrc] = useState('')
  useEffect(() => { void mediaUrl(pair, m).then(setSrc).catch(onClose) }, [pair, m, onClose])
  const round = 'absolute z-10 flex h-11 w-11 items-center justify-center rounded-full text-white'
  const at = { top: 'calc(8px + env(safe-area-inset-top))', background: 'rgba(255,255,255,.18)' }
  return (
    <div role="dialog" aria-label="Photo" className="fixed inset-0 z-[60] flex items-center justify-center bg-black" onClick={onClose}>
      {src && <img src={src} alt="" className="max-h-full max-w-full object-contain" />}
      <button type="button" aria-label="Close" className={`${round} left-4`} style={at} onClick={onClose}><X size={22} /></button>
      {onDelete && <button type="button" aria-label="Delete photo" className={`${round} right-4`} style={at} onClick={(e) => { e.stopPropagation(); if (confirm('Delete this photo for both of you?')) onDelete() }}><Trash2 size={19} /></button>}
    </div>
  )
}
