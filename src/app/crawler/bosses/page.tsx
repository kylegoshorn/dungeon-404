import { requireStudent } from '@/lib/auth'
import { getCrawler } from '@/lib/crawler-data'
import { getDb } from '@/lib/db'
import { ContentArt } from '@/components/art'
import { PageHeader, Panel, StateMessage } from '@/components/ui/core'
import { floorStates } from '../map/floor-states'

export const metadata = { title: 'Boss Encounters' }
export default async function Bosses() {
  const user = await requireStudent(),
    c = await getCrawler(user.id)
  if (!c) return <StateMessage error>Crawler record unavailable.</StateMessage>
  const bosses = (await floorStates(await getDb(), c)).filter(
    (f) => f.released && f.boss_id,
  )
  return (
    <div className="stack">
      <PageHeader title="Boss Encounters" context={c.season?.name} />
      {bosses.length ? (
        bosses.map((f) => (
          <Panel key={f.floor_number} title={f.boss_name}>
            <div className="row">
              <ContentArt
                item={{
                  id: f.boss_id,
                  kind: 'boss',
                  name: f.boss_name,
                  data: f.boss_data,
                }}
                size={72}
              />
              <div>
                Floor {f.floor_number} ·{' '}
                {f.boss_defeated_at ? 'Defeated' : 'Encounter open'}
                <p>{f.boss_desc}</p>
              </div>
            </div>
          </Panel>
        ))
      ) : (
        <StateMessage>No boss encounters on released floors.</StateMessage>
      )}
    </div>
  )
}
