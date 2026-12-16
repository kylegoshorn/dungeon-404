import { LessonsView } from './view'

export default function Page({ searchParams }: { searchParams: Promise<{c?:string}> }) { return <LessonsView searchParams={searchParams} /> }
