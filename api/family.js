/**
 * /api/family — under-13 sign-up and the parent page. See _lib/family.js.
 * POST { action, ... }:
 *
 *   The child, before any account:
 *     ask      { birthday, email }   asks a parent; returns the device's token
 *     status   { token }             waiting | approved | gone
 *     resend   { token, email? }     another email, or to a corrected address
 *     create   { token, id, password, name, answers }  after the yes: a sign-in token
 *   The parent, from an emailed link:
 *     peek, approve { approve, adult }, decline { approve }
 *     link     { email }             emails them the parent page
 *     kids, everything, take, stop, resume, password, remove { link, uid, ... }
 *   The child, signed in:
 *     birthday {}                    13 today? then the account opens up
 *     addEmail { email, ticket }     their own email, once 13
 *   Anyone signed in:
 *     deleteMe {}                    deletes their own account (Edit profile)
 *
 * GET is the daily run (vercel.json crons).
 * Everything is in one function: the plan allows only a few.
 */
import { handler, callerUid, jsonBody, send, usingEmulator, HttpError } from './_lib/admin.js'
import * as F from './_lib/family.js'

const OPEN = {
  ask: F.ask, status: F.status, resend: F.resend, create: F.create,
  peek: F.peek, approve: F.approve, decline: F.decline,
  link: F.link, kids: F.kids, everything: F.everything, take: F.take, stop: F.stop, resume: F.resume, password: F.password, remove: F.remove,
}
const SIGNED_IN = { birthday: (uid) => F.birthday(uid), addEmail: (uid, b) => F.addEmail(uid, b), deleteMe: (uid) => F.deleteSelf(uid) }
const TEXT = ['birthday', 'email', 'token', 'id', 'password', 'name', 'approve', 'link', 'uid', 'ticket']

/** Where emailed links go: never taken from the request, except to tell the test site from the real one. */
function siteOf(req) {
  const host = String(req.headers?.host ?? '')
  if (usingEmulator) return `http://${host}`
  return host === 'test.femataus.com' ? 'https://test.femataus.com' : 'https://app.femataus.com'
}

const post = handler(async (req) => {
  const body = await jsonBody(req)
  for (const k of TEXT) if (body[k] !== undefined && (typeof body[k] !== 'string' || body[k].length > 300)) throw new HttpError(400, 'Something isn’t right. Try again.')
  if (body.answers !== undefined && (typeof body.answers !== 'object' || !body.answers)) throw new HttpError(400, 'Something isn’t right. Try again.')
  if (Object.hasOwn(SIGNED_IN, body.action)) return SIGNED_IN[body.action](await callerUid(req), body)
  if (!Object.hasOwn(OPEN, body.action)) throw new HttpError(400, 'Unknown action.')
  const ip = String(req.headers?.['x-forwarded-for'] ?? req.socket?.remoteAddress ?? '').split(',')[0].trim()
  return OPEN[body.action](body, { ip, site: siteOf(req) })
})

export default async function family(req, res) {
  if (req.method !== 'GET') return post(req, res)
  // Only Vercel's scheduler, which sends CRON_SECRET. Without the secret
  // set, nobody: this deletes accounts and emails parents.
  const secret = process.env.CRON_SECRET
  if (!usingEmulator && (!secret || req.headers?.authorization !== `Bearer ${secret}`)) return send(res, 401, { error: 'No.' })
  try {
    const { ran } = await F.daily({ site: siteOf(req) })
    return send(res, 200, { ran })
  } catch (e) {
    console.error('[family] daily', e)
    return send(res, 500, { error: 'Something went wrong.' })
  }
}
