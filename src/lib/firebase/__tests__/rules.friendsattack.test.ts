// @ts-nocheck — exercises the plain-JavaScript server code in api/.
import { readFileSync } from 'node:fs'
import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore'

/**
 * Friends, attacked: the things a person with a modified app (or just
 * curl) would try. Written from the 2026-12-20 security test.
 */
const PROJECT = 'demo-friends-attack'
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8085'
process.env.GCLOUD_PROJECT = PROJECT
const NOW = Date.UTC(2026, 11, 9, 18, 0)
let F, store, env

beforeAll(async () => {
  const admin = await import('../../../../api/_lib/admin.js')
  F = await import('../../../../api/_lib/friends.js')
  store = admin.db()
  env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 } })
})
afterAll(() => env?.cleanup())
beforeEach(() => env.clearFirestore())

const user = (uid, extra = {}) => store.doc(`users/${uid}`).set({ uid, role: 'student', displayName: `${uid} Tester`, birthYear: 2008, ...extra })
const as = (u) => env.authenticatedContext(u).firestore()
const pair = (a, b, kid = false) => store.doc(`friendships/${a}_${b}`).set({ members: [a, b], people: {}, since: 'x', by: a, kid, days: {}, tz: { [a]: 0, [b]: 0 }, duet: { on: false, count: 0, best: 0 } })
const T = '2026-12-09T10:00:00.000Z'

describe('getting to someone without their yes', () => {
  it('knowing a Femata ID only ever asks', async () => {
    await user('kid', { birthYear: 2017 }); await user('stranger')
    const { code } = await F.myCode('kid')
    const r = await F.redeem('stranger', code, { nowMs: NOW }).catch(() => null)
    expect((await store.doc('friendships/kid_stranger').get()).exists).toBe(false)
    expect(r?.pair).toBeUndefined()
  })
  it('a Femata ID does not give a name to someone signed out', async () => {
    await user('kid', { displayName: 'Kiddo Smith' })
    const { code } = await F.myCode('kid')
    expect(await F.codeOwner(code)).toBeNull()
  })
})

describe('choosing an ID', () => {
  const idOf = async (u) => (await store.doc(`users/${u}`).get()).data().friendCode
  it('once, and never again', async () => {
    await user('ana')
    const before = await F.myCode('ana')
    expect(before.chosen).toBe(false)
    await F.chooseId('ana', 'ana_plays')
    expect(await idOf('ana')).toBe('ana_plays')
    expect((await store.doc(`friendCodes/${before.code}`).get()).exists).toBe(false)
    await expect(F.chooseId('ana', 'other_one')).rejects.toThrow(/already set/)
    expect(await F.myCode('ana')).toEqual({ code: 'ana_plays', invite: before.invite, chosen: true })
    await assertFails(updateDoc(doc(as('ana'), 'users/ana'), { friendCode: 'hacked' }))
  })
  it('never someone else’s, whatever the capitals, even at the same moment', async () => {
    await user('ana'); await user('mia'); await user('leo')
    await F.chooseId('ana', 'Melody')
    await expect(F.chooseId('mia', 'mELODY')).rejects.toThrow(/taken/)
    const both = await Promise.allSettled([F.chooseId('mia', 'forte1'), F.chooseId('leo', 'FORTE1')])
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    // Nor two at once by one person.
    await user('zoe')
    const two = await Promise.allSettled([F.chooseId('zoe', 'zoe_one'), F.chooseId('zoe', 'zoe_two')])
    expect(two.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  }, 60_000)
  it('refuses odd or official-looking ones', async () => {
    await user('ana')
    for (const bad of ['abc', 'a'.repeat(16), '../users', 'has space', '____', 'Femata', 'femata_team', 'support1', 'naïve', '<b>hi</b>']) await expect(F.chooseId('ana', bad), bad).rejects.toThrow()
  })
  it('an ID shaped like an invite is still only an ID', async () => {
    await user('ana'); await user('mia')
    await F.chooseId('ana', 'MEETMEATFVE2')
    await expect(F.redeem('mia', 'MEETMEATFVE2', { nowMs: NOW })).rejects.toThrow(/isn’t right/)
  })
  it('guessing an ID shows no name or picture', async () => {
    await user('kid', { displayName: 'Kiddo Smith', birthYear: 2017 }); await user('mia')
    await F.chooseId('kid', 'kid_plays')
    const r = await F.request('mia', 'KID_PLAYS', { nowMs: NOW })
    expect(r).toEqual({ friend: { name: 'kid_plays' }, requested: true })
    expect(JSON.stringify((await store.doc('friendRequests/mia_kid').get()).data())).not.toMatch(/Kiddo/)
  })
})

describe('a blocked or removed friend', () => {
  it('loses access even if the clean-up after it fails', async () => {
    await user('ana'); await user('mia'); await pair('ana', 'mia')
    // The clean-up reads recordings; make that step blow up.
    const real = store.collection.bind(store)
    store.collection = (p) => { if (p === 'recordings') throw new Error('down'); return real(p) }
    try { await F.block('ana', 'mia').catch(() => {}) } finally { store.collection = real }
    expect((await store.doc('friendships/ana_mia').get()).exists).toBe(false)
    expect((await store.doc('users/ana').get()).data().blocked).toEqual(['mia'])
  })
  it('a block drops their waiting request', async () => {
    await user('ana'); await user('mia')
    await store.doc('friendRequests/mia_ana').set({ from: 'mia', to: 'ana', people: {}, at: T })
    await F.block('ana', 'mia')
    expect((await store.doc('friendRequests/mia_ana').get()).exists).toBe(false)
  })
})

describe('limits', () => {
  it('reports cannot flood the help inbox', async () => {
    await user('ana'); await user('mia'); await pair('ana', 'mia')
    let refused = 0
    for (let i = 0; i < 30; i++) await F.report('ana', 'mia', 'x').catch(() => { refused++ })
    expect(refused).toBeGreaterThan(0)
  })
  it('a report still goes through when the messages are huge', async () => {
    await user('ana'); await user('mia'); await pair('ana', 'mia')
    for (let i = 0; i < 3; i++) await store.doc(`chats/ana_mia/messages/m${i}`).set({ from: 'mia', kind: 'sticker', sticker: 'happy', text: 'z'.repeat(900_000), createdAt: T })
    await expect(F.report('ana', 'mia', 'bad')).resolves.toEqual({ reported: true })
  }, 30_000)
  it('six nudges a day holds when the caller lies about their time zone', async () => {
    await user('ana')
    let sent = 0
    for (let i = 0; i < 12; i++) {
      await user(`f${i}`); const p = ['ana', `f${i}`]; await pair(p[0], p[1])
      const r = await F.nudge('ana', `f${i}`, { tzOffset: i % 2 ? 840 : -840, nowMs: NOW })
      if (r.sent) sent++
    }
    expect(sent).toBe(6)
  }, 30_000)
})

describe('what a message may carry', () => {
  const send = (u, p, m) => setDoc(doc(as(u), 'chats', p, 'messages', 'a'), { from: u, createdAt: T, ...m })
  beforeEach(async () => { await user('ana'); await user('kid'); await pair('ana', 'kid', true); await store.doc('friendCards/ana/cards/c').set({ owner: 'ana' }) })
  it('no words slipped to an under-13 inside a sticker', async () => {
    await assertFails(send('ana', 'ana_kid', { kind: 'sticker', sticker: 'meet me at 5' }))
    await assertFails(send('ana', 'ana_kid', { kind: 'sticker', sticker: 'happy', text: 'what is your address' }))
    await assertFails(send('ana', 'ana_kid', { kind: 'card', cardId: 'c', text: 'what is your address' }))
    await assertFails(send('ana', 'ana_kid', { kind: 'quick', text: 'Bravo!', sticker: 'call me' }))
    await assertSucceeds(send('ana', 'ana_kid', { kind: 'sticker', sticker: 'in-love' }))
  })
  it('no words slipped in as the time', async () => {
    await assertFails(send('ana', 'ana_kid', { kind: 'quick', text: 'Bravo!', createdAt: 'zz call me on 555' }))
    await assertSucceeds(send('ana', 'ana_kid', { kind: 'quick', text: 'Bravo!' }))
  })
})

describe('already held, kept held', () => {
  it('the server-only records are closed to everyone', async () => {
    await user('ana'); await store.doc('friendState/ana').set({ tries: [] })
    for (const p of ['friendState/ana', 'friendCodes/AAAAAA', 'friendReports/x']) {
      await assertFails(getDoc(doc(as('ana'), p)))
      await assertFails(setDoc(doc(as('ana'), p), { a: 1 }))
    }
  })
  it('nobody forges or answers a request from the app', async () => {
    await store.doc('friendRequests/ana_mia').set({ from: 'ana', to: 'mia' })
    await assertFails(getDoc(doc(as('leo'), 'friendRequests/ana_mia')))
    await assertFails(setDoc(doc(as('leo'), 'friendRequests/mia_leo'), { from: 'mia', to: 'leo' }))
    await assertFails(deleteDoc(doc(as('mia'), 'friendRequests/ana_mia')))
  })
  it('an accept with no request behind it is refused', async () => {
    await user('ana'); await user('mia')
    await expect(F.accept('mia', 'ana')).rejects.toThrow(/gone/)
    await expect(F.accept('mia', '../users/ana')).rejects.toThrow(/Who/)
  })
  it('a non-friend cannot nudge, quest, duet or mark', async () => {
    await user('ana'); await user('mia')
    for (const f of [F.nudge, F.questOptions, F.markQuest]) await expect(f('ana', 'mia')).rejects.toThrow(/not friends/)
    await expect(F.setDuet('ana', 'mia', true)).rejects.toThrow(/not friends/)
    await expect(F.startQuest('ana', 'mia', 'together')).rejects.toThrow(/not friends/)
  })
  it('an under-13 cannot make themselves older', async () => {
    await user('kid', { birthYear: 2017 })
    await assertFails(updateDoc(doc(as('kid'), 'users/kid'), { birthYear: 1990 }))
    await assertFails(deleteDoc(doc(as('kid'), 'users/kid')))
  })
})
