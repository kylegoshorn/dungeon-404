import { CommandCenter } from './command-center'
export const metadata = { title: 'Command Center' }
export default function Page({searchParams}:{searchParams:Promise<{c?:string}>}) {
  return <CommandCenter searchParams={searchParams}/>
}
