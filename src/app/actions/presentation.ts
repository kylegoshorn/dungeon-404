'use server'
import { assertRole } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { setClassroomQuiet } from '@/lib/classroom-presentation'
import { revalidatePath } from 'next/cache'
export async function quietAction(form:FormData){
 const user=await assertRole('teacher','admin'),db=await getDb()
 await db.tx(q=>setClassroomQuiet(q,user,String(form.get('classroom')),form.get('quiet')==='true'))
 revalidatePath('/teacher')
}
