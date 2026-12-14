import {calendarReady} from '@/lib/season/server'
import type { Queryable, Row } from '@/lib/db'
import type { getCrawler } from '@/lib/crawler-data'
export async function floorStates(
  db: Queryable,
  c: NonNullable<Awaited<ReturnType<typeof getCrawler>>>,
) {
  const scheduled=await calendarReady(db) && c.season && (await db.query('select 1 from season_calendars where season_id=$1 and grade=$2',[c.season.id,c.s.campaign_grade])).length>0
  return c.season
    ? db.query<Row>(
        `select fs.floor_number, fs.floor_id, case when $3::boolean and fs.floor_number not in(3,6,9) then null else fs.boss_id end as boss_id, fs.released, fs.boss_defeated_at, b.name as boss_name, b.description as boss_desc, b.data as boss_data
    from floor_states fs left join content b on b.id = fs.boss_id where fs.season_id = $1 and fs.grade = $2`,
        [c.season.id, c.s.campaign_grade,!!scheduled],
      )
    : []
}
