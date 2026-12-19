import { LessonsView } from './view'

export default function Page({ searchParams }: { searchParams: Promise<{c?:string;grade?:string}> }) { return <LessonsView searchParams={searchParams} /> }
