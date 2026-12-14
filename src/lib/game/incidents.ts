import type { Queryable } from '../db.ts'
const lines = {
  duplicate: [
    'Congratulations, It’s Another One',
    'Corporate Loot Distribution has delivered something you already own. Redundancy targets exceeded.',
    'Your duplicate has been processed by the Department of More of the Same.',
  ],
  common: [
    'Aggressively Average',
    'An item of standard significance. Glimmerdyne has authorized a modest nod.',
    'Corporate has certified this item as thoroughly adequate.',
  ],
  salvage: [
    'Financially Questionable',
    'Your request has reached the Department of Insufficient Stuff.',
    'Accounting recommends more salvage and fewer dramatic purchase orders.',
  ],
}
export async function incident(
  q: Queryable,
  studentId: string,
  kind: keyof typeof lines,
) {
  await q.query('select user_id from students where user_id=$1 for update', [
    studentId,
  ])
  const [recent] = await q.query(
    "select 1 from announcements where student_id=$1 and kind='incident' and payload->>'incident'=$2 and created_at>now()-interval '15 minutes' limit 1",
    [studentId, kind],
  )
  if (recent) return false
  const [title, ...variants] = lines[kind]
  await q.query(
    `insert into announcements(student_id,kind,headline,body,expression,payload,is_public) values ($1,'incident',$2,$3,'amused',$4::jsonb,false)`,
    [
      studentId,
      title,
      variants[Math.floor(Math.random() * variants.length)],
      JSON.stringify({ incident: kind }),
    ],
  )
  return true
}
