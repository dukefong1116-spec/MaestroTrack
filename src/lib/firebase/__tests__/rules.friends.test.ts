import { readFileSync } from 'node:fs'
import { beforeAll, afterAll, beforeEach, describe, it } from 'vitest'
import {
  initializeTestEnvironment, assertSucceeds, assertFails,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, updateDoc, deleteDoc, deleteField, collection, getDocs, query, limit, where, orderBy } from 'firebase/firestore'

/**
 * Friends: everything a friend may see or do hangs off friendships/{pair},
 * which only the server writes. A failure here is a stranger reading a
 * child's practice, or a friend rewriting someone else's card.
 */

const PROJECT = 'demo-friends-test'
const ANA = 'ana'
const MIA = 'mia'
const LEO = 'leo'
const PAIR = 'ana_mia'
const KIDPAIR = 'ana_kid'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 },
  })
})
afterAll(async () => { await env?.cleanup() })

const card = (owner: string, over: Record<string, unknown> = {}) => ({
  owner, date: '2026-12-09', minutes: 25, pieces: ['Für Elise'], categories: ['Pieces'],
  streak: 4, bravos: {}, createdAt: '2026-12-09T10:00:00.000Z', ...over,
})
const prefs = { showPractice: true, showPieces: true, nudges: true, takes: true, quiet: { from: 21, to: 8 } }
const msg = (from: string, over: Record<string, unknown> = {}) => ({ from, kind: 'text', text: 'Hi!', createdAt: '2026-12-09T10:00:00.000Z', ...over })

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    for (const u of [ANA, MIA, LEO, 'kid']) await setDoc(doc(db, 'users', u), { uid: u, role: 'student', displayName: u })
    await setDoc(doc(db, 'friendships', PAIR), { members: [ANA, MIA], people: {}, since: 'x', by: ANA, kid: false, days: {}, duet: { on: true, count: 3, best: 3 } })
    await setDoc(doc(db, 'friendships', KIDPAIR), { members: [ANA, 'kid'], people: {}, since: 'x', by: ANA, kid: true, days: {}, duet: { on: false, count: 0, best: 0 } })
    await setDoc(doc(db, 'friendCodes', 'ABC234'), { uid: ANA })
    await setDoc(doc(db, 'friendPrefs', ANA), prefs)
    await setDoc(doc(db, 'friendPrefs', MIA), prefs)
    await setDoc(doc(db, 'friendCards', ANA, 'cards', 's1'), card(ANA))
    await setDoc(doc(db, 'recordings', 'take1'), { userId: ANA, date: '2026-12-09', pieceName: 'x', sharedWith: [MIA] })
    await setDoc(doc(db, 'recordings', 'take2'), { userId: ANA, date: '2026-12-09', pieceName: 'x' })
    await setDoc(doc(db, 'chats', PAIR, 'messages', 'm1'), msg(MIA))
  })
})

const as = (u: string) => env.authenticatedContext(u).firestore()

describe('friendships', () => {
  it('both friends read it; nobody else', async () => {
    await assertSucceeds(getDoc(doc(as(ANA), 'friendships', PAIR)))
    await assertSucceeds(getDoc(doc(as(MIA), 'friendships', PAIR)))
    await assertFails(getDoc(doc(as(LEO), 'friendships', PAIR)))
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'friendships', PAIR)))
  })
  it('the app lists its own, and only its own', async () => {
    await assertSucceeds(getDocs(query(collection(as(ANA), 'friendships'), where('members', 'array-contains', ANA))))
    await assertFails(getDocs(query(collection(as(LEO), 'friendships'), where('members', 'array-contains', ANA))))
    await assertFails(getDocs(collection(as(ANA), 'friendships')))
  })
  it('nobody writes one from the app', async () => {
    await assertFails(setDoc(doc(as(LEO), 'friendships', 'ana_leo'), { members: [ANA, LEO] }))
    await assertFails(updateDoc(doc(as(ANA), 'friendships', PAIR), { 'duet.count': 99 }))
    await assertFails(deleteDoc(doc(as(ANA), 'friendships', PAIR)))
  })
  it('invite codes are server only', async () => {
    await assertFails(getDoc(doc(as(ANA), 'friendCodes', 'ABC234')))
    await assertFails(setDoc(doc(as(LEO), 'friendCodes', 'ZZZ999'), { uid: LEO }))
  })
})

describe('profile fields the friends server keeps', () => {
  it('cannot be set or changed by the student', async () => {
    await assertFails(updateDoc(doc(as(ANA), 'users', ANA), { friendCode: 'MINE22' }))
    await assertFails(updateDoc(doc(as(ANA), 'users', ANA), { blocked: [] }))
    await assertFails(updateDoc(doc(as(ANA), 'users', ANA), { bonusFreezes: 5 }))
    await assertFails(setDoc(doc(as('new'), 'users', 'new'), { uid: 'new', role: 'student', bonusFreezes: 3 }))
  })
  it('a birth year is given once, and must be sane', async () => {
    await assertFails(updateDoc(doc(as(ANA), 'users', ANA), { birthYear: 1800 }))
    await assertFails(updateDoc(doc(as(ANA), 'users', ANA), { birthYear: '2012' }))
    await assertSucceeds(updateDoc(doc(as(ANA), 'users', ANA), { birthYear: 2012 }))
    await assertFails(updateDoc(doc(as(ANA), 'users', ANA), { birthYear: 1990 }))
    await assertSucceeds(updateDoc(doc(as(ANA), 'users', ANA), { displayName: 'Ana B' }))
  })
})

describe('friend prefs', () => {
  it('owner and friends read; strangers do not', async () => {
    await assertSucceeds(getDoc(doc(as(MIA), 'friendPrefs', ANA)))
    await assertFails(getDoc(doc(as(LEO), 'friendPrefs', ANA)))
  })
  it('only the owner writes, in shape', async () => {
    await assertSucceeds(setDoc(doc(as(LEO), 'friendPrefs', LEO), prefs))
    await assertFails(setDoc(doc(as(MIA), 'friendPrefs', ANA), prefs))
    await assertFails(setDoc(doc(as(LEO), 'friendPrefs', LEO), { ...prefs, takes: 'yes' }))
    await assertFails(setDoc(doc(as(LEO), 'friendPrefs', LEO), { ...prefs, extra: 1 }))
  })
})

describe('feed cards', () => {
  it('friends read them; strangers do not', async () => {
    await assertSucceeds(getDoc(doc(as(MIA), 'friendCards', ANA, 'cards', 's1')))
    await assertSucceeds(getDocs(query(collection(as(MIA), 'friendCards', ANA, 'cards'), orderBy('createdAt', 'desc'), limit(5))))
    await assertFails(getDoc(doc(as(LEO), 'friendCards', ANA, 'cards', 's1')))
  })
  it('only the owner writes a card, with no reactions on it', async () => {
    await assertSucceeds(setDoc(doc(as(ANA), 'friendCards', ANA, 'cards', 's2'), card(ANA)))
    await assertFails(setDoc(doc(as(ANA), 'friendCards', ANA, 'cards', 's3'), card(ANA, { bravos: { [MIA]: { k: 'bravo', at: 'x' } } })))
    await assertFails(setDoc(doc(as(MIA), 'friendCards', ANA, 'cards', 's4'), card(ANA)))
    await assertFails(setDoc(doc(as(ANA), 'friendCards', ANA, 'cards', 's5'), card(ANA, { minutes: 9999 })))
    await assertFails(setDoc(doc(as(ANA), 'friendCards', ANA, 'cards', 's6'), card(ANA, { pieces: ['a', 'b', 'c', 'd'] })))
  })
  it('a friend sets and clears only their own reaction', async () => {
    const ref = doc(as(MIA), 'friendCards', ANA, 'cards', 's1')
    await assertSucceeds(updateDoc(ref, { [`bravos.${MIA}`]: { k: 'encore', at: 'now' } }))
    await assertSucceeds(updateDoc(ref, { [`bravos.${MIA}`]: deleteField() }))
    await assertFails(updateDoc(ref, { [`bravos.${MIA}`]: { k: 'boo', at: 'now' } }))
    await assertFails(updateDoc(ref, { [`bravos.${LEO}`]: { k: 'bravo', at: 'now' } }))
    await assertFails(updateDoc(ref, { minutes: 1 }))
    await assertFails(updateDoc(doc(as(LEO), 'friendCards', ANA, 'cards', 's1'), { [`bravos.${LEO}`]: { k: 'bravo', at: 'now' } }))
  })
  it('the owner deletes; a friend cannot', async () => {
    await assertFails(deleteDoc(doc(as(MIA), 'friendCards', ANA, 'cards', 's1')))
    await assertSucceeds(deleteDoc(doc(as(ANA), 'friendCards', ANA, 'cards', 's1')))
  })
})

describe('chat', () => {
  it('members read; others do not', async () => {
    await assertSucceeds(getDocs(query(collection(as(ANA), 'chats', PAIR, 'messages'), orderBy('createdAt', 'asc'), limit(200))))
    await assertFails(getDocs(collection(as(LEO), 'chats', PAIR, 'messages')))
    await assertFails(getDocs(collection(as(LEO), 'chats', 'ana_leo', 'messages')))
  })
  it('a member sends as themself', async () => {
    await assertSucceeds(setDoc(doc(as(ANA), 'chats', PAIR, 'messages', 'a'), msg(ANA)))
    await assertFails(setDoc(doc(as(ANA), 'chats', PAIR, 'messages', 'b'), msg(MIA)))
    await assertFails(setDoc(doc(as(ANA), 'chats', PAIR, 'messages', 'c'), msg(ANA, { text: 'x'.repeat(501) })))
  })
  it('no chat without a friendship', async () => {
    await assertFails(setDoc(doc(as(LEO), 'chats', 'ana_leo', 'messages', 'a'), msg(LEO)))
  })
  it('kid pairs send quick replies and stickers, not text or takes', async () => {
    await assertFails(setDoc(doc(as(ANA), 'chats', KIDPAIR, 'messages', 'a'), msg(ANA)))
    await assertSucceeds(setDoc(doc(as(ANA), 'chats', KIDPAIR, 'messages', 'b'), msg(ANA, { kind: 'quick', text: 'Bravo!' })))
    await assertFails(setDoc(doc(as(ANA), 'chats', KIDPAIR, 'messages', 'c'), msg(ANA, { kind: 'quick', text: 'come over' })))
    await assertSucceeds(setDoc(doc(as(ANA), 'chats', KIDPAIR, 'messages', 'd'), { from: ANA, kind: 'sticker', sticker: 'proud', createdAt: '2026-12-09T10:00:00.000Z' }))
  })
  it('a take message needs the take sent to them', async () => {
    await assertSucceeds(setDoc(doc(as(ANA), 'chats', PAIR, 'messages', 'a'), { from: ANA, kind: 'take', takeId: 'take1', createdAt: '2026-12-09T10:00:00.000Z' }))
    await assertFails(setDoc(doc(as(ANA), 'chats', PAIR, 'messages', 'b'), { from: ANA, kind: 'take', takeId: 'take2', createdAt: '2026-12-09T10:00:00.000Z' }))
  })
  it('a photo or video names only a file, and is never for under 13', async () => {
    const at = '2026-12-09T10:00:00.000Z'
    const id = '0b9f6c1e-1111-4222-8333-444455556666'
    const send = (m: Record<string, unknown>, pair = PAIR, n = 'a') => setDoc(doc(as(ANA), 'chats', pair, 'messages', n), { from: ANA, createdAt: at, ...m })
    const photo = { kind: 'photo', media: { file: `${id}.jpg`, w: 1600, h: 1200 } }
    await assertSucceeds(send(photo))
    await assertSucceeds(send({ kind: 'video', media: { file: `${id}.mov`, w: 1080, h: 1920, secs: 12 } }, PAIR, 'b'))
    await assertFails(send({ kind: 'photo', media: { file: `../${id}.jpg`, w: 10, h: 10 } }, PAIR, 'c'))
    await assertFails(send({ kind: 'photo', media: { file: 'https://evil.example/x.jpg', w: 10, h: 10 } }, PAIR, 'c'))
    await assertFails(send({ kind: 'photo', media: { file: `${id}.mov`, w: 10, h: 10 } }, PAIR, 'c'))
    await assertFails(send({ kind: 'photo', media: { file: `${id}.jpg`, w: 0, h: 10 } }, PAIR, 'c'))
    await assertFails(send({ kind: 'photo', media: { file: `${id}.jpg`, w: 10, h: 10, note: 'hi' } }, PAIR, 'c'))
    await assertFails(send({ ...photo, text: 'hi' }, PAIR, 'c'))
    await assertFails(send(photo, KIDPAIR))
    await assertFails(send({ kind: 'video', media: { file: `${id}.mov`, w: 1080, h: 1920 } }, KIDPAIR))
  })
  it('recordings, photos and videos are on for everyone: an old “off”, or no settings, stops nothing', async () => {
    const at = '2026-12-09T10:00:00.000Z'
    const send = (m: Record<string, unknown>, n: string) => setDoc(doc(as(ANA), 'chats', PAIR, 'messages', n), { from: ANA, createdAt: at, ...m })
    const photo = { kind: 'photo', media: { file: '0b9f6c1e-1111-4222-8333-444455556666.jpg', w: 1600, h: 1200 } }
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'friendPrefs', MIA), { ...prefs, takes: false }))
    await assertSucceeds(send(photo, 'd'))
    await assertSucceeds(send({ kind: 'take', takeId: 'take1' }, 'e'))
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'friendPrefs', MIA)))
    await assertSucceeds(send(photo, 'f'))
    await assertSucceeds(send({ kind: 'take', takeId: 'take1' }, 'g'))
  })
  it('a card message must point at your own card', async () => {
    await assertSucceeds(setDoc(doc(as(ANA), 'chats', PAIR, 'messages', 'a'), { from: ANA, kind: 'card', cardId: 's1', createdAt: '2026-12-09T10:00:00.000Z' }))
    await assertFails(setDoc(doc(as(MIA), 'chats', PAIR, 'messages', 'b'), { from: MIA, kind: 'card', cardId: 's1', createdAt: '2026-12-09T10:00:00.000Z' }))
  })
  it('each person puts one reaction of a fixed few on a message, and only their own', async () => {
    const m1 = (uid: string, pair = PAIR) => doc(as(uid), 'chats', pair, 'messages', 'm1')
    await assertSucceeds(updateDoc(m1(ANA), { [`reactions.${ANA}`]: 'love' }))
    await assertSucceeds(updateDoc(m1(MIA), { [`reactions.${MIA}`]: 'clap' }))
    await assertSucceeds(updateDoc(m1(ANA), { [`reactions.${ANA}`]: 'music' }))
    await assertFails(updateDoc(m1(ANA), { [`reactions.${MIA}`]: 'love' }))
    await assertFails(updateDoc(m1(ANA), { [`reactions.${MIA}`]: deleteField() }))
    await assertFails(updateDoc(m1(ANA), { [`reactions.${ANA}`]: 'come over' }))
    await assertFails(updateDoc(m1(ANA), { [`reactions.${ANA}`]: { a: 1 } }))
    await assertFails(updateDoc(m1(ANA), { [`reactions.${ANA}`]: 'love', text: 'edited' }))
    await assertFails(updateDoc(m1(ANA), { reactions: {} }))
    await assertFails(updateDoc(m1(ANA), { reactions: 'love' }))
    await assertFails(updateDoc(m1(LEO), { [`reactions.${LEO}`]: 'love' }))
    await assertSucceeds(updateDoc(m1(ANA), { [`reactions.${ANA}`]: deleteField() }))
    await assertFails(setDoc(doc(as(ANA), 'chats', PAIR, 'messages', 'new'), msg(ANA, { reactions: { [MIA]: 'love' } })))
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'friendships', PAIR)))
    await assertFails(updateDoc(m1(ANA), { [`reactions.${ANA}`]: 'love' }))
  })
  it('no edits; you delete only your own', async () => {
    await assertFails(updateDoc(doc(as(MIA), 'chats', PAIR, 'messages', 'm1'), { text: 'edited' }))
    await assertFails(deleteDoc(doc(as(ANA), 'chats', PAIR, 'messages', 'm1')))
    await assertSucceeds(deleteDoc(doc(as(MIA), 'chats', PAIR, 'messages', 'm1')))
  })
})

describe('takes sent to a friend', () => {
  it('the friend it was sent to plays it; others do not', async () => {
    await assertSucceeds(getDoc(doc(as(MIA), 'recordings', 'take1')))
    await assertFails(getDoc(doc(as(MIA), 'recordings', 'take2')))
    await assertFails(getDoc(doc(as(LEO), 'recordings', 'take1')))
  })
  it('not once the friendship ends', async () => {
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'friendships', PAIR)))
    await assertFails(getDoc(doc(as(MIA), 'recordings', 'take1')))
  })
  it('a new take starts unshared; sharing is capped at 10', async () => {
    await assertFails(setDoc(doc(as(ANA), 'recordings', 'n1'), { userId: ANA, date: '2026-12-09', sharedWith: [MIA] }))
    await assertSucceeds(setDoc(doc(as(ANA), 'recordings', 'n2'), { userId: ANA, date: '2026-12-09' }))
    await assertSucceeds(updateDoc(doc(as(ANA), 'recordings', 'n2'), { sharedWith: [MIA] }))
    await assertFails(updateDoc(doc(as(ANA), 'recordings', 'n2'), { sharedWith: Array.from({ length: 11 }, (_, i) => `u${i}`) }))
  })
})
