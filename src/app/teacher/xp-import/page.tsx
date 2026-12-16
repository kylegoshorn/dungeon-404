import { XpImportView } from './view'
export const metadata = { title: 'Weekly XP Import' }
export default function Page({ searchParams }: { searchParams: Promise<{ p?: string }> }) { return <XpImportView searchParams={searchParams} /> }
