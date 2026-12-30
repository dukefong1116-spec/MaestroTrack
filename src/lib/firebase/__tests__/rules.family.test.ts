// @ts-nocheck — exercises the plain-JavaScript server code in api/.
import { readFileSync } from 'node:fs'
import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, updateDoc, deleteField } from 'firebase/firestore'

/** Under-13s: the parent's yes, what a child's account can't do, the parent page and the 13th birthday. */
const PROJECT = 'demo-maestrotrack-family'
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8085'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
process.env.FIREBASE_STORAGE_EMULATOR_HOST = '127.0.0.1:9199'
process.env.GCLOUD_PROJECT = PROJECT
process.env.VITE_FIREBASE_STORAGE_BUCKET = `${PROJECT}.appspot.com`
const NOW = Date.UTC(2026, 11, 26, 20, 0)
const DAY = 86_400_000
const SITE = 'http://localhost'
const at = (nowMs = NOW) => ({ ip: '1.1.1.1', site: SITE, nowMs })
const tail = (url) => url.split('=').pop()
let F, L, Fr, store, auth, env

beforeAll(async () => {
  const admin = await import('../../../../api/_lib/admin.js')
  F = await import('../../../../api/_lib/family.js')
  L = await import('../../../../api/_lib/league.js')
  Fr = await import('../../../../api/_lib/friends.js')
  store = admin.db(); auth = admin.adminAuth()
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 },
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
  })
})
afterAll(() => env?.cleanup())
beforeEach(async () => {
  await env.clearFirestore()
  const { users } = await auth.listUsers()
  if (users.length) await auth.deleteUsers(users.map((u) => u.uid))
})

const as = (u, token) => env.authenticatedContext(u, token).firestore()
const has = async (p) => (await store.doc(p).get()).exists
const user = (uid, extra = {}) => store.doc(`users/${uid}`).set({ uid, role: 'student', displayName: `${uid} Tester`, birthYear: 2008, ...extra })
const PW = `emulator-${Math.random().toString(36).slice(2)}`
const FIELDS = { minutes: 75, dateLabel: 'Sunday, 2 November', streakDays: 9 }
const ANSWERS = { instrument: 'violin', instruments: ['Violin'], experienceLevel: 'beginner', weeklyGoalMinutes: 210, dailyGoalMinutes: 30, practiceDaysPerWeek: 4 }

/** A child, asked and approved; returns their uid and the device token. */
async function child({ birthday = '2015-03-04', email = 'pat@example.com', id = 'mia_plays', nowMs = NOW } = {}) {
  const { token, devLink } = await F.ask({ birthday, email }, at(nowMs))
  await F.approve({ approve: tail(devLink), adult: true }, { nowMs })
  await F.create({ token, id, password: PW, name: 'Mia', answers: ANSWERS }, at(nowMs))
  return (await store.doc(`friendCodes/${id.toUpperCase()}`).get()).data().uid
}
async function parent(email = 'pat@example.com', nowMs = NOW) {
  return tail((await F.link({ email }, at(nowMs))).devLink)
}

describe('asking a parent', () => {
  it('nothing about the child before the yes but a birthday', async () => {
    const { token } = await F.ask({ birthday: '2015-03-04', email: ' Pat@Example.com ' }, at())
    const all = (await store.collection('childRequests').get()).docs
    expect(all).toHaveLength(1)
    expect(Object.keys(all[0].data()).sort()).toEqual(['approve', 'birthday', 'createdAt', 'parentEmail', 'status'])
    // Neither secret is kept as itself.
    expect(all[0].id).not.toBe(token)
    expect(await F.status({ token })).toEqual({ status: 'waiting' })
    await expect(F.create({ token, id: 'mia_plays', password: PW, name: 'Mia', answers: ANSWERS }, at())).rejects.toThrow(/hasn’t said yes/)
    expect((await auth.listUsers()).users).toHaveLength(0)
  })
  it('opening the link approves nothing; the box must be ticked', async () => {
    const { token, devLink } = await F.ask({ birthday: '2015-03-04', email: 'pat@example.com' }, at())
    const a = tail(devLink)
    expect(await F.peek({ approve: a }, { nowMs: NOW })).toEqual({ status: 'waiting', age: 11 })
    await expect(F.approve({ approve: a })).rejects.toThrow(/Tick/)
    expect((await F.status({ token })).status).toBe('waiting')
    await F.approve({ approve: a, adult: true })
    expect((await F.status({ token })).status).toBe('approved')
  })
  it('the child’s own token can’t approve, and a wrong one finds nothing', async () => {
    const { token } = await F.ask({ birthday: '2015-03-04', email: 'pat@example.com' }, at())
    await expect(F.approve({ approve: token, adult: true })).rejects.toThrow(/expired/)
    expect((await F.status({ token: 'guess' })).status).toBe('gone')
  })
  it('a new email stops the old link; no deletes everything', async () => {
    const { token, devLink } = await F.ask({ birthday: '2015-03-04', email: 'typo@example.com' }, at())
    const again = await F.resend({ token, email: 'pat@example.com' }, at(NOW + 1000))
    await expect(F.peek({ approve: tail(devLink) })).rejects.toThrow(/expired/)
    await F.decline({ approve: tail(again.devLink) })
    expect((await F.status({ token })).status).toBe('gone')
    expect((await store.collection('childRequests').get()).empty).toBe(true)
  })
  it('13 or over is not asked, nor a made-up birthday or address', async () => {
    for (const birthday of ['2013-12-26', '1990-01-01', '2015-02-30', '2030-01-01', '', undefined]) await expect(F.ask({ birthday, email: 'pat@example.com' }, at()), String(birthday)).rejects.toThrow(/birthday/)
    for (const email of ['nope', 'x@child.femataus.com', '']) await expect(F.ask({ birthday: '2015-03-04', email }, at())).rejects.toThrow(/address/)
  })
  it('can’t be used to flood an inbox', async () => {
    for (let i = 0; i < 4; i++) await F.ask({ birthday: '2015-03-04', email: 'pat@example.com' }, { ...at(), ip: `2.2.2.${i}` })
    await expect(F.ask({ birthday: '2015-03-04', email: 'pat@example.com' }, { ...at(), ip: '3.3.3.3' })).rejects.toThrow(/lot of emails/)
  })
})

describe('the account', () => {
  it('made once, signed in by ID, with the parent kept apart from the profile', async () => {
    const uid = await child()
    const p = (await store.doc(`users/${uid}`).get()).data()
    expect(p).toMatchObject({ role: 'student', child: 'approved', turns13: '2028-03-04', friendCode: 'mia_plays', displayName: 'Mia', email: '' })
    expect(JSON.stringify(p)).not.toMatch(/pat@|2015/)
    expect((await auth.getUser(uid)).email).toBe('mia_plays@child.femataus.com')
    expect((await store.collection('childRequests').get()).empty).toBe(true)
  })
  it('two taps make one account; a taken ID keeps the approval', async () => {
    await user('leo'); await store.doc('friendCodes/LEO1').set({ uid: 'leo', chosen: true })
    const { token, devLink } = await F.ask({ birthday: '2015-03-04', email: 'pat@example.com' }, at())
    await F.approve({ approve: tail(devLink), adult: true })
    const go = (id) => F.create({ token, id, password: PW, name: 'Mia', answers: ANSWERS }, at())
    await expect(go('Leo1')).rejects.toThrow(/taken/)
    await expect(F.create({ token, id: 'mia_one', password: 'short', name: 'Mia' })).rejects.toThrow(/password/)
    const two = await Promise.allSettled([go('mia_one'), go('mia_two')])
    expect(two.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect((await auth.listUsers()).users).toHaveLength(1)
  }, 30_000)
  it('an ID someone squatted on in Firebase is refused, and nothing is left behind', async () => {
    await auth.createUser({ email: 'mia_plays@child.femataus.com', password: PW })
    const { token, devLink } = await F.ask({ birthday: '2015-03-04', email: 'pat@example.com' }, at())
    await F.approve({ approve: tail(devLink), adult: true })
    await expect(F.create({ token, id: 'mia_plays', password: PW, name: 'Mia' })).rejects.toThrow(/taken/)
    expect(await has('friendCodes/MIA_PLAYS')).toBe(false)
    expect((await store.collection('users').get()).empty).toBe(true)
    expect((await F.status({ token })).status).toBe('approved')
  })
})

describe('what a child’s account can’t do', () => {
  it('lift its own limits', async () => {
    const uid = await child()
    const me = doc(as(uid), `users/${uid}`)
    await assertSucceeds(updateDoc(me, { displayName: 'Mia B' }))
    for (const change of [{ child: deleteField() }, { child: null }, { child: 'x' }, { turns13: '2020-01-01' }, { turned13At: 'x' }, { role: 'teacher' }]) await assertFails(updateDoc(me, change))
  })
  it('be made by the app itself', async () => {
    const base = { role: 'student', displayName: 'Mia', email: '' }
    await assertFails(setDoc(doc(as('n1'), 'users/n1'), { ...base, child: 'approved' }))
    await assertFails(setDoc(doc(as('n1'), 'users/n1'), { ...base, birthYear: 2015 }))
    await assertFails(setDoc(doc(as('n1', { email: 'mia@child.femataus.com' }), 'users/n1'), base))
    await assertSucceeds(setDoc(doc(as('n1', { email: 'mia@example.com' }), 'users/n1'), { ...base, birthYear: 2010 }))
    await assertSucceeds(setDoc(doc(as('n2', { email: 'mia@example.com' }), 'users/n2'), base))
    await assertFails(updateDoc(doc(as('n2'), 'users/n2'), { birthYear: 2015 }))
  })
  it('join a teacher, or be taken in by one', async () => {
    const uid = await child()
    await store.doc('users/t').set({ role: 'teacher', displayName: 'T' })
    await store.doc(`studioRequests/${uid}_t`).set({ studentId: uid, teacherId: 't', status: 'pending' })
    await assertFails(updateDoc(doc(as('t'), `users/${uid}`), { teacherId: 't', studioName: 'S', teacherName: 'T' }))
    // The same request, for someone over 13, is fine.
    await user('sam'); await store.doc('studioRequests/sam_t').set({ studentId: 'sam', teacherId: 't', status: 'pending' })
    await assertSucceeds(updateDoc(doc(as('t'), 'users/sam'), { teacherId: 't', studioName: 'S', teacherName: 'T' }))
  })
  it('publish a link (its picture: rules.storage.test)', async () => {
    const uid = await child(); await user('sam')
    const share = (ownerId) => ({ ownerId, kind: 'streak', createdAt: '2026-12-26T00:00:00.000Z', fields: FIELDS })
    await assertSucceeds(setDoc(doc(as('sam'), 'shares/samsamsamsamsamsamsams'), share('sam')))
    await assertFails(setDoc(doc(as(uid), 'shares/abcdefghijklmnopqrstuv'), share(uid)))
  })
  it('have friends, be found, or be in the league', async () => {
    const uid = await child(); await user('sam')
    await expect(Fr.myCode(uid)).rejects.toThrow(/turn 13/)
    await expect(Fr.request(uid, 'whoever', { nowMs: NOW })).rejects.toThrow(/turn 13/)
    await expect(Fr.request('sam', 'mia_plays', { nowMs: NOW })).rejects.toThrow(/isn’t right/)
    await store.doc(`friendRequests/${uid}_sam`).set({ from: uid, to: 'sam' })
    await expect(Fr.accept('sam', uid, { nowMs: NOW })).rejects.toThrow(/gone/)
    expect(await L.syncLeague(uid, { nowMs: NOW })).toMatchObject({ optedOut: true, roomId: null })
    expect(await has(`leagueCards/${uid}`)).toBe(false)
  })
  it('have its records read by anyone signed in or not', async () => {
    const uid = await child()
    const acct = (d) => getDoc(doc(d, `childAccounts/${uid}`))
    for (const d of [as(uid), as('sam'), env.unauthenticatedContext().firestore()]) await assertFails(acct(d))
    await assertFails(getDoc(doc(as('sam'), `users/${uid}`)))
  })
})

describe('the parent page', () => {
  it('only from a live link, only their own children', async () => {
    const uid = await child()
    const other = await child({ email: 'kim@example.com', id: 'leo_plays' })
    const link = await parent()
    const { kids } = await F.kids({ link }, { nowMs: NOW })
    expect(kids.map((k) => k.uid)).toEqual([uid])
    for (const f of [F.everything, F.stop, F.resume, F.remove]) await expect(f({ link, uid: other }, { nowMs: NOW })).rejects.toThrow(/Which child/)
    await expect(F.password({ link, uid: other, password: PW }, { nowMs: NOW })).rejects.toThrow(/Which child/)
    await expect(F.take({ link, uid: other, id: 'x' }, { nowMs: NOW })).rejects.toThrow(/Which child/)
    await expect(F.kids({ link }, { nowMs: NOW + 3_700_000 })).rejects.toThrow(/expired/)
    await expect(F.kids({ link: 'guess' }, { nowMs: NOW })).rejects.toThrow(/expired/)
  })
  it('doesn’t say whether an email is known', async () => {
    const r = await F.link({ email: 'nobody@example.com' }, at())
    expect(r).toEqual({ sent: true })
  })
  it('stop: signed out and frozen; resume; gone after 30 days', async () => {
    const uid = await child()
    const link = await parent()
    await F.stop({ link, uid }, { nowMs: NOW })
    expect((await auth.getUser(uid)).disabled).toBe(true)
    expect((await store.doc(`users/${uid}`).get()).data().child).toBe('stopped')
    await F.resume({ link, uid }, { nowMs: NOW })
    expect((await auth.getUser(uid)).disabled).toBe(false)
    await F.daily({ site: SITE, nowMs: NOW + 31 * DAY })
    expect(await has(`users/${uid}`)).toBe(true)
    const again = await parent()
    await F.stop({ link: again, uid }, { nowMs: NOW })
    await F.daily({ site: SITE, nowMs: NOW + 29 * DAY })
    expect(await has(`users/${uid}`)).toBe(true)
    await F.daily({ site: SITE, nowMs: NOW + 31 * DAY })
    expect(await has(`users/${uid}`)).toBe(false)
  }, 30_000)
  it('delete leaves nothing, and touches nobody else', async () => {
    const uid = await child(); await user('sam')
    for (const who of [uid, 'sam']) {
      for (const c of ['practiceSessions', 'pieces', 'performances', 'recordings']) await store.collection(c).add({ userId: who, date: '2026-12-01', durationMinutes: 20, title: 'x' })
      for (const c of ['practicePlans', 'practiceSummary', 'verifiedPractice', 'studioStats', 'pushState', 'friendPrefs']) await store.doc(`${c}/${who}`).set({ uid: who })
      await store.collection('pushDevices').add({ uid: who, token: who })
      await store.doc(`friendCards/${who}/cards/1`).set({ owner: who })
      await F.bucket().file(`recordings/${who}/1/a.webm`).save('x')
      await F.bucket().file(`avatars/${who}/profile`).save('x')
    }
    const link = await parent()
    const all = await F.everything({ link, uid }, { nowMs: NOW })
    expect(all.practiceSessions).toHaveLength(1)
    const { kids } = await F.kids({ link }, { nowMs: NOW })
    expect(kids[0]).toMatchObject({ name: 'Mia', id: 'mia_plays', sessions: 1, minutes: 20 })
    expect(kids[0].recordings).toHaveLength(1)

    await F.remove({ link, uid }, { nowMs: NOW })
    await expect(auth.getUser(uid)).rejects.toThrow()
    const left = []
    for (const col of await store.listCollections()) for (const d of await col.listDocuments()) {
      const v = (await d.get()).data()
      if (d.id === uid || JSON.stringify(v ?? {}).includes(uid)) left.push(d.path)
    }
    expect(left).toEqual([`childAccounts/${uid}`])
    expect(Object.keys((await store.doc(`childAccounts/${uid}`).get()).data())).toEqual(['deletedAt'])
    const files = (await F.bucket().getFiles())[0].map((f) => f.name)
    expect(files.filter((f) => f.includes(uid))).toEqual([])
    expect(files.filter((f) => f.includes('sam'))).toHaveLength(2)
    expect((await store.collection('practiceSessions').where('userId', '==', 'sam').get()).size).toBe(1)
    expect(await has('users/sam')).toBe(true)
    // The ID is free again, and the last trace goes the next day.
    expect(await has('friendCodes/MIA_PLAYS')).toBe(false)
    await store.collection('practiceSessions').add({ userId: uid, date: '2026-12-26' }) // a phone still signed in
    await F.daily({ site: SITE, nowMs: NOW + DAY })
    expect(await has(`childAccounts/${uid}`)).toBe(false)
    expect((await store.collection('practiceSessions').where('userId', '==', uid).get()).empty).toBe(true)
  }, 60_000)
})

describe('deleting your own account (Edit profile)', () => {
  const leftOf = async (uid) => {
    const left = []
    for (const col of await store.listCollections()) for (const d of await col.listDocuments()) {
      const v = (await d.get()).data()
      if (d.id === uid || d.id.includes(uid) || JSON.stringify(v ?? {}).includes(uid)) left.push(d.path)
    }
    return left
  }
  async function account(uid, extra) {
    await auth.createUser({ uid, email: `${uid}@example.com`, password: PW })
    await user(uid, extra)
  }

  it('a student: friends, chats, teacher records and files go; the friend and the teacher stay', async () => {
    await account('ana'); await account('ben'); await account('tia', { role: 'teacher' })
    await store.doc('users/ana').update({ teacherId: 'tia', studioName: 'Tia Studio' })
    await store.doc('friendships/ana_ben').set({ members: ['ana', 'ben'] })
    await store.doc('chats/ana_ben/messages/1').set({ from: 'ana', text: 'hi' })
    await store.doc('chats/ana_ben/messages/2').set({ from: 'ben', text: 'hey' })
    await store.collection('recordings').add({ userId: 'ben', sharedWith: ['ana'], storagePath: 'recordings/ben/1/a.webm' })
    await store.doc('friendRequests/ben_ana').set({ from: 'ben', to: 'ana' })
    await store.collection('practiceSessions').add({ userId: 'ana', durationMinutes: 20 })
    await store.collection('assignments').add({ teacherId: 'tia', studentId: 'ana', title: 'Scales' })
    await store.collection('messages').add({ teacherId: 'tia', studentId: 'ana', text: 'Great job' })
    await store.collection('lessonNotes').add({ teacherId: 'tia', studentUid: 'ana', text: 'Bow hold' })
    await store.doc('studioStudents/r1').set({ teacherId: 'tia', uid: 'ana', name: 'Ana' })
    await store.collection('assignments').add({ teacherId: 'tia', studentId: 'zoe', title: 'Other student' })
    await F.bucket().file('recordings/ana/1/a.webm').save('x')
    await F.bucket().file('chats/ana_ben/1.jpg').save('x')

    expect(await F.deleteSelf('ana')).toEqual({ deleted: true })
    await expect(auth.getUser('ana')).rejects.toThrow()
    expect(await leftOf('ana')).toEqual([])
    const files = (await F.bucket().getFiles())[0].map((f) => f.name)
    expect(files.filter((f) => f.includes('ana'))).toEqual([])
    // Others keep what is theirs: the friend, their recording (unshared), the teacher, the roster line, the other student's work.
    expect(await has('users/ben')).toBe(true)
    expect(await has('users/tia')).toBe(true)
    expect((await store.collection('recordings').where('userId', '==', 'ben').get()).docs[0].data().sharedWith).toEqual([])
    expect((await store.doc('studioStudents/r1').get()).data()).toEqual({ teacherId: 'tia', name: 'Ana' })
    expect((await store.collection('assignments').where('studentId', '==', 'zoe').get()).size).toBe(1)
    // Twice is fine (a retry after a dropped connection).
    expect(await F.deleteSelf('ana')).toEqual({ deleted: true })
  }, 60_000)

  it('a teacher: the studio goes, students are let go and keep their accounts', async () => {
    await account('tia', { role: 'teacher' }); await account('ana', { teacherId: 'tia', studioName: 'Tia Studio', teacherName: 'Tia' })
    await store.collection('practiceSessions').add({ userId: 'ana', teacherId: 'tia', durationMinutes: 30 })
    for (const c of ['invoices', 'studioLessons', 'announcements', 'teacherNotes', 'studioStudents', 'inviteCodes']) await store.collection(c).add({ teacherId: 'tia', studentId: 'ana' })
    await store.doc('studioSettings/tia').set({ teacherId: 'tia' })
    await store.collection('invoices').add({ teacherId: 'tom', studentId: 'x' })

    await F.deleteSelf('tia')
    await expect(auth.getUser('tia')).rejects.toThrow()
    const ana = (await store.doc('users/ana').get()).data()
    expect(ana).toMatchObject({ teacherId: null, studioName: '', teacherName: '' })
    expect(await has('users/ana')).toBe(true)
    await auth.getUser('ana')
    // Only the student's own session still names the old teacher, and no rule lets anyone read it by that.
    expect(await leftOf('tia')).toEqual([(await store.collection('practiceSessions').where('userId', '==', 'ana').get()).docs[0].ref.path])
    expect((await store.collection('invoices').where('teacherId', '==', 'tom').get()).size).toBe(1)
  }, 60_000)

  it('an under-13 account is the parent’s to delete', async () => {
    const uid = await child()
    await expect(F.deleteSelf(uid)).rejects.toThrow(/parent/)
    await auth.getUser(uid)
  }, 30_000)
})

describe('turning 13', () => {
  it('not a day early, and then everything opens and the parent’s email goes', async () => {
    const uid = await child({ birthday: '2013-12-28' })
    expect(await F.birthday(uid, { nowMs: NOW })).toEqual({ turned: false })
    // Already the 28th in New York, still the 27th in Hawaii.
    expect(await F.birthday(uid, { nowMs: Date.UTC(2026, 11, 28, 6) })).toEqual({ turned: false })
    const then = Date.UTC(2026, 11, 28, 16)
    expect(await F.birthday(uid, { nowMs: then })).toEqual({ turned: true })
    const p = (await store.doc(`users/${uid}`).get()).data()
    expect(p.child).toBeUndefined()
    expect(p).toMatchObject({ birthYear: 2013, turned13At: new Date(then).toISOString() })
    expect(await has(`childAccounts/${uid}`)).toBe(false)
    expect(await Fr.myCode(uid)).toMatchObject({ code: 'mia_plays', chosen: true })
    expect(await F.birthday(uid, { nowMs: then })).toEqual({ turned: false })
    expect(Fr.isKid(p, then)).toBe(false)
  })
  it('happens by itself too, but not for one a parent stopped', async () => {
    const a = await child({ birthday: '2013-12-28' })
    const b = await child({ birthday: '2013-12-28', email: 'kim@example.com', id: 'leo_plays' })
    await F.stop({ link: await parent('kim@example.com'), uid: b }, { nowMs: NOW })
    await F.daily({ site: SITE, nowMs: NOW + 3 * DAY })
    expect((await store.doc(`users/${a}`).get()).data().child).toBeUndefined()
    expect((await store.doc(`users/${b}`).get()).data().child).toBe('stopped')
  })
  it('their own email, only with a code sent to it, only once 13', async () => {
    const { createHash } = await import('node:crypto')
    const sha = (s) => createHash('sha256').update(s).digest('hex')
    const uid = await child({ birthday: '2013-12-28' })
    await store.doc(`emailCodes/e_${sha('mia@example.com')}`).set({ ticket: sha('good'), ticketExpires: Date.now() + 1e9 })
    await expect(F.addEmail(uid, { email: 'mia@example.com', ticket: 'good' })).rejects.toThrow(/Nothing/)
    await F.birthday(uid, { nowMs: NOW + 3 * DAY })
    await expect(F.addEmail(uid, { email: 'mia@example.com', ticket: 'bad' })).rejects.toThrow(/again/)
    await F.addEmail(uid, { email: 'mia@example.com', ticket: 'good' })
    expect((await auth.getUser(uid)).email).toBe('mia@example.com')
  })
})

describe('the parent hears when the account is made', () => {
  it('with a link to that child, for an hour, and only theirs', async () => {
    await child({ email: 'kim@example.com', id: 'leo_plays' })
    const { token, devLink } = await F.ask({ birthday: '2015-03-04', email: 'pat@example.com' }, at())
    await F.approve({ approve: tail(devLink), adult: true }, { nowMs: NOW })
    const made = await F.create({ token, id: 'mia_plays', password: PW, name: 'Mia', answers: ANSWERS }, at())
    const { kids } = await F.kids({ link: tail(made.devLink) }, { nowMs: NOW + 3_500_000 })
    expect(kids.map((k: { id: string }) => k.id)).toEqual(['mia_plays'])
    await expect(F.kids({ link: tail(made.devLink) }, { nowMs: NOW + 3_700_000 })).rejects.toThrow(/expired/)
  })
})

describe('the daily run', () => {
  it('drops requests nobody answered after 14 days, keeps newer ones', async () => {
    const old = await F.ask({ birthday: '2015-03-04', email: 'pat@example.com' }, at(NOW - 15 * DAY))
    const fresh = await F.ask({ birthday: '2015-03-04', email: 'kim@example.com' }, at(NOW - 13 * DAY))
    await F.daily({ site: SITE, nowMs: NOW })
    expect((await F.status(old)).status).toBe('gone')
    expect((await F.status(fresh)).status).toBe('waiting')
  })
  it('sends the second email once', async () => {
    const uid = await child()
    const wants = async () => (await store.doc(`childAccounts/${uid}`).get()).data().confirmAfter
    await F.daily({ site: SITE, nowMs: NOW + 3_600_000 })
    expect(await wants()).toBeDefined()
    await F.daily({ site: SITE, nowMs: NOW + DAY })
    expect(await wants()).toBeUndefined()
  })
  it('leaves everyone else alone', async () => {
    await user('sam'); await user('old', { birthYear: null }); await user('young', { birthYear: 2017 })
    const before = JSON.stringify((await store.collection('users').get()).docs.map((d) => d.data()))
    await F.daily({ site: SITE, nowMs: NOW + 400 * DAY })
    expect(JSON.stringify((await store.collection('users').get()).docs.map((d) => d.data()))).toBe(before)
  })
})

describe('accounts from before', () => {
  it('count as 13 or over: no birth year needed for friends', async () => {
    await user('ana', { birthYear: null }); await user('mia')
    const { invite } = await Fr.myCode('mia')
    const r = await Fr.redeem('ana', invite, { nowMs: NOW })
    expect(r.pair).toBeTruthy()
    expect((await store.doc(`friendships/${r.pair}`).get()).data().kid).toBe(false)
  })
})
