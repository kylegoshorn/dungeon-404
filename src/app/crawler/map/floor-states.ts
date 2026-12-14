import type { Queryable, Row } from '@/lib/db'
import type { getCrawler } from '@/lib/crawler-data'
export function floorStates(
  db: Queryable,
  c: NonNullable<Awaited<ReturnType<typeof getCrawler>>>,
) {
  return c.season
    ? db.query<Row>(
        `select fs.floor_number, fs.floor_id, fs.boss_id, fs.released, fs.boss_defeated_at, b.name as boss_name, b.description as boss_desc, b.data as boss_data
    from floor_states fs left join content b on b.id = fs.boss_id where fs.season_id = $1 and fs.grade = $2`,
        [c.season.id, c.s.campaign_grade],
      )
    : []
}
