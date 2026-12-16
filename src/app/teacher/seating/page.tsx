import { SeatingView } from './view'
export const metadata = { title: 'Seating Chart' }
export default function Page({ searchParams }: { searchParams: Promise<{ c?: string; mode?: string; p?: string }> }) { return <SeatingView searchParams={searchParams} /> }
