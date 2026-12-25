/** Full-class rehearsal, step 1: an empty local PostgreSQL becomes a production-style Dungeon 404 with two fictional
 *  teachers and their classes. No students: the rehearsal registers every one of them through the website. */
import { writeFileSync } from 'node:fs'
import { openDb } from '../../src/lib/db.ts'
import { initProduction } from '../../src/lib/production.ts'
import { hashSecret } from '../../src/lib/seed.ts'
import { startSeason } from '../../src/lib/season/rollover.ts'
import { createFromTemplate, SIX_CLASS_TEMPLATE } from '../../src/lib/classroom/manage.ts'
import { previewImport, applyImport } from '../../src/lib/curriculum/import.ts'
import { createPlan } from '../../src/lib/curriculum/pacing.ts'
import { buildFixtureWorkbook, QUARTER } from '../../tests/fixtures/pacing-workbook.ts'
import type { SessionUser } from '../../src/lib/auth.ts'

const url = process.env.DATABASE_URL ?? ''
if (process.env.FULL_CLASS_LOCAL !== '1' || !/^postgres(ql)?:\/\/[^@/]*@(127\.0\.0\.1|localhost):\d+\/d404_full_class$/.test(url) || process.env.VERCEL) throw Error('Only a local throwaway database named d404_full_class is allowed')
const db = await openDb({ url })
try {
  await initProduction(db, { admin: { username: 'fictional.admin', displayName: 'Fictional Admin' }, teacher: { username: 'fictional.one', displayName: 'Fictional Teacher One' } })
  const password = 'Fictional-rehearsal-password-404'
  await db.query(`insert into app_users(role,username,display_name,password_hash,is_demo) values('teacher','fictional.two','Fictional Teacher Two',$1,false)`, [hashSecret(password)])

  await db.query(`update app_users set password_hash=$1 where role='teacher'`, [hashSecret(password)])
  await db.query(`update app_users set must_change_password=false where role='teacher'`)
  const teachers = await db.query<{ id: string; username: string }>(`select id, username from app_users where role='teacher' order by username`)
  const [admin] = await db.query<{ id: string }>(`select id from app_users where role='admin'`)
  await db.tx(q => startSeason(q, { id: admin.id, role: 'admin' } as SessionUser, { name: 'Fictional Quarter 3', theme: '', startsOn: '2027-01-05', endsOn: '2027-03-12', copyObjectives: false, carryXp: false }))
  const out: Record<string, unknown>[] = []
  for (const t of teachers) {
    const user = { id: t.id, role: 'teacher', username: t.username, displayName: t.username, isDemo: false } as SessionUser
    const rows = t.username === 'fictional.one' ? SIX_CLASS_TEMPLATE : [{ grade: '8th', period: '2' }, { grade: '7th', period: '3' }]
    await db.tx(q => createFromTemplate(q, user, rows as never))
    const imp = await db.tx(q => previewImport(q, user, 'fictional.xlsx', buildFixtureWorkbook()))
    const grades = [...new Set(rows.map(r => r.grade))]
    const done = await db.tx(q => applyImport(q, user, { importId: imp.id, quarter: { name: 'Fictional Quarter 3', ...QUARTER }, grades, rows: {}, retire: [] } as never))
    for (const c of await db.query<{ id: string; name: string; campaign_grade: string; period: string }>('select id,name,campaign_grade,period from classrooms where teacher_id=$1 and active', [t.id])) {
      await db.tx(q => createPlan(q, user, c.id, done.quarterId))
      out.push({ id: c.id, name: c.name, grade: c.campaign_grade, period: c.period, teacher: t.username })
    }
  }
  for (const g of ['7th', '8th']) await db.query(`insert into objectives(season_id,grade,floor_number,title,category,game_label) select id,$1,1,'Fictional project','Project','Project' from seasons where status='active'`, [g])
  writeFileSync(process.env.FULL_CLASS_OUT!, JSON.stringify({ password, classes: out }, null, 1))
  console.log(`Prepared ${out.length} fictional classes for ${teachers.length} teachers; no students.`)
} finally { await db.close() }
