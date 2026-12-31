// @ts-nocheck — exercises the plain-JavaScript server code in api/.
import { readFileSync } from 'node:fs'
import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, setDoc, updateDoc, deleteDoc, collection, getDocs, addDoc } from 'firebase/firestore'
import { QUICK_REPLIES, quickSaved } from '../../friends/flag'

/**
 * The 2026-12-31 security test: chat photos, videos and reactions (the
 * chat files themselves: rules.storage), and the server's limits under a burst of
 * requests fired all at once.
 */
const PROJECT = 'demo-sectest'
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8085'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
process.env.GCLOUD_PROJECT = PROJECT
let store, env, adminAuth

beforeAll(async () => {
  const admin = await import('../../../../api/_lib/admin.js')
  store = admin.db()
  adminAuth = admin.adminAuth
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 },
  })
})
afterAll(() => env?.cleanup())
beforeEach(() => env.clearFirestore())

const user = (uid, extra = {}) => store.doc(`users/${uid}`).set({ uid, role: 'student', displayName: `${uid} Tester`, birthYear: 2008, ...extra })
const db = (u) => env.authenticatedContext(u).firestore()
const pair = (a, b, kid = false) => store.doc(`friendships/${a}_${b}`).set({ members: [a, b], people: {}, since: 'x', by: a, kid, days: {}, tz: { [a]: 0, [b]: 0 }, duet: { on: false, count: 0, best: 0 } })
const T = '2026-12-09T10:00:00.000Z'
const F36 = '0123abcd-0123-4567-89ab-0123456789ab'
const msg = (from, extra) => ({ from, createdAt: T, ...extra })

describe('chat messages', () => {
  beforeEach(async () => { await user('ana'); await user('mia'); await user('eve'); await pair('ana', 'mia') })

  it('every quick reply the app offers is one the rules accept', async () => {
    for (const q of QUICK_REPLIES) await assertSucceeds(addDoc(collection(db('ana'), 'chats/ana_mia/messages'), msg('ana', { kind: 'quick', text: quickSaved(q) })))
  })
  it('a stranger cannot read, write or react', async () => {
    await store.doc('chats/ana_mia/messages/m1').set(msg('ana', { kind: 'text', text: 'hi' }))
    await assertFails(getDocs(collection(db('eve'), 'chats/ana_mia/messages')))
    await assertFails(setDoc(doc(db('eve'), 'chats/ana_mia/messages/x'), msg('eve', { kind: 'text', text: 'hi' })))
    await assertFails(updateDoc(doc(db('eve'), 'chats/ana_mia/messages/m1'), { reactions: { eve: 'love' } }))
  })
  it('no message in the other person’s name, no edits, no deleting theirs', async () => {
    await store.doc('chats/ana_mia/messages/m1').set(msg('mia', { kind: 'text', text: 'hi' }))
    await assertFails(setDoc(doc(db('ana'), 'chats/ana_mia/messages/x'), msg('mia', { kind: 'text', text: 'I said this' })))
    await assertFails(updateDoc(doc(db('ana'), 'chats/ana_mia/messages/m1'), { text: 'changed' }))
    await assertFails(deleteDoc(doc(db('ana'), 'chats/ana_mia/messages/m1')))
  })
  it('a reaction is only your own, and one of the few', async () => {
    await store.doc('chats/ana_mia/messages/m1').set(msg('mia', { kind: 'text', text: 'hi' }))
    await assertFails(updateDoc(doc(db('ana'), 'chats/ana_mia/messages/m1'), { reactions: { mia: 'love' } }))
    await assertFails(updateDoc(doc(db('ana'), 'chats/ana_mia/messages/m1'), { reactions: { ana: '<script>' } }))
    await assertFails(updateDoc(doc(db('ana'), 'chats/ana_mia/messages/m1'), { reactions: { ana: 'love', mia: 'wow' } }))
    await assertSucceeds(updateDoc(doc(db('ana'), 'chats/ana_mia/messages/m1'), { reactions: { ana: 'love' } }))
  })
  it('a photo or video names only a file, never a path or another chat', async () => {
    const send = (media, kind = 'photo') => setDoc(doc(db('ana'), `chats/ana_mia/messages/${Math.random().toString(36).slice(2)}`), msg('ana', { kind, media }))
    for (const file of ['../mia/x.jpg', `${F36}.jpg/../../a`, `${F36}.svg`, `${F36}.html`, 'chats/eve_mia/x.jpg', `${F36}.JPG`]) await assertFails(send({ file, w: 10, h: 10 }))
    await assertFails(send({ file: `${F36}.jpg`, w: 10, h: 10, url: 'https://evil.example' }))
    await assertFails(send({ file: `${F36}.jpg`, w: 10, h: 10 }, 'video'))
    await assertFails(send({ file: `${F36}.mp4`, w: 10, h: 10, secs: 99999 }, 'video'))
    await assertSucceeds(send({ file: `${F36}.jpg`, w: 10, h: 10 }))
  })
  it('nothing slips an extra field along with a sticker or a card', async () => {
    await assertFails(setDoc(doc(db('ana'), 'chats/ana_mia/messages/x'), msg('ana', { kind: 'sticker', sticker: 'happy', text: 'words' })))
    await assertFails(setDoc(doc(db('ana'), 'chats/ana_mia/messages/y'), msg('ana', { kind: 'card', cardId: 'nope' })))
  })
  it('an under-13 friendship carries no words, photos, videos or takes', async () => {
    await user('kid', { birthYear: 2017, child: 'approved' }); await pair('ana', 'kid', true)
    const c = collection(db('ana'), 'chats/ana_kid/messages')
    await assertFails(addDoc(c, msg('ana', { kind: 'text', text: 'hi' })))
    await assertFails(addDoc(c, msg('ana', { kind: 'photo', media: { file: `${F36}.jpg`, w: 1, h: 1 } })))
    await assertFails(addDoc(c, msg('ana', { kind: 'video', media: { file: `${F36}.mp4`, w: 1, h: 1 } })))
    await assertSucceeds(addDoc(c, msg('ana', { kind: 'sticker', sticker: 'happy' })))
  })
})

/** A real API handler, called in-process with a made-up request. */
function call(handler, body, headers = {}) {
  return new Promise((resolve) => {
    const req = { method: 'POST', headers: { 'x-forwarded-for': headers.ip ?? '1.2.3.4', ...headers }, body, socket: {} }
    const res = { statusCode: 200, setHeader() {}, end(s) { resolve({ status: this.statusCode, body: s ? JSON.parse(s) : {} }) } }
    handler(req, res)
  })
}
const count = (out, test) => out.filter(test).length

describe('limits hold when everything arrives at once', () => {
  it('a sign-in code: 5 guesses, however many are sent together', async () => {
    const { default: code } = await import('../../../../api/auth/code.js')
    const email = `race${Date.now()}@example.com`
    await adminAuth().createUser({ email, password: `pw-${Math.random()}` })
    const real = (await call(code, { action: 'sendLogin', email })).body.devCode
    const wrong = Array.from({ length: 60 }, (_, i) => String((Number(real) + 1 + i) % 1e6).padStart(6, '0'))
    const out = await Promise.all(wrong.map((c) => call(code, { action: 'checkLogin', email, code: c })))
    expect(count(out, (o) => o.status === 400)).toBeLessThanOrEqual(5)
    // and the right code, now, is refused too: the code is spent
    expect((await call(code, { action: 'checkLogin', email, code: real })).body.token).toBeUndefined()
  }, 60_000)
  it('a right code works once, even sent twice at the same moment', async () => {
    const { default: code } = await import('../../../../api/auth/code.js')
    const email = `once${Date.now()}@example.com`
    await adminAuth().createUser({ email, password: `pw-${Math.random()}` })
    const real = (await call(code, { action: 'sendLogin', email })).body.devCode
    const out = await Promise.all([1, 2, 3].map(() => call(code, { action: 'checkLogin', email, code: real })))
    expect(count(out, (o) => o.body.token)).toBe(1)
  }, 60_000)
  it('nobody floods an inbox with codes', async () => {
    const { default: code } = await import('../../../../api/auth/code.js')
    const email = `flood${Date.now()}@example.com`
    await adminAuth().createUser({ email, password: `pw-${Math.random()}` })
    const out = await Promise.all(Array.from({ length: 30 }, (_, i) => call(code, { action: 'sendLogin', email }, { ip: `10.0.0.${i}` })))
    expect(count(out, (o) => o.body.sent)).toBe(1)
  }, 60_000)
  it('nor help@ with feedback', async () => {
    const { default: feedback } = await import('../../../../api/feedback.js')
    const u = await adminAuth().createUser({ email: `fb${Date.now()}@example.com`, password: `pw-${Math.random()}` })
    await user(u.uid)
    const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=x', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: await adminAuth().createCustomToken(u.uid), returnSecureToken: true }),
    })
    const auth = { authorization: `Bearer ${(await r.json()).idToken}` }
    const out = await Promise.all(Array.from({ length: 30 }, () => call(feedback, { message: 'hello there' }, auth)))
    expect(count(out, (o) => o.body.sent)).toBeLessThanOrEqual(5)
  }, 60_000)
})
