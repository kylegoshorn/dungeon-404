// Downloadable roster template (fictional example rows only). Staff only.
import { requireStaff } from '@/lib/auth'
import { TEMPLATE_CSV, MINIMAL_TEMPLATE_CSV } from '@/lib/intake/roster'
import { getDb } from '@/lib/db'
import { identityMinimized } from '@/lib/identity'

export async function GET() {
  await requireStaff()
  const minimal = await identityMinimized(await getDb())
  return new Response(minimal ? MINIMAL_TEMPLATE_CSV : TEMPLATE_CSV, {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="Dungeon404_Roster_Template.csv"', 'cache-control': 'no-store' },
  })
}
