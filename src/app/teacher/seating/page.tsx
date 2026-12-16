import { SeatingView } from './view'
import { classGate } from '../gate'
export const metadata = { title: 'Seating Chart' }
export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string; grade?: string; mode?: string; p?: string }> }) {
  const sp = await searchParams, gate = await classGate('The seating chart', sp, id => `/teacher/seating?c=${id}${sp.mode ? '&mode=' + sp.mode : ''}`)
  return gate.el ?? <SeatingView searchParams={Promise.resolve({ ...sp, c: gate.id })} />
}
