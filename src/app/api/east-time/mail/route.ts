// Signed endpoint for the school's Google Apps Script mailer (pull model: the script checks in periodically, so Dungeon 404 holds no Google credentials and needs no scheduler). Every request carries a
// timestamp, a single-use nonce and an HMAC-SHA256 signature made with the connection key.
import { getDb } from '@/lib/db'
import { GameError } from '@/lib/game/engine'
import { eastTimeReady, verifySigned, claimNotifications, reportResults, mailConfig } from '@/lib/east-time/core'

export const dynamic = 'force-dynamic'
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: Request) {
  const body = await req.text()
  if (body.length > 20_000) return json({ error: 'Too large' }, 413)
  const db = await getDb()
  if (!(await eastTimeReady(db))) return json({ error: 'East Time is not set up' }, 503)
  try {
    return json(await db.tx(async q => {
      await verifySigned(q, { ts: req.headers.get('x-d404-timestamp'), nonce: req.headers.get('x-d404-nonce'), sig: req.headers.get('x-d404-signature') }, body)
      const msg = JSON.parse(body) as { action?: string; results?: unknown; quota?: unknown; sender?: unknown }
      if (msg.action === 'status') {
        const cfg = await mailConfig(q)
        return { enabled: cfg.enabled && cfg.district_approved && !!cfg.allowed_domain, allowedDomain: cfg.allowed_domain }
      }
      if (msg.action === 'claim') {
        // New mailers declare the signed effective account. Older installed scripts still work (plain text).
        if (msg.sender !== undefined) {
          const cfg = await mailConfig(q)
          if (!cfg.enabled || !cfg.district_approved || !cfg.allowed_domain) return { enabled: false, messages: [] }
          if (typeof msg.sender !== 'string' || !msg.sender.toLowerCase().endsWith('@' + cfg.allowed_domain)) throw new GameError('Use the approved school Google account', 403)
        }
        return claimNotifications(q, new URL(req.url).origin)
      }
      if (msg.action === 'report') return { recorded: await reportResults(q, msg.results, msg.quota) }
      throw new GameError('Unknown action')
    }))
  } catch (e) {
    if (e instanceof GameError) return json({ error: e.message }, e.status)
    if (e instanceof SyntaxError) return json({ error: 'Bad request' }, 400)
    console.error('[east-time mail]', e instanceof Error ? e.message : 'error')
    return json({ error: 'Unavailable' }, 503)
  }
}
