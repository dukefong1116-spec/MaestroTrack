import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Camera, Image as ImageIcon, Mic, Play, Plus, Send, Smile, X } from 'lucide-react'
import Femata, { type FemataMood } from '@/components/femata/Femata'
import TakePicker from '@/components/assignments/TakePicker'
import Modal from '@/components/ui/Modal'
import { useFriendsStore } from '@/stores/friendsStore'
import { usePracticeStore } from '@/stores/practiceStore'
import { getPrefs, savePrefs, sendFriendMessage, shareTake } from '@/lib/firebase/friends'
import { FRIEND_STICKERS, QUICK_REPLIES } from '@/lib/friends/flag'
import { readMedia, sendMedia, type Media } from '@/lib/friends/media'
import type { FriendMessage, Recording } from '@/types'
import { BigButton, Chip, accent, accentInk, dim, ink } from './bits'

/** Waiting above the text box, not sent yet. */
type Draft = { key: string; pct?: number } & ({ media: Media } | { take: Recording })

const MOST = 10

/**
 * What you write with in a friend chat: + for recordings, photos, videos
 * and the camera; stickers; and a text box that grows as you type. What
 * you pick waits above the box until you send it.
 */
export default function ChatBox({ pair, uid, friend, name, kid }: { pair: string; uid: string; friend: string; name: string; kid: boolean }) {
  const { prefs, setPrefs } = useFriendsStore()
  const recordings = usePracticeStore((s) => s.recordings)
  const [text, setText] = useState('')
  const [panel, setPanel] = useState<'plus' | 'stickers' | null>(null)
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  /** Whether they take recordings, photos and videos from friends. */
  const [accepts, setAccepts] = useState<boolean | null>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const library = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const touch = matchMedia('(pointer: coarse)').matches

  useEffect(() => {
    if (kid || (panel !== 'plus' && accepts !== null)) return
    void getPrefs(friend).then((p) => setAccepts(p.takes)).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [friend, kid, panel])

  // As tall as what's typed, up to five lines or so, then it scrolls.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 124)}px`
  }, [text])

  async function say(m: Pick<FriendMessage, 'kind' | 'text' | 'sticker'>) {
    setError('')
    try { await sendFriendMessage(pair, { from: uid, ...m }); return true } catch { setError('That didn’t send. Try again.'); return false }
  }

  async function add(files: FileList | null) {
    const list = [...(files ?? [])].slice(0, MOST - drafts.length)
    if (!list.length) return
    setPanel(null)
    setError('')
    setReading(true)
    for (const f of list) {
      try {
        const media = await readMedia(f)
        setDrafts((d) => [...d, { key: crypto.randomUUID(), media }])
      } catch (e) { setError((e as Error).message) }
    }
    setReading(false)
  }

  function addTakes() {
    const takes = recordings.filter((r) => picked.includes(r.id) && !drafts.some((d) => 'take' in d && d.take.id === r.id))
    setDrafts((d) => [...d, ...takes.map((take) => ({ key: take.id, take }))].slice(0, MOST))
    setPicking(false)
    setPicked([])
    setPanel(null)
  }

  const drop = (key: string) => setDrafts((d) => d.filter((x) => {
    if (x.key === key && 'media' in x && x.media.preview) URL.revokeObjectURL(x.media.preview)
    return x.key !== key
  }))

  async function send() {
    const words = text.trim()
    if (busy || reading || (!words && !drafts.length)) return
    setBusy(true)
    setError('')
    // One at a time, in order; the words come last. Whatever fails stays
    // where it was, to send again.
    let ok = true
    for (const d of drafts) {
      const pct = (n?: number) => setDrafts((l) => l.map((x) => (x.key === d.key ? { ...x, pct: n } : x)))
      try {
        pct(0)
        if ('media' in d) await sendMedia(pair, uid, d.media, pct)
        else {
          await shareTake(d.take.id, friend)
          await sendFriendMessage(pair, { from: uid, kind: 'take', takeId: d.take.id })
        }
        drop(d.key)
      } catch (e) {
        console.error('[chat] send', e)
        pct(undefined)
        ok = false
        setError('That didn’t send. Try again.')
        break
      }
    }
    if (ok && words) {
      setText('')
      if (!(await say({ kind: 'text', text: words.slice(0, 500) }))) setText(words)
    }
    setBusy(false)
  }

  function toggle(p: 'plus' | 'stickers') {
    box.current?.blur()
    setPanel((x) => (x === p ? null : p))
  }

  const canSend = !busy && !reading && (!!text.trim() || drafts.length > 0)
  const round = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90'
  const soft = { background: 'var(--clay-bg)', color: ink }

  return (
    <div className="shrink-0">
      {error && <p className="px-4 pb-2 text-[12.5px]" style={{ color: 'var(--clay-danger-fg)' }}>{error}</p>}

      {(drafts.length > 0 || reading) && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-2 pt-2">
          {drafts.map((d) => (
            <div key={d.key} className="relative shrink-0">
              {'media' in d ? (
                <span className="relative block h-[72px] w-[72px] overflow-hidden rounded-2xl" style={{ background: 'var(--clay-bg-deep)' }}>
                  {d.media.preview && <img src={d.media.preview} alt={d.media.kind === 'photo' ? 'Photo to send' : 'Video to send'} className="h-full w-full object-cover" />}
                  {d.media.kind === 'video' && <span className="absolute inset-0 flex items-center justify-center text-white"><Play size={22} fill="currentColor" /></span>}
                </span>
              ) : (
                <span className="flex h-[72px] w-[168px] items-center gap-2.5 rounded-2xl px-3" style={{ background: 'var(--clay-bg)' }}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--clay-accent-soft)', color: accentInk }}><Mic size={17} /></span>
                  <span className="min-w-0 text-[13px] font-semibold leading-tight" style={{ color: ink }}><span className="line-clamp-2">{d.take.title?.trim() || d.take.pieceName}</span></span>
                </span>
              )}
              {d.pct !== undefined && <span className="absolute inset-0 flex items-center justify-center rounded-2xl text-[13px] font-bold text-white" style={{ background: 'rgba(14,22,38,.5)' }}>{d.pct}%</span>}
              {!busy && <button type="button" onClick={() => drop(d.key)} aria-label="Remove" className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full" style={{ background: 'var(--clay-surface)', color: ink, border: '1px solid var(--clay-line)' }}><X size={13} /></button>}
            </div>
          ))}
          {reading && <span className="h-[72px] w-[72px] shrink-0 animate-pulse rounded-2xl" style={{ background: 'var(--clay-bg-deep)' }} aria-label="Getting it ready" />}
        </div>
      )}

      <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 pb-2">
        {QUICK_REPLIES.map((q) => (
          <button key={q} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => say({ kind: 'quick', text: q })} className="shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold" style={soft}>{q}</button>
        ))}
      </div>

      <div className="flex items-end gap-2 px-3 pb-2">
        {!kid && (
          <button type="button" onClick={() => toggle('plus')} aria-label="Add a recording, photo or video" aria-expanded={panel === 'plus'} className={round} style={soft}>
            <Plus size={22} className="transition-transform" style={{ transform: panel === 'plus' ? 'rotate(45deg)' : undefined }} />
          </button>
        )}
        <button type="button" onClick={() => toggle('stickers')} aria-label="Stickers" aria-expanded={panel === 'stickers'} className={round} style={soft}><Smile size={20} /></button>
        {kid ? (
          <p className="flex-1 self-center text-[12.5px]" style={{ color: dim }}>Stickers and quick replies keep chats friendly for everyone.</p>
        ) : (
          <>
            <textarea
              ref={box}
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onFocus={() => setPanel(null)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send() } }}
              enterKeyHint="send"
              placeholder={`Message ${name}`}
              aria-label={`Message ${name}`}
              maxLength={500}
              className="no-scrollbar min-h-10 min-w-0 flex-1 resize-none px-4 py-[8px] text-[16px] leading-[22px] outline-none"
              style={{ background: 'var(--clay-surface)', color: ink, border: '1px solid var(--clay-line)', borderRadius: 20 }}
            />
            {/* The box keeps its focus, so the keyboard stays up. */}
            {(canSend || busy) && (
              <button type="button" aria-label="Send" disabled={!canSend} onMouseDown={(e) => e.preventDefault()} onClick={() => void send()} className={`${round} disabled:opacity-50`} style={{ background: accent, color: 'var(--clay-on-accent)' }}><Send size={18} /></button>
            )}
          </>
        )}
      </div>

      {panel === 'stickers' && (
        <div className="grid grid-cols-4 gap-2 px-4 pb-3 pt-1">
          {FRIEND_STICKERS.map((s) => (
            <button key={s} type="button" onClick={() => { setPanel(null); void say({ kind: 'sticker', sticker: s }) }} className="flex justify-center rounded-xl py-1" style={{ background: 'var(--clay-bg)' }} aria-label={s}>
              <Femata mood={s as FemataMood} size={52} />
            </button>
          ))}
        </div>
      )}

      {panel === 'plus' && (
        <div className="max-w-xl px-4 pb-4 pt-2">
          <div className="flex gap-3">
            <Tile label="Recording" off={!accepts} onClick={() => setPicking(true)}><Mic size={22} /></Tile>
            <Tile label="Photos" off={!accepts} onClick={() => library.current?.click()}><ImageIcon size={22} /></Tile>
            {touch && <Tile label="Camera" off={!accepts} onClick={() => camera.current?.click()}><Camera size={22} /></Tile>}
          </div>
          {accepts === false && (
            <Row words={`${name} hasn’t turned these on.`}>
              <Chip onClick={() => { setPanel(null); void say({ kind: 'text', text: 'Can you turn on recordings, photos and videos? Tap + in our chat.' }) }}>Ask {name}</Chip>
            </Row>
          )}
          {!prefs.takes && (
            <Row words="Let friends send these to you">
              <Chip kind="solid" onClick={() => { const next = { ...prefs, takes: true }; setPrefs(next); void savePrefs(uid, next).catch(() => setPrefs(prefs)) }}>Turn on</Chip>
            </Row>
          )}
        </div>
      )}

      <input ref={library} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { void add(e.target.files).finally(() => { if (library.current) library.current.value = '' }) }} />
      <input ref={camera} type="file" accept="image/*,video/*" capture="environment" hidden onChange={(e) => { void add(e.target.files).finally(() => { if (camera.current) camera.current.value = '' }) }} />

      <Modal open={picking} onClose={() => setPicking(false)} title="Send a recording" size="sm">
        {recordings.length ? (
          <>
            <div className="max-h-[46vh] overflow-y-auto"><TakePicker selected={picked} onChange={(ids) => setPicked(ids.slice(0, MOST - drafts.length))} limit={60} /></div>
            <div className="mt-4"><BigButton onClick={addTakes} disabled={!picked.length}>Add</BigButton></div>
          </>
        ) : <p className="py-4 text-center text-[14px]" style={{ color: dim }}>No recordings yet.</p>}
      </Modal>
    </div>
  )
}

function Tile({ label, off, onClick, children }: { label: string; off: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={off} className="flex w-[76px] flex-col items-center gap-1.5 transition-transform active:scale-95 disabled:opacity-40">
      <span className="flex h-14 w-14 items-center justify-center rounded-[18px]" style={{ background: 'var(--clay-accent-soft)', color: accentInk }}>{children}</span>
      <span className="text-[12.5px] font-medium" style={{ color: ink }}>{label}</span>
    </button>
  )
}

function Row({ words, children }: { words: string; children: ReactNode }) {
  return (
    <div className="mt-3 flex items-center justify-between gap-3">
      <p className="text-[13.5px]" style={{ color: dim }}>{words}</p>
      {children}
    </div>
  )
}
