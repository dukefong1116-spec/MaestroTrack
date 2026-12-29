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
import { bucket } from './family.js'
import { creditedSessions } from './ticket.js'
import { holdDays } from '../../src/lib/streak/engine.js'
import { publicName } from '../../src/lib/league/rules.js'
import {
  pairOf, coveredDays, duetAfter, localDay, addDays, DUET_MAX, FRIENDS_MAX, KEEP_DAYS,
} from '../../src/lib/friends/duet.js'
import {
  QUESTS, REWARD, QUEST_DAYS, QUESTS_MAX, QUEST_FREEZES_PER_MONTH, FRESH_DAYS, SWAP_HOURS,
  eligible, weeklyDraw, questGoals, questProgress, questOf, questText, mondayOf,
} from '../../src/lib/friends/quests.js'
import { cleanId, idProblem } from '../../src/lib/friends/ids.js'

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
/** The secret in an invite link: long, so it can't be guessed, and not the ID. */
const INVITE_RE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{12}$/
/** Reports one person can send a day; each one is an email to a person. */
const REPORTS_PER_DAY = 5
const UID_RE = /^[\w-]{1,128}$/
const isUid = (x) => typeof x === 'string' && UID_RE.test(x)
/** Wrong or right, codes tried per hour by one person. */
const TRIES_PER_HOUR = 10
/** Invite freezes one person can earn in a calendar month. */
const REWARDS_PER_MONTH = 5
/** Nudges: to one friend a day (their day), hours apart, and to everyone a day (yours). */
const NUDGES_PER_FRIEND = 2
const NUDGE_GAP_MS = 3 * 3_600_000
const NUDGES_PER_DAY = 6
const DEFAULT_QUIET = { from: 21, to: 8 }

const iso = (ms) => new Date(ms).toISOString()
const clampTz = (n) => (Number.isFinite(n) ? Math.max(-840, Math.min(840, Math.round(n))) : 0)

async function data(path) {
  const snap = await db().doc(path).get()
  return snap.exists ? snap.data() : null
}

/**
 * Gave a birth year under 13, before sign-up asked parents: chats with
 * stickers and quick replies. No year means an account from before it was
 * asked, which counts as 13 or over. (An under-13 account made since has
 * no friends at all: see student.)
 */
export function isKid(user, nowMs = Date.now()) {
  const y = user?.birthYear
  return Number.isInteger(y) && new Date(nowMs).getUTCFullYear() - y < 13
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
  if (user.child) throw new HttpError(403, 'Friends open up when you turn 13.')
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

/** A new random code of `length` in `col`, this person's. */
async function newCode(col, uid, length) {
  for (let i = 0; i < 8; i++) {
    const code = Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
    try {
      await db().doc(`${col}/${code}`).create({ uid, createdAt: iso(Date.now()) })
      return code
    } catch { /* taken */ }
  }
  throw new HttpError(503, 'Try again.')
}

/**
 * Your Femata ID and your invite. They are different on purpose: an ID
 * gets read out, guessed and passed around, so it only lets someone ask;
 * the invite (your link and QR) makes you friends straight away, so it is
 * long, random, and kept where only the server reads (friendInvites,
 * friendState). An ID not chosen yet is a random one, and can be chosen
 * once (chooseId).
 */
export async function myCode(uid) {
  const user = await student(uid)
  let code = user.friendCode
  if (!code) {
    const made = await newCode('friendCodes', uid, 6)
    code = await db().runTransaction(async (tx) => {
      const now = (await tx.get(db().doc(`users/${uid}`))).data()?.friendCode
      if (now) tx.delete(db().doc(`friendCodes/${made}`))
      else tx.update(db().doc(`users/${uid}`), { friendCode: made })
      return now ?? made
    })
  }
  let invite = (await data(`friendState/${uid}`))?.invite
  if (!invite) {
    invite = await newCode('friendInvites', uid, 12)
    await db().doc(`friendState/${uid}`).set({ invite }, { merge: true })
  }
  return { code, invite, chosen: (await data(`friendCodes/${code.toUpperCase()}`))?.chosen === true }
}

/** Picks your Femata ID: once, then it's yours for good. */
export async function chooseId(uid, raw, { nowMs = Date.now() } = {}) {
  const id = cleanId(raw)
  const problem = idProblem(id)
  if (problem) throw new HttpError(400, problem)
  await student(uid)
  await limitTries(uid, nowMs, 'idTries', 30)
  const key = id.toUpperCase()
  await db().runTransaction(async (tx) => {
    const userRef = db().doc(`users/${uid}`)
    const ref = db().doc(`friendCodes/${key}`)
    const old = (await tx.get(userRef)).data()?.friendCode?.toUpperCase()
    const taken = (await tx.get(ref)).data()
    const oldRef = old ? db().doc(`friendCodes/${old}`) : null
    if (oldRef && (await tx.get(oldRef)).data()?.chosen) throw new HttpError(403, 'Your Femata ID is already set.')
    if (taken && taken.uid !== uid) throw new HttpError(409, 'That one is taken. Try another.')
    if (oldRef && old !== key) tx.delete(oldRef)
    tx.set(ref, { uid, chosen: true, createdAt: iso(nowMs) })
    tx.update(userRef, { friendCode: id })
  })
  return { code: id }
}

/** Whose invite this is, for the link's page — first name only, and never from an ID. */
export async function codeOwner(raw) {
  const code = String(raw ?? '').toUpperCase()
  if (!INVITE_RE.test(code)) return null
  const c = await data(`friendInvites/${code}`)
  if (!c) return null
  const user = await data(`users/${c.uid}`)
  return user ? { uid: c.uid, name: firstName(user.displayName) ?? 'A friend' } : null
}

async function limitTries(uid, nowMs, field = 'tries', max = TRIES_PER_HOUR) {
  const ref = db().doc(`friendState/${uid}`)
  await db().runTransaction(async (tx) => {
    const s = (await tx.get(ref)).data() ?? {}
    const tries = (s[field] ?? []).filter((t) => nowMs - t < 3_600_000)
    if (tries.length >= max) throw new HttpError(429, 'Too many tries. Wait a bit.')
    tx.set(ref, { [field]: [...tries, nowMs] }, { merge: true })
  })
}

/** The person behind a code or ID, checked: both students, nobody blocked, friends allowed. */
async function reach(uid, raw, nowMs, what = 'code') {
  const code = cleanId(raw).toUpperCase()
  const wrong = `That ${what} isn’t right.`
  if (what === 'ID' ? idProblem(code) : !INVITE_RE.test(code)) throw new HttpError(400, wrong)
  await limitTries(uid, nowMs)
  const me = await student(uid)
  const c = await data(`${what === 'ID' ? 'friendCodes' : 'friendInvites'}/${code}`)
  if (!c) throw new HttpError(404, wrong)
  const other = c.uid
  if (other === uid) throw new HttpError(400, `That’s your own ${what}.`)
  const them = await data(`users/${other}`)
  if (!them || them.role !== 'student' || them.child) throw new HttpError(404, wrong)
  if ((me.blocked ?? []).includes(other) || (them.blocked ?? []).includes(uid)) throw new HttpError(404, wrong)
  if (!(await studioAllows(me)) || !(await studioAllows(them))) throw new HttpError(403, 'Friends are switched off in your studio.')
  return { me, other, them }
}

/**
 * An invite link or its QR: the owner shared it, so you're friends straight
 * away. A link made from an ID (the first ones were) only asks.
 */
export async function redeem(uid, raw, { tzOffset = 0, nowMs = Date.now() } = {}) {
  if (String(raw ?? '').length === 6) return request(uid, raw, { tzOffset, nowMs })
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
  // Until they say yes you see only the ID you typed: IDs can be guessed,
  // and a guess must not turn up someone's name and picture.
  const asked = { name: them.friendCode }
  await db().doc(`friendRequests/${uid}_${other}`).set({
    from: uid, to: other, people: { [uid]: person(uid, me), [other]: asked }, at: iso(nowMs),
  })
  sendToUser(other, 'friend-request', { friend: firstName(me.displayName) ?? 'Someone' }, `request:${uid}:${other}`, nowMs).catch(() => {})
  return { friend: asked, requested: true }
}

/** Yes to a request sent to you. */
export async function accept(uid, from, { tzOffset = 0, nowMs = Date.now() } = {}) {
  if (!isUid(from)) throw new HttpError(400, 'Who?')
  if (!(await db().doc(`friendRequests/${from}_${uid}`).get()).exists) throw new HttpError(404, 'That request has gone.')
  const me = await student(uid)
  const them = await data(`users/${from}`)
  if (!them || them.role !== 'student' || them.child || (me.blocked ?? []).includes(from) || (them.blocked ?? []).includes(uid)) {
    await db().doc(`friendRequests/${from}_${uid}`).delete()
    throw new HttpError(404, 'That request has gone.')
  }
  if (!(await studioAllows(me)) || !(await studioAllows(them))) throw new HttpError(403, 'Friends are switched off in your studio.')
  return befriend(uid, me, from, them, { by: from, kind: 'friend-accepted', tzOffset, nowMs })
}

/** No to a request sent to you, quietly: they aren't told. */
export async function ignore(uid, from) {
  if (!isUid(from)) throw new HttpError(400, 'Who?')
  await db().doc(`friendRequests/${from}_${uid}`).delete()
  return { ignored: true }
}

/** Takes back a request you sent. */
export async function cancel(uid, to) {
  if (!isUid(to)) throw new HttpError(400, 'Who?')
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

/** Has either of them reported the other? */
async function reported(uid, friend) {
  const by = (a, b) => db().collection('friendReports').where('by', '==', a).where('about', '==', b).limit(1).get()
  return (await Promise.all([by(uid, friend), by(friend, uid)])).some((s) => !s.empty)
}

/** Ends a friendship: the chat goes, and takes sent either way are unsent. */
export async function removeFriend(uid, friend) {
  if (!isUid(friend)) throw new HttpError(400, 'Who?')
  const pair = pairOf(uid, friend)
  // The friendship first: it is what lets them in, so if tidying up after
  // it ever fails, they are already out.
  await db().doc(`friendships/${pair}`).delete()
  await deleteAll(db().collection(`chats/${pair}/messages`))
  for (const [owner, reader] of [[uid, friend], [friend, uid]]) {
    const snap = await db().collection('recordings').where('sharedWith', 'array-contains', reader).get()
    const batch = db().batch()
    let n = 0
    for (const d of snap.docs) if (d.data().userId === owner) { batch.update(d.ref, { sharedWith: FieldValue.arrayRemove(reader) }); n++ }
    if (n) await batch.commit()
  }
  // Photos and videos too: nobody could open them any more. Kept after a
  // report, where only we can see them, so there is something to look at.
  try {
    if (!(await reported(uid, friend))) await bucket().deleteFiles({ prefix: `chats/${pair}/` })
  } catch (e) { console.error('[friends] chat files', e) }
  return { removed: true }
}

export async function block(uid, friend) {
  if (!isUid(friend)) throw new HttpError(400, 'Who?')
  // Blocked before removed, so there is no moment to slip back in.
  await db().doc(`users/${uid}`).update({ blocked: FieldValue.arrayUnion(friend) })
  await Promise.all([`${uid}_${friend}`, `${friend}_${uid}`].map((id) => db().doc(`friendRequests/${id}`).delete()))
  await removeFriend(uid, friend)
  return { blocked: true }
}

export async function unblock(uid, friend) {
  if (!isUid(friend)) throw new HttpError(400, 'Who?')
  await db().doc(`users/${uid}`).update({ blocked: FieldValue.arrayRemove(friend) })
  return { blocked: false }
}

/* ── duets ─────────────────────────────────────────────────────────── */

async function mustBeFriends(uid, friend) {
  if (!isUid(friend)) throw new HttpError(400, 'Who?')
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

/** When their quiet hours end next, from `nowMs`. */
function quietEnds(tz, q, nowMs) {
  const local = new Date(nowMs + tz * 60_000)
  const end = new Date(local)
  end.setUTCHours(q.to, 0, 0, 0)
  if (end <= local) end.setUTCDate(end.getUTCDate() + 1)
  return end.getTime() - tz * 60_000
}

/**
 * A push asking a friend to practise today. Two a day to one friend (by
 * their calendar), three hours apart, six a day to everyone (by yours),
 * only while they haven't played today, never in their quiet hours, and
 * never to someone who has nudges off. Says how many are left and when
 * the next can go.
 */
export async function nudge(uid, friend, { tzOffset = 0, nowMs = Date.now() } = {}) {
  const { pair, f } = await mustBeFriends(uid, friend)
  const prefs = (await data(`friendPrefs/${friend}`)) ?? {}
  if (prefs.nudges === false) return { sent: false, reason: 'off' }
  const tz = clampTz(f.tz?.[friend] ?? 0)
  const them = await data(`users/${friend}`)
  const theirs = await practiceOf(friend, them, tz, nowMs)
  if (theirs.covered.includes(theirs.today)) return { sent: false, reason: 'done' }

  const mine = (f.nudges?.[uid] ?? []).filter((t) => localDay(Date.parse(t), tz) === theirs.today)
  const left = NUDGES_PER_FRIEND - mine.length
  if (left <= 0) return { sent: false, reason: 'already', left: 0 }
  const last = mine.length ? Date.parse(mine[mine.length - 1]) : 0
  if (last && nowMs - last < NUDGE_GAP_MS) return { sent: false, reason: 'wait', left, next: iso(last + NUDGE_GAP_MS) }
  const quiet = prefs.quiet && Number.isInteger(prefs.quiet.from) ? prefs.quiet : DEFAULT_QUIET
  if (inQuiet(hourAt(tz, nowMs), quiet)) return { sent: false, reason: 'later', left, next: iso(quietEnds(tz, quiet, nowMs)) }

  // Six a day in all, by your own calendar.
  const myTz = clampTz(tzOffset)
  const myDay = localDay(nowMs, myTz)
  const stateRef = db().doc(`friendState/${uid}`)
  const allowed = await db().runTransaction(async (tx) => {
    const st = (await tx.get(stateRef)).data() ?? {}
    // The times, not a count for a named day: a made-up time zone would
    // change the name of the day and start the count again.
    const sent = (st.nudgeTimes ?? []).filter((t) => localDay(t, myTz) === myDay)
    if (sent.length >= NUDGES_PER_DAY) return false
    tx.set(stateRef, { nudgeTimes: [...sent, nowMs] }, { merge: true })
    return true
  })
  if (!allowed) return { sent: false, reason: 'daily', left }

  const me = await data(`users/${uid}`)
  const count = f.duet?.on ? f.duet.count ?? 0 : 0
  const at = iso(nowMs)
  // Kept on the friendship whether or not a push could go: the bell and the
  // "nudged you" screen show it, and the limits count it.
  await db().doc(`friendships/${pair}`).update({ [`nudged.${uid}`]: at, [`nudges.${uid}`]: [...mine, at] })
  await sendToUser(
    friend,
    count > 0 ? 'friend-nudge' : 'friend-nudge-new',
    { friend: firstName(me?.displayName) ?? 'Your friend', count },
    `nudge:${pair}:${uid}:${theirs.today}:${mine.length}`,
    nowMs,
  ).catch(() => false)
  return { sent: true, left: left - 1, next: left - 1 > 0 ? iso(nowMs + NUDGE_GAP_MS) : undefined }
}

/* ── quests ────────────────────────────────────────────────────────── */

/** Either friend has a performance in the next 14 days. */
async function concertSoon(members, today) {
  for (const u of members) {
    const snap = await db().collection('performances').where('userId', '==', u).get()
    if (snap.docs.some((d) => { const day = String(d.data().date ?? '').slice(0, 10); return day >= today && day <= addDays(today, 14) })) return true
  }
  return false
}

/** What the draw and the goals need to know about the two. */
async function questCtx(f, today) {
  const [a, b] = f.members
  const [va, vb] = await Promise.all([data(`verifiedPractice/${a}`), data(`verifiedPractice/${b}`)])
  const from = addDays(today, -FRESH_DAYS)
  const recent = (f.questLog ?? []).filter((l) => l.start >= from).map((l) => l.type)
  const cur = questOf(f)
  if (cur) recent.push(cur.type)
  return {
    today,
    members: f.members,
    minutes: { [a]: va?.days ?? {}, [b]: vb?.days ?? {} },
    since: f.since,
    duet: f.duet,
    concert: await concertSoon(f.members, today),
    recent,
  }
}

/** This week's three quests for the two of you: one easy, one medium, one hard. */
export async function questOptions(uid, friend, { tzOffset = 0, nowMs = Date.now() } = {}) {
  const { pair, f } = await mustBeFriends(uid, friend)
  const today = localDay(nowMs, clampTz(tzOffset))
  const ctx = await questCtx(f, today)
  const types = weeklyDraw(pair, mondayOf(today), eligible(ctx))
  return { options: types.map((type) => ({ type, ...questGoals(type, ctx) })) }
}

/** How many quests a student is running now, across friends. */
async function running(uid, today) {
  return (await friendships(uid)).filter((d) => { const q = questOf(d.data()); return q && !q.done && today <= q.end }).length
}

export async function startQuest(uid, friend, type, { tzOffset = 0, nowMs = Date.now() } = {}) {
  const { pair, f } = await mustBeFriends(uid, friend)
  const today = localDay(nowMs, clampTz(tzOffset))
  const cur = questOf(f)
  const active = Boolean(cur && !cur.done && today <= cur.end)
  if (active) {
    // Swappable for a day after it starts, while nobody has played toward it.
    const fresh = cur.at && nowMs - Date.parse(cur.at) < SWAP_HOURS * 3_600_000
    const untouched = !Object.values(cur.score ?? {}).some((n) => n > 0)
    if (!(fresh && untouched) || cur.type === type) return { quest: cur }
  }
  const ctx = await questCtx(f, today)
  const draw = weeklyDraw(pair, mondayOf(today), eligible(ctx))
  if (!draw.includes(type)) throw new HttpError(400, 'That quest isn’t on this week’s list.')
  if (!active) {
    for (const who of [uid, friend]) {
      if ((await running(who, today)) >= QUESTS_MAX) throw new HttpError(400, who === uid ? `You can run ${QUESTS_MAX} quests at once.` : 'They already have all the quests they can run.')
    }
  }
  const quest = {
    type, level: QUESTS[type].level, start: today, end: addDays(today, QUEST_DAYS - 1),
    members: f.members, by: uid, at: iso(nowMs), ...questGoals(type, ctx), score: {}, done: false,
  }
  const log = [...(f.questLog ?? []), ...(cur && !active ? [{ type: cur.type, start: cur.start, done: Boolean(cur.done) }] : [])].slice(-6)
  await db().doc(`friendships/${pair}`).update({ quest, questLog: log, updatedAt: iso(nowMs) })
  const me = await data(`users/${uid}`)
  sendToUser(friend, 'friend-quest', { friend: firstName(me?.displayName) ?? 'Your friend', quest: questText(type, quest.goal ?? 0, quest.for === friend ? 'You' : firstName(f.people?.[quest.for]?.name) ?? 'Your friend') }, `quest:${pair}:${today}:${type}`, nowMs).catch(() => {})
  await syncDuets(uid, { tzOffset, nowMs })
  return { quest }
}

/** Swap a piece: "I learned it". The app can't check it, so it pays a badge only. */
export async function markQuest(uid, friend, { tzOffset = 0, nowMs = Date.now() } = {}) {
  const { pair, f } = await mustBeFriends(uid, friend)
  const q = questOf(f)
  if (!q || !QUESTS[q.type]?.trust) throw new HttpError(400, 'Nothing to mark.')
  await db().doc(`friendships/${pair}`).update({ [`quest.marked.${uid}`]: true, updatedAt: iso(nowMs) })
  await syncDuets(uid, { tzOffset, nowMs })
  return { marked: true }
}

/** Quests that need each session, not just minutes a day. */
const NEEDS_SESSIONS = new Set(['samehour', 'early', 'wheel', 'sight', 'scales', 'improv', 'polish', 'concert', 'deep', 'plan'])

/** A friend's checked timer sessions over a quest's days. */
async function questSessions(uid, quest) {
  const snaps = await db().collection('practiceSessions')
    .where('userId', '==', uid)
    .where('date', '>=', addDays(quest.start, -1))
    .where('date', '<=', addDays(quest.end, 1))
    .orderBy('date', 'desc')
    .get()
  return creditedSessions(uid, snaps.docs.map((d) => ({ ...d.data(), id: d.id, createdMs: d.createTime.toMillis() })))
}

/** A finished quest: freezes and a badge each, once, with a monthly cap on freezes. */
async function rewardQuest(ref, quest, nowMs) {
  const month = iso(nowMs).slice(0, 7)
  const r = QUESTS[quest.type]?.trust ? { freezes: 0, badge: 'quest' } : REWARD[quest.level] ?? REWARD.easy
  await db().runTransaction(async (tx) => {
    const fresh = (await tx.get(ref)).data()
    if (!fresh?.quest || fresh.quest.rewarded || fresh.quest.start !== quest.start) return
    const states = await Promise.all(quest.members.map((u) => tx.get(db().doc(`friendState/${u}`))))
    tx.update(ref, { 'quest.rewarded': true })
    quest.members.forEach((u, i) => {
      const s = states[i].data() ?? {}
      const used = s.questMonth === month ? s.questFreezes ?? 0 : 0
      const give = Math.max(0, Math.min(r.freezes, QUEST_FREEZES_PER_MONTH - used))
      const badges = { ...(s.questBadges ?? {}) }
      if (r.badge) badges[r.badge] = (badges[r.badge] ?? 0) + 1
      tx.set(db().doc(`friendState/${u}`), { questMonth: month, questFreezes: used + give, questBadges: badges }, { merge: true })
      if (give) tx.update(db().doc(`users/${u}`), { bonusFreezes: FieldValue.increment(give) })
    })
  })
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
    const quest = questOf(f)
    if (quest && !quest.rewarded && mine.today <= addDays(quest.end, 1)) {
      const p = { [uid]: { minutes: mine.minutes, tz }, [other]: { minutes: theirs.minutes, tz: theirTz } }
      if (NEEDS_SESSIONS.has(quest.type)) {
        const [sa, sb] = await Promise.all([questSessions(uid, quest), questSessions(other, quest)])
        p[uid].sessions = sa
        p[other].sessions = sb
      }
      update.quest = questProgress(quest, p)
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
    if (update.quest?.done && !update.quest.rewarded) await rewardQuest(doc.ref, update.quest, nowMs)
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
  if (!isUid(friend)) throw new HttpError(400, 'Who?')
  const nowMs = Date.now()
  const stateRef = db().doc(`friendState/${uid}`)
  await db().runTransaction(async (tx) => {
    const recent = ((await tx.get(stateRef)).data()?.reports ?? []).filter((t) => nowMs - t < 86_400_000)
    if (recent.length >= REPORTS_PER_DAY) throw new HttpError(429, `That’s a lot of reports today. Email ${HELP_EMAIL} and we’ll help.`)
    tx.set(stateRef, { reports: [...recent, nowMs] }, { merge: true })
  })
  const pair = pairOf(uid, friend)
  const snap = await db().collection(`chats/${pair}/messages`).orderBy('createdAt', 'desc').limit(20).get()
  const lines = snap.docs.reverse().map((d) => {
    const m = d.data()
    return `${clip(m.createdAt, 30)} ${m.from === uid ? 'reporter' : 'reported'}: [${clip(m.kind, 10)}] ${clip(m.text ?? m.sticker ?? m.takeId ?? m.cardId ?? m.media?.file, 500)}`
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
