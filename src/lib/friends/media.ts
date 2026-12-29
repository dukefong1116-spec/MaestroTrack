import { auth, loadStorage } from '@/lib/firebase/config'
import { deleteFriendMessage, sendFriendMessage, unshareTake } from '@/lib/firebase/friends'
import type { FriendMessage } from '@/types'

/**
 * Photos and videos in a friend chat. A file lives in
 * chats/{pair}/{sender}/, where only the two friends can open it, and the
 * message keeps just its name. A video has its first frame beside it
 * (same name, .jpg), so the chat never downloads a video to show it.
 */

/** The longest side a photo is sent at: sharp on any phone, a few hundred KB. */
const PHOTO_MAX = 1600
/** Kept in step with storage.rules. */
const VIDEO_MAX = 100 * 1024 * 1024
const VIDEO_EXT: Record<string, string> = { 'video/mp4': 'mp4', 'video/x-m4v': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' }
const EXT_TYPE: Record<string, string> = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' }

/** A picture or video, made ready to send. */
export interface Media {
  kind: 'photo' | 'video'
  /** What goes up: the photo as a JPEG, or the video. */
  body: Blob
  ext: string
  /** The still shown in the chat: a video's first frame. */
  still?: Blob
  /** For showing it here before it is sent. */
  preview: string
  w: number
  h: number
  secs?: number
}

function toJpeg(src: CanvasImageSource, width: number, height: number): Promise<{ blob: Blob; w: number; h: number }> {
  const scale = Math.min(1, PHOTO_MAX / Math.max(width, height))
  const canvas = document.createElement('canvas')
  const w = (canvas.width = Math.max(1, Math.round(width * scale)))
  const h = (canvas.height = Math.max(1, Math.round(height * scale)))
  const ctx = canvas.getContext('2d')
  if (!ctx) return Promise.reject(new Error('no canvas'))
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(src, 0, 0, w, h)
  return new Promise((ok, no) => canvas.toBlob((blob) => (blob ? ok({ blob, w, h }) : no(new Error('no image'))), 'image/jpeg', 0.84))
}

/** Always redrawn, never sent as it was: a phone photo carries where it was taken. */
async function photo(file: File): Promise<Media> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const { blob, w, h } = await toJpeg(bitmap, bitmap.width, bitmap.height)
    bitmap.close()
    return { kind: 'photo', body: blob, ext: 'jpg', preview: URL.createObjectURL(blob), w, h }
  } catch {
    throw new Error('That picture can’t be opened here. Try another.')
  }
}

const heard = (el: HTMLElement, name: string, ms: number) =>
  new Promise<void>((ok, no) => {
    const t = setTimeout(() => no(new Error('slow')), ms)
    el.addEventListener(name, () => { clearTimeout(t); ok() }, { once: true })
    el.addEventListener('error', () => { clearTimeout(t); no(new Error('unreadable')) }, { once: true })
  })

async function video(file: File): Promise<Media> {
  const ext = VIDEO_EXT[file.type.split(';')[0]]
  if (!ext) throw new Error('That kind of video can’t be sent. Try another.')
  if (file.size >= VIDEO_MAX) throw new Error('That video is too long. Send one under 100 MB.')
  const url = URL.createObjectURL(file)
  const el = document.createElement('video')
  el.muted = true
  el.playsInline = true
  el.preload = 'auto'
  try {
    const known = heard(el, 'loadedmetadata', 10_000)
    const drawn = heard(el, 'loadeddata', 10_000)
    drawn.catch(() => {})
    el.src = url
    await known
    const media: Media = {
      kind: 'video', ext, body: await withoutPlace(file, ext), preview: '',
      w: el.videoWidth || 16, h: el.videoHeight || 9,
      ...(Number.isFinite(el.duration) ? { secs: Math.min(7200, Math.round(el.duration)) } : {}),
    }
    // The first frame. An iPhone draws none until it has played a moment.
    try {
      await el.play().catch(() => {})
      await drawn
      el.pause()
      const still = await toJpeg(el, el.videoWidth, el.videoHeight)
      media.still = still.blob
      media.preview = URL.createObjectURL(still.blob)
    } catch { /* sent without one */ }
    return media
  } catch {
    throw new Error('That video can’t be opened here. Try another.')
  } finally {
    el.removeAttribute('src')
    el.load()
    URL.revokeObjectURL(url)
  }
}

export const readMedia = (file: File) => (file.type.startsWith('video/') ? video(file) : photo(file))

/**
 * The same video without where it was filmed. Phones write the place into
 * the file's `moov` box as text (+37.3349-122.0090/); its digits become
 * zeros, so nothing moves and the video itself is untouched.
 */
export async function withoutPlace(file: Blob, ext: string): Promise<Blob> {
  if (ext === 'webm') return file
  const type = EXT_TYPE[ext]
  let at = 0
  while (at + 8 <= file.size) {
    const head = new DataView(await file.slice(at, at + 16).arrayBuffer())
    let size = head.getUint32(0)
    if (size === 1 && head.byteLength === 16) size = Number(head.getBigUint64(8))
    if (size === 0) size = file.size - at
    if (size < 8) break
    if (head.getUint32(4) === 0x6d6f6f76) { // 'moov'
      const box = new Uint8Array(await file.slice(at, at + size).arrayBuffer())
      const text = new TextDecoder('latin1').decode(box)
      for (const m of text.matchAll(/[+-]\d{2}\.\d+[+-]\d{3}\.\d+([+-]\d+(\.\d+)?)?/g)) {
        for (let i = m.index; i < m.index + m[0].length; i++) if (box[i] >= 0x30 && box[i] <= 0x39) box[i] = 0x30
      }
      return new Blob([file.slice(0, at), box, file.slice(at + size)], { type })
    }
    at += size
  }
  return file
}

/** Uploads it, then sends the message. The files go again if the message is refused. */
export async function sendMedia(pair: string, uid: string, m: Media, onProgress: (pct: number) => void): Promise<void> {
  await auth.authStateReady()
  const { storage, ref, uploadBytes, uploadBytesResumable, deleteObject } = await loadStorage()
  const id = crypto.randomUUID()
  const at = (name: string) => ref(storage, `chats/${pair}/${uid}/${name}`)
  const file = `${id}.${m.ext}`
  try {
    if (m.still) await uploadBytes(at(`${id}.jpg`), m.still, { contentType: 'image/jpeg' })
    const task = uploadBytesResumable(at(file), m.body, { contentType: m.kind === 'photo' ? 'image/jpeg' : EXT_TYPE[m.ext] })
    await new Promise<void>((ok, no) => task.on('state_changed', (s) => onProgress(Math.round((s.bytesTransferred / s.totalBytes) * 100)), no, ok))
    await sendFriendMessage(pair, { from: uid, kind: m.kind, media: { file, w: m.w, h: m.h, ...(m.secs != null ? { secs: m.secs } : {}) } })
  } catch (e) {
    void deleteObject(at(file)).catch(() => {})
    if (m.still) void deleteObject(at(`${id}.jpg`)).catch(() => {})
    throw e
  }
}

const stillOf = (file: string) => file.replace(/\.\w+$/, '.jpg')

const links = new Map<string, Promise<string>>()
/** Where to show it from, asked for as you: the storage rules decide. */
export function mediaUrl(pair: string, m: FriendMessage, still = false): Promise<string> {
  const path = `chats/${pair}/${m.from}/${still ? stillOf(m.media!.file) : m.media!.file}`
  let link = links.get(path)
  if (!link) {
    link = loadStorage().then(({ storage, ref, getDownloadURL }) => getDownloadURL(ref(storage, path)))
    link.catch(() => links.delete(path))
    links.set(path, link)
  }
  return link
}

/**
 * Unsends one of your messages, with its photo or video. A recording can
 * no longer be played by them either, unless it is still in the chat from
 * another time you sent it.
 */
export async function unsend(pair: string, m: FriendMessage, chat: FriendMessage[]): Promise<void> {
  await deleteFriendMessage(pair, m.id)
  if (m.takeId && !chat.some((x) => x.id !== m.id && x.takeId === m.takeId)) {
    await unshareTake(m.takeId, pair.split('_').find((u) => u !== m.from) ?? '').catch(() => {})
  }
  if (!m.media) return
  const { storage, ref, deleteObject } = await loadStorage()
  for (const f of new Set([m.media.file, stillOf(m.media.file)])) await deleteObject(ref(storage, `chats/${pair}/${m.from}/${f}`)).catch(() => {})
}
