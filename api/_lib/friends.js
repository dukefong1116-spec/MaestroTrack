/**
 * Friends, server side: the only code that makes or ends a friendship,
 * or writes a duet streak's count.
 *
 * Two students are friends while friendships/{pair} exists (pair: both
 * uids sorted, joined by '_'). The security rules check that document for
 * everything a friend may see — cards, prefs, chat, a take sent to them —
 * so making it is guarded here: a real invite code, two students, nobody
 * blocked, limits kept.
 *
 * Duet counts come from verifiedPractice, which the league server writes
 * from timer sessions, so a friend's day cannot be typed in. syncDuets
 * runs at the end of every league sync, the moment those days change.
 *
 * If an account is ever deleted, call removeFriend for each of its
 * friendships first.
 */
import { randomInt } from 'node:crypto'
import { FieldValue } from 'firebase-admin/firestore'
import { db, HttpError } from './admin.js'
import { sendToUser, firstName, clip } from './push.js'
import { sendMail, HELP_EMAIL } from './mail.js'
import { ownPicture } from './league.js'
import { holdDays } from '../../src/lib/streak/engine.js'
import { publicName } from '../../src/lib/league/rules.js'
import {
  pairOf, coveredDays, duetAfter, localDay, addDays, DUET_MAX, FRIENDS_MAX, KEEP_DAYS,
} from '../../src/lib/friends/duet.js'

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const CODE_RE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/
const UID_RE = /^[\w-]{1,128}$/
/** Wrong or right, codes tried per hour by one person. */
const TRIES_PER_HOUR = 10
/** Invite freezes one person can earn in a calendar month. */
const REWARDS_PER_MONTH = 5
/** Nudges arrive from this hour of the friend's day until their quiet hours. */
const NUDGE_FROM = 16
const DEFAULT_QUIET = { from: 21, to: 8 }

const iso = (ms) => new Date(ms).toISOString()
const clampTz = (n) => (Number.isFinite(n) ? Math.max(-840, Math.min(840, Math.round(n))) : 0)

async function data(path) {
  const snap = await db().doc(path).get()
  return snap.exists ? snap.data() : null
}

/** Under 13 — or not saying, which is treated the same. */
export function isKid(user, nowMs = Date.now()) {
  const y = user?.birthYear
  return !Number.isInteger(y) || new Date(nowMs).getUTCFullYear() - y <= 13
}

/** What a friend sees of you. */
function person(uid, user) {
  const p = { name: publicName(user?.displayName) }
  const avatar = ownPicture(user?.avatar, uid)
  if (avatar) p.avatar = avatar
  if (typeof user?.instrument === 'string') p.instrument = user.instrument.slice(0, 40)
  return p
}

function friendOf(pair, uid) {
  const [a, b] = pair.split('_')
  return a === uid ? b : a
}

async function student(uid) {
  const user = await data(`users/${uid}`)
  if (!user) throw new HttpError(404, 'No profile yet.')
  if (user.role !== 'student') throw new HttpError(403, 'Friends are for students.')
  return user
}

/** A teacher can switch friends off for their whole studio. */
async function studioAllows(user) {
  if (!user.teacherId) return true
  return (await data(`users/${user.teacherId}`))?.studioFriendsOff !== true
}

async function friendships(uid) {
  return (await db().collection('friendships').where('members', 'array-contains', uid).get()).docs
}

/** A friend's covered days (10+ timer minutes, or a day their streak holds anyway). */
async function practiceOf(uid, user, tz, nowMs) {
  const today = localDay(nowMs, tz)
  const from = addDays(today, -(KEEP_DAYS + 6))
  const vp = await data(`verifiedPractice/${uid}`)
  const holds = holdDays({ rules: user?.streakRules, frozen: user?.streakFreezesUsed, repaired: user?.streakRepaired, from, to: today })
  return { covered: coveredDays(vp?.days, holds, from, today), today, tz, minutes: vp?.days ?? {} }
}

/* ── codes ─────────────────────────────────────────────────────────── */

/** Your Femata ID: made once, the first time the app asks (right after sign-up). */
export async function myCode(uid) {
  const user = await student(uid)
  if (user.friendCode) return { code: user.friendCode }
  for (let i = 0; i < 8; i++) {
    const code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
    try {
      await db().doc(`friendCodes/${code}`).create({ uid, createdAt: iso(Date.now()) })
    } catch {
      continue // taken
    }
    await db().doc(`users/${uid}`).update({ friendCode: code })
    return { code }
  }
  throw new HttpError(503, 'Try again.')
}

/** Who a code belongs to, for the invite page — first name only. */
export async function codeOwner(raw) {
  const code = String(raw ?? '').toUpperCase()
  if (!CODE_RE.test(code)) return null
  const c = await data(`friendCodes/${code}`)
  if (!c) return null
  const user = await data(`users/${c.uid}`)
  return user ? { uid: c.uid, name: firstName(user.displayName) ?? 'A friend' } : null
}

async function limitTries(uid, nowMs) {
  const ref = db().doc(`friendState/${uid}`)
  await db().runTransaction(async (tx) => {
    const s = (await tx.get(ref)).data() ?? {}
    const tries = (s.tries ?? []).filter((t) => nowMs - t < 3_600_000)
    if (tries.length >= TRIES_PER_HOUR) throw new HttpError(429, 'Too many tries. Wait a bit.')
    tx.set(ref, { tries: [...tries, nowMs] }, { merge: true })
  })
}

/** The person behind a code or ID, checked: both students, nobody blocked, friends allowed. */
async function reach(uid, raw, nowMs, what = 'code') {
  const code = String(raw ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '')
  const wrong = `That ${what} isn’t right.`
  if (!CODE_RE.test(code)) throw new HttpError(400, wrong)
  await limitTries(uid, nowMs)
  const me = await student(uid)
  if (!Number.isInteger(me.birthYear)) throw new HttpError(400, 'Add your birth year first.')
  const c = await data(`friendCodes/${code}`)
  if (!c) throw new HttpError(404, wrong)
  const other = c.uid
  if (other === uid) throw new HttpError(400, `That’s your own ${what}.`)
  const them = await data(`users/${other}`)
  if (!them || them.role !== 'student') throw new HttpError(404, wrong)
  if ((me.blocked ?? []).includes(other) || (them.blocked ?? []).includes(uid)) throw new HttpError(404, wrong)
  if (!(await studioAllows(me)) || !(await studioAllows(them))) throw new HttpError(403, 'Friends are switched off in your studio.')
  return { me, other, them }
}

/** An invite link or its QR: the owner shared it, so you're friends straight away. */
export async function redeem(uid, raw, { tzOffset = 0, nowMs = Date.now() } = {}) {
  const { me, other, them } = await reach(uid, raw, nowMs)
  return befriend(uid, me, other, them, { by: other, kind: 'friend-joined', tzOffset, nowMs })
}

/** Makes the friendship, clears any requests between the two, and tells the other one. */
async function befriend(uid, me, other, them, { by, kind, tzOffset = 0, nowMs = Date.now() }) {
  const pair = pairOf(uid, other)
  await Promise.all([`${uid}_${other}`, `${other}_${uid}`].map((id) => db().doc(`friendRequests/${id}`).delete()))
  const ref = db().doc(`friendships/${pair}`)
  if ((await ref.get()).exists) return { pair, friend: person(other, them), already: true }
  const [mine, theirs] = await Promise.all([friendships(uid), friendships(other)])
  if (mine.length >= FRIENDS_MAX) throw new HttpError(400, `You can have up to ${FRIENDS_MAX} friends.`)
  if (theirs.length >= FRIENDS_MAX) throw new HttpError(400, 'They have all the friends they can have.')

  const members = [uid, other].sort()
  await ref.create({
    members,
    people: { [uid]: person(uid, me), [other]: person(other, them) },
    since: iso(nowMs),
    by, // who invited or asked
    joined: by === uid ? other : uid,
    kid: isKid(me, nowMs) || isKid(them, nowMs),
    days: {},
    tz: { [uid]: clampTz(tzOffset) },
    duet: { on: false, count: 0, best: 0 },
    updatedAt: iso(nowMs),
  }).catch(() => {}) // made a moment ago by the other side: fine
  await syncDuets(uid, { tzOffset, nowMs }).catch((e) => console.error('[friends] sync', e))
  sendToUser(other, kind, { friend: firstName(me.displayName) ?? 'A friend' }, `joined:${pair}`).catch(() => {})
  return { pair, friend: person(other, them) }
}

/* ── requests: adding someone by their ID ─────────────────────────── */

/** Asks to be friends. If they'd already asked you, that's a yes from both. */
export async function request(uid, rawId, { tzOffset = 0, nowMs = Date.now() } = {}) {
  const { me, other, them } = await reach(uid, rawId, nowMs, 'ID')
  if ((await db().doc(`friendships/${pairOf(uid, other)}`).get()).exists) return { friend: person(other, them), already: true }
  if ((await db().doc(`friendRequests/${other}_${uid}`).get()).exists) {
    const r = await befriend(uid, me, other, them, { by: other, kind: 'friend-accepted', tzOffset, nowMs })
    return { ...r, friends: true }
  }
  const sent = await db().collection('friendRequests').where('from', '==', uid).get()
  if (sent.size >= FRIENDS_MAX) throw new HttpError(400, 'You have too many requests waiting.')
  await db().doc(`friendRequests/${uid}_${other}`).set({
    from: uid, to: other, people: { [uid]: person(uid, me), [other]: person(other, them) }, at: iso(nowMs),
  })
  sendToUser(other, 'friend-request', { friend: firstName(me.displayName) ?? 'Someone' }, `request:${uid}:${other}`, nowMs).catch(() => {})
  return { friend: person(other, them), requested: true }
}

/** Yes to a request sent to you. */
export async function accept(uid, from, { tzOffset = 0, nowMs = Date.now() } = {}) {
  if (!UID_RE.test(String(from))) throw new HttpError(400, 'Who?')
  if (!(await db().doc(`friendRequests/${from}_${uid}`).get()).exists) throw new HttpError(404, 'That request has gone.')
  const me = await student(uid)
  if (!Number.isInteger(me.birthYear)) throw new HttpError(400, 'Add your birth year first.')
  const them = await data(`users/${from}`)
  if (!them || them.role !== 'student' || (me.blocked ?? []).includes(from) || (them.blocked ?? []).includes(uid)) {
    await db().doc(`friendRequests/${from}_${uid}`).delete()
    throw new HttpError(404, 'That request has gone.')
  }
  if (!(await studioAllows(me)) || !(await studioAllows(them))) throw new HttpError(403, 'Friends are switched off in your studio.')
  return befriend(uid, me, from, them, { by: from, kind: 'friend-accepted', tzOffset, nowMs })
}

/** No to a request sent to you, quietly: they aren't told. */
export async function ignore(uid, from) {
  if (!UID_RE.test(String(from))) throw new HttpError(400, 'Who?')
  await db().doc(`friendRequests/${from}_${uid}`).delete()
  return { ignored: true }
}

/** Takes back a request you sent. */
export async function cancel(uid, to) {
  if (!UID_RE.test(String(to))) throw new HttpError(400, 'Who?')
  await db().doc(`friendRequests/${uid}_${to}`).delete()
  return { cancelled: true }
}

/* ── ending ────────────────────────────────────────────────────────── */

async function deleteAll(query) {
  for (;;) {
    const snap = await query.limit(400).get()
    if (snap.empty) return
    const batch = db().batch()
    for (const d of snap.docs) batch.delete(d.ref)
    await batch.commit()
    if (snap.size < 400) return
  }
}

/** Ends a friendship: the chat goes, and takes sent either way are unsent. */
export async function removeFriend(uid, friend) {
  if (!UID_RE.test(String(friend))) throw new HttpError(400, 'Who?')
  const pair = pairOf(uid, friend)
  await deleteAll(db().collection(`chats/${pair}/messages`))
  for (const [owner, reader] of [[uid, friend], [friend, uid]]) {
    const snap = await db().collection('recordings').where('sharedWith', 'array-contains', reader).get()
    const batch = db().batch()
    let n = 0
    for (const d of snap.docs) if (d.data().userId === owner) { batch.update(d.ref, { sharedWith: FieldValue.arrayRemove(reader) }); n++ }
    if (n) await batch.commit()
  }
  await db().doc(`friendships/${pair}`).delete()
  return { removed: true }
}

export async function block(uid, friend) {
  await removeFriend(uid, friend)
  await db().doc(`users/${uid}`).update({ blocked: FieldValue.arrayUnion(friend) })
  return { blocked: true }
}

export async function unblock(uid, friend) {
  if (!UID_RE.test(String(friend))) throw new HttpError(400, 'Who?')
  await db().doc(`users/${uid}`).update({ blocked: FieldValue.arrayRemove(friend) })
  return { blocked: false }
}

/* ── duets ─────────────────────────────────────────────────────────── */

async function mustBeFriends(uid, friend) {
  if (!UID_RE.test(String(friend))) throw new HttpError(400, 'Who?')
  const pair = pairOf(uid, friend)
  const f = await data(`friendships/${pair}`)
  if (!f || !f.members.includes(uid)) throw new HttpError(404, 'You’re not friends.')
  return { pair, f }
}

export async function setDuet(uid, friend, on, { tzOffset = 0, nowMs = Date.now() } = {}) {
  const { pair, f } = await mustBeFriends(uid, friend)
  if (Boolean(on) === Boolean(f.duet?.on) && !(on === false && f.duetInvite)) return { on: Boolean(on) }
  // Starting is an invite until the other one says yes (by starting too).
  if (on && f.duetInvite?.by !== friend) {
    if (f.duetInvite?.by === uid) return { on: false, invited: true }
    await db().doc(`friendships/${pair}`).update({ duetInvite: { by: uid, at: iso(nowMs) }, updatedAt: iso(nowMs) })
    const me = await data(`users/${uid}`)
    sendToUser(friend, 'duet-invite', { friend: firstName(me?.displayName) ?? 'Your friend' }, `duet-invite:${pair}:${uid}:${localDay(nowMs, clampTz(tzOffset))}`, nowMs).catch(() => {})
    return { on: false, invited: true }
  }
  if (on) {
    for (const who of [uid, friend]) {
      const running = (await friendships(who)).filter((d) => d.data().duet?.on).length
      if (running >= DUET_MAX) throw new HttpError(400, who === uid ? `You can run ${DUET_MAX} duets at once.` : 'They already have all the duets they can run.')
    }
    await db().doc(`friendships/${pair}`).update({
      duet: { on: true, startedAt: localDay(nowMs, clampTz(tzOffset)), count: 0, best: f.duet?.best ?? 0 },
      duetInvite: FieldValue.delete(),
      updatedAt: iso(nowMs),
    })
    await syncDuets(uid, { tzOffset, nowMs })
  } else {
    await db().doc(`friendships/${pair}`).update({ duet: { on: false, count: 0, best: f.duet?.best ?? 0 }, duetInvite: FieldValue.delete(), updatedAt: iso(nowMs) })
  }
  return { on: Boolean(on) }
}

/** Their local hour now. */
const hourAt = (tz, nowMs) => new Date(nowMs + tz * 60_000).getUTCHours()
const inQuiet = (h, q) => (q.from > q.to ? h >= q.from || h < q.to : h >= q.from && h < q.to)

export async function nudge(uid, friend, { nowMs = Date.now() } = {}) {
  const { pair, f } = await mustBeFriends(uid, friend)
  const prefs = (await data(`friendPrefs/${friend}`)) ?? {}
  if (prefs.nudges === false) return { sent: false, reason: 'off' }
  const tz = clampTz(f.tz?.[friend] ?? 0)
  const hour = hourAt(tz, nowMs)
  const quiet = prefs.quiet && Number.isInteger(prefs.quiet.from) ? prefs.quiet : DEFAULT_QUIET
  if (hour < NUDGE_FROM || inQuiet(hour, quiet)) return { sent: false, reason: 'later' }
  const them = await data(`users/${friend}`)
  const theirs = await practiceOf(friend, them, tz, nowMs)
  if (theirs.covered.includes(theirs.today)) return { sent: false, reason: 'done' }
  const me = await data(`users/${uid}`)
  const count = f.duet?.on ? f.duet.count ?? 0 : 0
  const sent = await sendToUser(
    friend,
    count > 0 ? 'friend-nudge' : 'friend-nudge-new',
    { friend: firstName(me?.displayName) ?? 'Your friend', count },
    `nudge:${pair}:${uid}:${theirs.today}`,
    nowMs,
  )
  // Kept on the friendship too, so the bell shows it even without a push.
  if (sent) await db().doc(`friendships/${pair}`).update({ [`nudged.${uid}`]: iso(nowMs) }).catch(() => {})
  return { sent, reason: sent ? undefined : 'already' }
}

/** Monday of a day's week. */
function mondayOf(day) {
  const dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7
  return addDays(day, -dow)
}

/** This week's goal for two friends: a bit more than they've been doing together. */
export function questGoal(a, b, today) {
  let sum = 0
  for (const m of [a, b]) for (const [d, v] of Object.entries(m ?? {})) if (d >= addDays(today, -14) && d < today) sum += v
  const weekly = Math.round((sum / 2) * 1.1 / 10) * 10
  return Math.max(60, Math.min(600, weekly))
}

export async function startQuest(uid, friend, { tzOffset = 0, nowMs = Date.now() } = {}) {
  const { pair, f } = await mustBeFriends(uid, friend)
  const today = localDay(nowMs, clampTz(tzOffset))
  const week = mondayOf(today)
  if (f.quest?.week === week) return { quest: f.quest }
  const dow = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7
  if (dow > 2) throw new HttpError(400, 'Quests start Monday to Wednesday.')
  const [ma, mb] = await Promise.all([data(`verifiedPractice/${uid}`), data(`verifiedPractice/${friend}`)])
  const quest = { week, goal: questGoal(ma?.days, mb?.days, today), minutes: {}, done: false }
  await db().doc(`friendships/${pair}`).update({ quest, updatedAt: iso(nowMs) })
  await syncDuets(uid, { tzOffset, nowMs })
  return { quest }
}

/* ── the recount ───────────────────────────────────────────────────── */

/**
 * After `uid` practised: every friendship of theirs gets fresh days, a
 * recounted duet, this week's quest minutes and both people's current
 * names and pictures. Milestones and invite rewards happen here too.
 */
export async function syncDuets(uid, { tzOffset = 0, nowMs = Date.now() } = {}) {
  const docs = await friendships(uid)
  if (!docs.length) return
  const tz = clampTz(tzOffset)
  const me = await data(`users/${uid}`)
  const mine = await practiceOf(uid, me, tz, nowMs)
  for (const doc of docs) {
    const f = doc.data()
    const other = friendOf(doc.id, uid)
    const them = await data(`users/${other}`)
    if (!them) continue
    const theirTz = clampTz(f.tz?.[other] ?? tz)
    const theirs = await practiceOf(other, them, theirTz, nowMs)
    const next = duetAfter(f, { [uid]: mine, [other]: theirs })
    next.tz = { ...(f.tz ?? {}), [uid]: tz }
    const update = {
      ...next,
      people: { [uid]: person(uid, me), [other]: person(other, them) },
      kid: isKid(me, nowMs) || isKid(them, nowMs),
    }
    if (f.quest?.week) {
      const sum = (p) => Object.entries(p.minutes).reduce((n, [d, m]) => (d >= f.quest.week && d <= addDays(f.quest.week, 6) ? n + m : n), 0)
      const minutes = { [uid]: sum(mine), [other]: sum(theirs) }
      update.quest = { ...f.quest, minutes, done: f.quest.done || minutes[uid] + minutes[other] >= f.quest.goal }
    }
    const before = JSON.stringify([f.days, f.tz, f.duet, f.people, f.kid, f.quest])
    const after = JSON.stringify([update.days, update.tz, update.duet, update.people, update.kid, update.quest ?? f.quest])
    if (before !== after) await doc.ref.update({ ...update, updatedAt: iso(nowMs) })

    const m = update.duet.milestone ?? 0
    if (update.duet.on && m > (f.duet?.milestone ?? 0)) {
      for (const [to, from] of [[uid, them], [other, me]]) {
        sendToUser(to, 'duet-milestone', { friend: firstName(from?.displayName) ?? 'your friend', count: m }, `duet:${doc.id}:${update.duet.startedAt}:${m}`).catch(() => {})
      }
    }
    if (update.duet.on && update.duet.count >= 1 && !f.rewarded) await reward(doc.ref, f, nowMs)
  }
}

/** An invite that became a real duet: a freeze for each friend, a few a month at most. */
async function reward(ref, f, nowMs) {
  const month = iso(nowMs).slice(0, 7)
  await db().runTransaction(async (tx) => {
    const fresh = (await tx.get(ref)).data()
    if (!fresh || fresh.rewarded) return
    const states = await Promise.all(fresh.members.map((u) => tx.get(db().doc(`friendState/${u}`))))
    tx.update(ref, { rewarded: true })
    fresh.members.forEach((u, i) => {
      const s = states[i].data() ?? {}
      const used = s.rewardMonth === month ? s.rewards ?? 0 : 0
      if (used >= REWARDS_PER_MONTH) return
      tx.set(db().doc(`friendState/${u}`), { rewardMonth: month, rewards: used + 1 }, { merge: true })
      tx.update(db().doc(`users/${u}`), { bonusFreezes: FieldValue.increment(1) })
    })
  })
}

/* ── reports ───────────────────────────────────────────────────────── */

export async function report(uid, friend, reason) {
  if (!UID_RE.test(String(friend))) throw new HttpError(400, 'Who?')
  const pair = pairOf(uid, friend)
  const snap = await db().collection(`chats/${pair}/messages`).orderBy('createdAt', 'desc').limit(20).get()
  const lines = snap.docs.reverse().map((d) => {
    const m = d.data()
    return `${m.createdAt} ${m.from === uid ? 'reporter' : 'reported'}: [${m.kind}] ${m.text ?? m.sticker ?? m.takeId ?? m.cardId ?? ''}`
  })
  const text = [
    `Reporter: ${uid}`,
    `Reported: ${friend}`,
    `Reason: ${clip(reason, 500) || '(none given)'}`,
    '',
    'Last messages:',
    ...(lines.length ? lines : ['(none)']),
  ].join('\n')
  await db().collection('friendReports').add({ by: uid, about: friend, reason: clip(reason, 500), messages: lines, at: iso(Date.now()) })
  if (process.env.FIRESTORE_EMULATOR_HOST) return { reported: true }
  await sendMail({ to: HELP_EMAIL, subject: 'Friend report', text }).catch((e) => console.error('[friends] report mail', e))
  return { reported: true }
}
