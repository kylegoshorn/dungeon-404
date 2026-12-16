import { BellWorkView } from './view'

export default function Page({ searchParams }: { searchParams: Promise<{c?:string;day?:string}> }) { return <BellWorkView searchParams={searchParams} /> }
