import { BellWorkView } from './view'
import { classGate } from '../gate'
export const metadata = { title: 'Live Bell Work' }
export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string; grade?: string; day?: string }> }) {
  const sp = await searchParams, gate = await classGate('Bell Work attendance', sp, id => `/teacher/bell-work?c=${id}`)
  return gate.el ?? <BellWorkView searchParams={Promise.resolve({ ...sp, c: gate.id })} />
}
