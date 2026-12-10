// @ts-nocheck — exercises the plain-JavaScript server code in api/.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

/**
 * The friends server (api/_lib/friends.js), run for real against the
 * Firestore emulator, in its own project so clearing it touches nothing
 * the app uses.
 */

const PROJECT = 'demo-friends-server'
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8085'
process.env.GCLOUD_PROJECT = PROJECT

let F, D, store
const NOW = Date.UTC(2026, 11, 9, 18, 0) // Wednesday, 6 pm UTC

beforeAll(async () => {
  const admin = await import('../../../../api/_lib/admin.js')
  F = await import('../../../../api/_lib/friends.js')
  D = await import('../../friends/duet')
  store = admin.db()
})

beforeEach(async () => {
  await fetch(`http://127.0.0.1:8085/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' })
})

async function user(uid, extra = {}) {
  await store.doc(`users/${uid}`).set({ uid, role: 'student', displayName: `${uid} Tester`, birthYear: 2008, ...extra })
}
const practised = (uid, days) => store.doc(`verifiedPractice/${uid}`).set({ uid, days: Object.fromEntries(days.map((d) => [d, 20])) })
const run = (end, n) => Array.from({ length: n }, (_, i) => D.addDays(end, -(n - 1 - i)))
const fr = async (pair) => (await store.doc(`friendships/${pair}`).get()).data()

async function friends(a, b) {
  const { code } = await F.myCode(a)
  return F.redeem(b, code, { nowMs: NOW })
}

describe('codes and redeeming', () => {
  it('makes one code per student and keeps it', async () => {
    await user('ana')
    const one = await F.myCode('ana')
    expect(one.code).toMatch(/^[2-9A-HJKMNP-Z]{6}$/)
    expect(await F.myCode('ana')).toEqual(one)
  })

  it('refuses teachers, and students with no birth year', async () => {
    await user('t', { role: 'teacher' })
    await expect(F.myCode('t')).rejects.toThrow(/students/)
    await user('ana', { birthYear: null })
    await expect(F.myCode('ana')).rejects.toThrow(/birth year/)
  })

  it('makes a friendship with both people on it', async () => {
    await user('ana', { displayName: 'Ana Lopez' }); await user('mia')
    const out = await friends('ana', 'mia')
    expect(out.pair).toBe('ana_mia')
    const f = await fr('ana_mia')
    expect(f.members).toEqual(['ana', 'mia'])
    expect(f.people.ana.name).toBe('Ana L.')
    expect(f.by).toBe('ana')
    expect(f.kid).toBe(false)
  })

  it('marks a pair with someone under 13', async () => {
    await user('ana'); await user('kid', { birthYear: 2016 })
    await friends('ana', 'kid')
    expect((await fr('ana_kid')).kid).toBe(true)
  })

  it('refuses your own code, a wrong code and a teacher', async () => {
    await user('ana')
    const { code } = await F.myCode('ana')
    await expect(F.redeem('ana', code, { nowMs: NOW })).rejects.toThrow(/own code/)
    await user('mia')
    await expect(F.redeem('mia', 'ZZZZZZ', { nowMs: NOW })).rejects.toThrow(/isn’t right/)
    await user('t', { role: 'teacher' })
    await expect(F.redeem('t', code, { nowMs: NOW })).rejects.toThrow(/students/)
  })

  it('refuses when either has blocked the other', async () => {
    await user('ana', { blocked: ['mia'] }); await user('mia')
    const { code } = await F.myCode('ana')
    await expect(F.redeem('mia', code, { nowMs: NOW })).rejects.toThrow(/isn’t right/)
  })

  it('refuses when a studio has friends switched off', async () => {
    await user('t', { role: 'teacher', studioFriendsOff: true })
    await user('ana'); await user('mia', { teacherId: 't' })
    const { code } = await F.myCode('ana')
    await expect(F.redeem('mia', code, { nowMs: NOW })).rejects.toThrow(/studio/)
  })

  it('limits tries', async () => {
    await user('mia')
    for (let i = 0; i < 10; i++) await F.redeem('mia', 'ZZZZZZ', { nowMs: NOW }).catch(() => {})
    await expect(F.redeem('mia', 'ZZZZZZ', { nowMs: NOW })).rejects.toThrow(/Too many/)
  })

  it('names the code owner by first name only', async () => {
    await user('ana', { displayName: 'Ana Lopez' })
    const { code } = await F.myCode('ana')
    expect(await F.codeOwner(code.toLowerCase())).toEqual({ uid: 'ana', name: 'Ana' })
    expect(await F.codeOwner('nope')).toBeNull()
  })
})

describe('ending a friendship', () => {
  it('removes the chat and unsends takes both ways', async () => {
    await user('ana'); await user('mia'); await user('leo')
    await friends('ana', 'mia')
    await store.doc('chats/ana_mia/messages/m1').set({ from: 'ana', kind: 'text', text: 'hi', createdAt: 'x' })
    await store.doc('recordings/t1').set({ userId: 'ana', sharedWith: ['mia', 'leo'] })
    await store.doc('recordings/t2').set({ userId: 'mia', sharedWith: ['ana'] })
    await F.removeFriend('ana', 'mia')
    expect(await fr('ana_mia')).toBeUndefined()
    expect((await store.collection('chats/ana_mia/messages').get()).size).toBe(0)
    expect((await store.doc('recordings/t1').get()).data().sharedWith).toEqual(['leo'])
    expect((await store.doc('recordings/t2').get()).data().sharedWith).toEqual([])
  })

  it('a block also stops them adding you again', async () => {
    await user('ana'); await user('mia')
    await friends('ana', 'mia')
    await F.block('ana', 'mia')
    const { code } = await F.myCode('ana')
    await expect(F.redeem('mia', code, { nowMs: NOW })).rejects.toThrow(/isn’t right/)
    await F.unblock('ana', 'mia')
    await expect(F.redeem('mia', code, { nowMs: NOW })).resolves.toMatchObject({ pair: 'ana_mia' })
  })
})

describe('duets', () => {
  it('counts days both practised, from the day it started', async () => {
    await user('ana'); await user('mia')
    await friends('ana', 'mia')
    await F.setDuet('ana', 'mia', true, { nowMs: Date.UTC(2026, 11, 5, 9) })
    await practised('ana', run('2026-12-09', 6))
    await practised('mia', run('2026-12-09', 6))
    await F.syncDuets('mia', { nowMs: NOW })
    const f = await fr('ana_mia')
    expect(f.duet).toMatchObject({ on: true, startedAt: '2026-12-05', count: 5, through: '2026-12-09' })
    expect(f.days.ana).toHaveLength(6)
  })

  it('gives each friend one invite freeze at the first duet day', async () => {
    await user('ana'); await user('mia')
    await friends('ana', 'mia')
    await practised('ana', ['2026-12-09']); await practised('mia', ['2026-12-09'])
    await F.setDuet('ana', 'mia', true, { nowMs: NOW })
    await F.syncDuets('ana', { nowMs: NOW })
    expect((await store.doc('users/ana').get()).data().bonusFreezes).toBe(1)
    expect((await store.doc('users/mia').get()).data().bonusFreezes).toBe(1)
    expect((await fr('ana_mia')).rewarded).toBe(true)
  })

  it('limits running duets', async () => {
    await user('ana')
    for (const u of ['b1', 'b2', 'b3', 'b4', 'b5', 'b6']) {
      await user(u); await friends('ana', u)
    }
    for (const u of ['b1', 'b2', 'b3', 'b4', 'b5']) await F.setDuet('ana', u, true, { nowMs: NOW })
    await expect(F.setDuet('ana', 'b6', true, { nowMs: NOW })).rejects.toThrow(/5 duets/)
  })

  it('only between friends', async () => {
    await user('ana'); await user('leo')
    await expect(F.setDuet('ana', 'leo', true, { nowMs: NOW })).rejects.toThrow(/not friends/)
  })
})

describe('nudges', () => {
  it('not before 4 pm their time, nor once they practised', async () => {
    await user('ana'); await user('mia')
    await friends('ana', 'mia')
    expect(await F.nudge('ana', 'mia', { nowMs: Date.UTC(2026, 11, 9, 10) })).toMatchObject({ sent: false, reason: 'later' })
    await practised('mia', ['2026-12-09'])
    expect(await F.nudge('ana', 'mia', { nowMs: NOW })).toMatchObject({ sent: false, reason: 'done' })
  })

  it('respects their switch', async () => {
    await user('ana'); await user('mia')
    await friends('ana', 'mia')
    await store.doc('friendPrefs/mia').set({ nudges: false })
    expect(await F.nudge('ana', 'mia', { nowMs: NOW })).toMatchObject({ sent: false, reason: 'off' })
  })
})

describe('quests', () => {
  it('sets a goal and adds up the week', async () => {
    await user('ana'); await user('mia')
    await friends('ana', 'mia')
    await practised('ana', ['2026-12-07', '2026-12-08'])
    await practised('mia', ['2026-12-08'])
    const mon = Date.UTC(2026, 11, 7, 12)
    const { quest } = await F.startQuest('ana', 'mia', { nowMs: mon })
    expect(quest.week).toBe('2026-12-07')
    expect(quest.goal).toBeGreaterThanOrEqual(60)
    await F.syncDuets('ana', { nowMs: NOW })
    expect((await fr('ana_mia')).quest.minutes).toEqual({ ana: 40, mia: 20 })
  })

  it('only starts early in the week', async () => {
    await user('ana'); await user('mia')
    await friends('ana', 'mia')
    await expect(F.startQuest('ana', 'mia', { nowMs: Date.UTC(2026, 11, 11, 12) })).rejects.toThrow(/Monday/)
  })
})
