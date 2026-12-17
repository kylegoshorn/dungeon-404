import {CommandCenter} from '../command-center'
export const metadata={title:'Today’s Classroom'}
export const dynamic='force-dynamic'
export default function Page({searchParams}:{searchParams:Promise<{c?:string;grade?:string}>}){
 return <CommandCenter searchParams={searchParams}/>
}
