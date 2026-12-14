// Downloadable roster template (fictional example rows only). Staff only.
import { requireStaff } from '@/lib/auth'
import { TEMPLATE_CSV } from '@/lib/intake/roster'

export async function GET() {
  await requireStaff()
  return new Response(TEMPLATE_CSV, {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="Dungeon404_Roster_Template.csv"', 'cache-control': 'no-store' },
  })
}
