/**
 * /api/friends — POST { action, ... } with the caller's ID token:
 *
 *   myCode                      your Femata ID and your invite (each made once)
 *   chooseId { id }             pick your Femata ID, once and for good
 *   redeem   { code, tzOffset } become friends with an invite's owner (link or QR)
 *   request  { id }             ask to be friends with the owner of an ID
 *   accept   { from }           yes to a request; ignore { from } no; cancel { to } take yours back
 *   remove   { friend }         stop being friends
 *   block    { friend }         remove, and never again by code
 *   unblock  { friend }
 *   duet     { friend, on, tzOffset }  invite to (or accept) a duet streak, or stop one
 *   nudge    { friend, tzOffset }      a push asking them to practise today (limited)
 *   quests   { friend, tzOffset }      this week's three quests to pick from
 *   quest    { friend, type, tzOffset } start one of them
 *   questMark { friend }        Swap a piece: "I learned it"
 *   report   { friend, reason } to help@, with the last messages
 *
 * GET /f/:code (vercel.json rewrites it here) is the invite link: the
 * app's own page, with link-preview tags naming who invited you.
 *
 * Everything is in one function: the plan allows only a few.
 */
import { handler, callerUid, jsonBody, HttpError } from './_lib/admin.js'
import * as F from './_lib/friends.js'

const ACTIONS = {
  myCode: (uid) => F.myCode(uid),
  chooseId: (uid, b) => F.chooseId(uid, b.id),
  redeem: (uid, b) => F.redeem(uid, b.code, { tzOffset: Number(b.tzOffset) || 0 }),
  request: (uid, b) => F.request(uid, b.id, { tzOffset: Number(b.tzOffset) || 0 }),
  accept: (uid, b) => F.accept(uid, b.from, { tzOffset: Number(b.tzOffset) || 0 }),
  ignore: (uid, b) => F.ignore(uid, b.from),
  cancel: (uid, b) => F.cancel(uid, b.to),
  remove: (uid, b) => F.removeFriend(uid, b.friend),
  block: (uid, b) => F.block(uid, b.friend),
  unblock: (uid, b) => F.unblock(uid, b.friend),
  duet: (uid, b) => F.setDuet(uid, b.friend, b.on === true, { tzOffset: Number(b.tzOffset) || 0 }),
  nudge: (uid, b) => F.nudge(uid, b.friend, { tzOffset: Number(b.tzOffset) || 0 }),
  quests: (uid, b) => F.questOptions(uid, b.friend, { tzOffset: Number(b.tzOffset) || 0 }),
  quest: (uid, b) => F.startQuest(uid, b.friend, String(b.type ?? ''), { tzOffset: Number(b.tzOffset) || 0 }),
  questMark: (uid, b) => F.markQuest(uid, b.friend, { tzOffset: Number(b.tzOffset) || 0 }),
  report: (uid, b) => F.report(uid, b.friend, b.reason),
}

const post = handler(async (req) => {
  const uid = await callerUid(req)
  const body = await jsonBody(req)
  const run = Object.hasOwn(ACTIONS, body.action) ? ACTIONS[body.action] : null
  if (!run) throw new HttpError(400, 'Unknown action.')
  for (const k of ['friend', 'from', 'to', 'code', 'id']) if (body[k] !== undefined && typeof body[k] !== 'string') throw new HttpError(400, 'Who?')
  return run(uid, body)
})

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** The app's index.html with this invite's preview tags in its head. */
async function invitePage(req, res) {
  const code = new URL(req.url, 'http://x').searchParams.get('code') ?? ''
  const owner = await F.codeOwner(code).catch(() => null)
  const title = owner ? `${owner.name} wants to practise with you` : 'Practise with a friend on Femata'
  const description = owner
    ? `Join ${owner.name} on Femata and keep a duet streak going together.`
    : 'Keep a duet streak going with a friend on Femata.'
  let shell = ''
  try {
    const r = await fetch(`https://${req.headers.host}/index.html`)
    if (r.ok) shell = await r.text()
  } catch { /* falls through */ }
  const tags = `<meta property="og:type" content="website">
<meta property="og:site_name" content="Femata">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="https://${esc(req.headers.host)}/icon-512.png">
<meta name="twitter:card" content="summary">
<meta name="robots" content="noindex">`
  const html = shell.includes('</head>')
    ? shell.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>`).replace('</head>', () => `${tags}\n</head>`)
    : `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>${tags}<meta http-equiv="refresh" content="0;url=/"></head><body></body></html>`
  res.statusCode = 200
  res.setHeader('content-type', 'text/html; charset=utf-8')
  res.setHeader('cache-control', 'public, s-maxage=300')
  res.end(html)
}

export default async function friends(req, res) {
  if (req.method === 'GET') return invitePage(req, res)
  return post(req, res)
}
