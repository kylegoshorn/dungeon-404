import { rehearsalClock } from '@/lib/rehearsal/clock'
export const dynamic = 'force-dynamic'
/** Local sandbox only. Anywhere else this address does not exist. */
export async function GET() {
  const c = rehearsalClock()
  return c ? Response.json(c.read(), { headers: { 'cache-control': 'no-store' } }) : new Response('Not found', { status: 404 })
}
