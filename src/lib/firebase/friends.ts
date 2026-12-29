import { onServerSnapshot } from './snapshotError'
import {
  collection, deleteField, doc, getDoc, limit, limitToLast, orderBy, query, setDoc, updateDoc, where, arrayRemove, arrayUnion,
  type Unsubscribe,
} from 'firebase/firestore'
import { auth, db } from './config'
import { apiUrl } from '@/lib/native'
import type { QuestType } from '@/lib/friends/quests'
import type { FriendCard, FriendMessage, FriendPerson, FriendPrefs, FriendRequest, Friendship, Reaction } from '@/types'

/**
 * The app's side of friends. Friendships, duets and codes are the server's
 * to write (api/friends.js); the app writes only its own prefs, its own
 * feed cards, a reaction on a friend's card, and chat messages — each
 * checked by the rules against the friendship.
 */

export const DEFAULT_PREFS: FriendPrefs = { showPractice: true, showPieces: true, nudges: true, takes: true, quiet: { from: 21, to: 8 } }

const tz = () => -new Date().getTimezoneOffset()

export class FriendsError extends Error {}

async function call<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  await auth.authStateReady()
  const user = auth.currentUser
  if (!user) throw new FriendsError('Sign in first.')
  const res = await fetch(apiUrl('/api/friends'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${await user.getIdToken()}` },
    body: JSON.stringify({ action, tzOffset: tz(), ...body }),
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw new FriendsError(out.error || 'Something went wrong. Try again.')
  return out as T
}

/** Your Femata ID (lets someone ask) and your invite (your link and QR: friends straight away). */
export const getMyCode = () => call<{ code: string; invite: string; chosen: boolean }>('myCode')
/** Picks your Femata ID, once. */
export const chooseId = (id: string) => call<{ code: string }>('chooseId', { id })
export const redeemCode = (code: string) => call<{ pair?: string; friend: FriendPerson; already?: boolean; requested?: boolean }>('redeem', { code })
export const removeFriend = (friend: string) => call('remove', { friend })
export const blockFriend = (friend: string) => call('block', { friend })
export const unblockFriend = (friend: string) => call('unblock', { friend })
export const setDuet = (friend: string, on: boolean) => call<{ on: boolean; invited?: boolean }>('duet', { friend, on })
export const sendRequest = (id: string) => call<{ friend: FriendPerson; requested?: boolean; friends?: boolean; already?: boolean }>('request', { id })
export const acceptRequest = (from: string) => call<{ friend: FriendPerson }>('accept', { from })
export const ignoreRequest = (from: string) => call('ignore', { from })
export const cancelRequest = (to: string) => call('cancel', { to })
export interface NudgeResult { sent: boolean; reason?: 'off' | 'later' | 'done' | 'already' | 'wait' | 'daily'; left?: number; next?: string }
export const nudgeFriend = (friend: string) => call<NudgeResult>('nudge', { friend })
export interface QuestOption { type: QuestType; goal?: number; goals?: Record<string, number>; for?: string }
export const questOptions = (friend: string) => call<{ options: QuestOption[] }>('quests', { friend }).then((r) => r.options)
export const startQuest = (friend: string, type: QuestType) => call('quest', { friend, type })
export const markQuest = (friend: string) => call('questMark', { friend })
export const reportFriend = (friend: string, reason: string) => call('report', { friend, reason })

/** Tell the other person, by push. Never in the way: a failure is ignored. */
async function tell(type: string, id: string) {
  try {
    const user = auth.currentUser
    if (!user) return
    await fetch(apiUrl('/api/push/event'), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${await user.getIdToken()}` },
      body: JSON.stringify({ type, id }),
    })
  } catch { /* a push is a nicety */ }
}

export function subscribeFriendships(uid: string, cb: (list: Friendship[]) => void): Unsubscribe {
  return onServerSnapshot(
    query(collection(db, 'friendships'), where('members', 'array-contains', uid)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Friendship)),
    () => cb([]),
  )
}

/** Requests sent to you and by you, live. */
export function subscribeRequests(uid: string, cb: (incoming: FriendRequest[], outgoing: FriendRequest[]) => void): Unsubscribe {
  let incoming: FriendRequest[] = []
  let outgoing: FriendRequest[] = []
  const map = (docs: { id: string; data: () => unknown }[]) => docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as FriendRequest)
  const a = onServerSnapshot(query(collection(db, 'friendRequests'), where('to', '==', uid)),
    (snap) => { incoming = map(snap.docs); cb(incoming, outgoing) }, () => cb([], outgoing))
  const b = onServerSnapshot(query(collection(db, 'friendRequests'), where('from', '==', uid)),
    (snap) => { outgoing = map(snap.docs); cb(incoming, outgoing) }, () => cb(incoming, []))
  return () => { a(); b() }
}

/** The newest message in a chat, for the bell. */
export function subscribeLastMessage(pair: string, cb: (m: FriendMessage | null) => void): Unsubscribe {
  return onServerSnapshot(
    query(collection(db, 'chats', pair, 'messages'), orderBy('createdAt', 'desc'), limit(1)),
    (snap) => cb(snap.empty ? null : ({ id: snap.docs[0].id, ...snap.docs[0].data() }) as FriendMessage),
    () => cb(null),
  )
}

export async function getPrefs(uid: string): Promise<FriendPrefs> {
  const snap = await getDoc(doc(db, 'friendPrefs', uid))
  return snap.exists() ? { ...DEFAULT_PREFS, ...(snap.data() as FriendPrefs) } : DEFAULT_PREFS
}

export async function savePrefs(uid: string, prefs: FriendPrefs): Promise<void> {
  const { showPractice, showPieces, nudges, takes, quiet } = prefs
  await setDoc(doc(db, 'friendPrefs', uid), { showPractice, showPieces, nudges, takes, quiet, updatedAt: new Date().toISOString() })
}

/* ── feed ── */

export function subscribeCards(owner: string, cb: (cards: FriendCard[]) => void): Unsubscribe {
  return onServerSnapshot(
    query(collection(db, 'friendCards', owner, 'cards'), orderBy('createdAt', 'desc'), limit(5)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as FriendCard)),
    () => cb([]),
  )
}

export async function writeCard(uid: string, sessionId: string, card: Omit<FriendCard, 'id' | 'owner' | 'bravos' | 'createdAt'>): Promise<void> {
  const out: Record<string, unknown> = {
    owner: uid,
    date: card.date,
    minutes: Math.max(0, Math.min(1440, Math.round(card.minutes))),
    pieces: card.pieces.slice(0, 3).map((p) => p.slice(0, 80)),
    categories: card.categories.slice(0, 8).map((c) => c.slice(0, 40)),
    streak: Math.max(0, Math.round(card.streak)),
    bravos: {},
    createdAt: new Date().toISOString(),
  }
  if (card.takeId) out.takeId = card.takeId
  if (card.big) out.big = { kind: card.big.kind, label: card.big.label.slice(0, 120) }
  await setDoc(doc(db, 'friendCards', uid, 'cards', sessionId), out)
}

export async function react(owner: string, cardId: string, me: string, k: Reaction | null): Promise<void> {
  await updateDoc(doc(db, 'friendCards', owner, 'cards', cardId), {
    [`bravos.${me}`]: k ? { k, at: new Date().toISOString() } : deleteField(),
  })
  if (k) void tell('friend-bravo', `${owner}--${cardId}`)
}

/* ── chat ── */

export function subscribeChat(pair: string, cb: (list: FriendMessage[]) => void): Unsubscribe {
  return onServerSnapshot(
    query(collection(db, 'chats', pair, 'messages'), orderBy('createdAt', 'asc'), limitToLast(200)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as FriendMessage)),
    () => cb([]),
  )
}

export async function sendFriendMessage(pair: string, msg: Omit<FriendMessage, 'id' | 'createdAt'>): Promise<void> {
  const ref = doc(collection(db, 'chats', pair, 'messages'))
  const out: Record<string, unknown> = { from: msg.from, kind: msg.kind, createdAt: new Date().toISOString() }
  for (const k of ['text', 'sticker', 'cardId', 'takeId', 'media'] as const) if (msg[k]) out[k] = msg[k]
  await setDoc(ref, out)
  void tell('friend-message', `${pair}--${ref.id}`)
}

/** Your reaction on a message, or none. */
export async function reactToMessage(pair: string, id: string, uid: string, reaction: string | null): Promise<void> {
  await updateDoc(doc(db, 'chats', pair, 'messages', id), { [`reactions.${uid}`]: reaction ?? deleteField() })
  void tell('friend-react', `${pair}--${id}`)
}

export const deleteFriendMessage = (pair: string, id: string) =>
  import('firebase/firestore').then(({ deleteDoc }) => deleteDoc(doc(db, 'chats', pair, 'messages', id)))

/* ── takes ── */

export async function shareTake(takeId: string, friend: string): Promise<void> {
  await updateDoc(doc(db, 'recordings', takeId), { sharedWith: arrayUnion(friend) })
}
export async function unshareTake(takeId: string, friend: string): Promise<void> {
  await updateDoc(doc(db, 'recordings', takeId), { sharedWith: arrayRemove(friend) })
}
/** A take a friend sent, read as yourself — the rules check it was sent to you. */
export async function getFriendTake(takeId: string) {
  const snap = await getDoc(doc(db, 'recordings', takeId))
  return snap.exists() ? (snap.data() as { storagePath?: string; audioUrl?: string; title?: string; pieceName?: string; duration?: number }) : null
}
