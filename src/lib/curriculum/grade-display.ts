// Pacing Guide & Classroom Display · server side. Grade-first classroom display built on the imported curriculum:
// browse any instructional day of a grade (read-only), edit it for today or permanently, and publish it to each
// eligible class period. Uses existing tables only (curriculum_items + curriculum_item_versions + lesson_templates,
// classroom_lessons, bell_sessions, pacing_entries). Never touches completed entries, opened Bell Work sessions,
// published snapshots already taken, student responses or grades.
import { crawlerPortraitPath } from '../art/painted.ts'
import { appearanceFromPrefs } from '../art/appearance.ts'
import { z } from 'zod'
import type { Queryable, Row } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom, assertGrade, staffClassrooms } from '../access.ts'
import { audit } from '../game/engine.ts'
import { lessonInput, publicLesson, rowLesson, type LessonInput } from '../classroom/lesson-model.ts'
import { saveDisplay, publishDisplay } from '../classroom/lessons.ts'
import { publishLesson } from '../bell-work/server.ts'
import { lockClassSchedule } from '../bell-work/roster.ts'
import { openingModeOf, isWritten } from './opening.ts'
import { schoolDate } from '../season/calendar.ts'
import { staffOnly, templateFor, type ItemContent } from './import.ts'
import { planDates, weekFor } from './pacing.ts'
import { dayLessons, firstLessons, recordMakeup, type DayLesson } from './day-plan.ts'
import { applyEdit, dayLabels, defaultDay, fieldsOf, type DayItem, type LessonFields, type EditableContent } from './lesson-edit-model.ts'
import { rankRows } from '../recognition/leaderboards.ts'
import { recognitionReady } from '../recognition/awards.ts'
import { classSchedule } from '../bell-work/school-day.ts'
import { closedClasses } from '../calendar/day-settings.ts'
import { quarterContent, withContent } from '../cookbook/quarter-content.ts'
import { bellPreview as previewSchoolDay } from '../bell-work/school-day-model.ts'

const t = z.string().max(6000).default('')
export const lessonFieldsInput = z.object({
  title: z.string().trim().min(1, 'Enter a lesson title').max(300), objective: t, opening: t, agenda: t, successCriteria: t, standards: t, turnIn: t,
  location: z.string().max(120).default(''), teacherNotes: t, gradingGuidance: z.string().max(6000).optional(), resources: z.string().max(6000).optional(), expectedAnswer: z.string().max(6000).optional(),
}).strict()
export const todayInput = lessonFieldsInput.extend({ announcements: t }).strict()

/** `makeup`: this class alone is taught that lesson today; `waits` is the grade's lesson it still needs then. `apart`: its own plan has another
 *  lesson today than most classes of the grade. */
export type GradeClass = { id: string; label: string; period: string; plannedKey: string | null; plannedLabel: string | null; makeup: boolean; apart: boolean; waits: string | null; publishedKey: string | null; publishedTitle: string | null; publishedToday: boolean; sessionToday: boolean; rankings: boolean }
type ItemRow = DayItem & { templateId: string | null; version: number; content: ItemContent }

export async function gradeItems(q: Queryable, ownerId: string, grade: string): Promise<ItemRow[]> {
  const rows = await q.query(`select id, curriculum_key, sequence, kind, day_number, planned_date::text as planned_date, title, template_id, version, content
    from curriculum_items where owner_id=$1 and grade=$2 and retired_at is null order by sequence, id`, [ownerId, grade])
  return rows.map(r => ({ id: String(r.id), key: String(r.curriculum_key), sequence: Number(r.sequence), kind: String(r.kind), dayNumber: r.day_number == null ? null : Number(r.day_number),
    title: String(r.title), plannedDate: r.planned_date ? String(r.planned_date).slice(0, 10) : null, templateId: r.template_id ? String(r.template_id) : null, version: Number(r.version), content: r.content }))
}

const label = (c: Row) => c.period ? `Period ${c.period}` : String(c.name)
const startOfDay = `($2::date::timestamp at time zone 'America/Indiana/Indianapolis')`

/** Each class period of the grade: what its pacing plan says today, what its display shows, and whether Bell Work is already open. */
export async function gradeClasses(q: Queryable, user: SessionUser, grade: string, today: string): Promise<GradeClass[]> {
  const classes = (await staffClassrooms(q, user)).filter(c => c.campaign_grade === grade)
  const bells = Boolean((await q.query("select to_regclass('public.bell_sessions') is not null as ok"))[0]?.ok)
  const plan = firstLessons(await dayLessons(q, classes.map(c => String(c.id)), today)), apart = apartClasses([...plan.values()])
  return Promise.all(classes.map(async c => {
    const e = plan.get(String(c.id))
    const [d] = await q.query(`select published_source->'body'->>'curriculumKey' as key, published->>'title' as title, published_at >= ${startOfDay} as today
      from classroom_lessons where classroom_id=$1 and published is not null`, [c.id, today])
    const [s] = bells ? await q.query('select 1 from bell_sessions where classroom_id=$1 and instructional_date=$2', [c.id, today]) : []
    return { id: String(c.id), label: label(c), period: c.period == null ? '' : String(c.period), plannedKey: e?.key ?? null, plannedLabel: e?.label ?? null, makeup: Boolean(e?.makeupId), apart: apart.has(String(c.id)), waits: e?.waits?.label ?? null,
      publishedKey: d?.key || null, publishedTitle: d?.title ?? null, publishedToday: Boolean(d?.today), sessionToday: Boolean(s), rankings: Boolean(c.rankings_enabled) }
  }))
}

/** Classes whose own plan has another lesson on this day than most classes of the grade (makeups are not counted: they are known). */
function apartClasses(lessons: DayLesson[]): Set<string> {
  const own = lessons.filter(l => !l.makeupId), of = (l: DayLesson) => l.itemId ?? l.label, n = (k: string) => own.filter(l => of(l) === k).length
  const grade = own.reduce<string | null>((best, l) => (best === null || n(of(l)) > n(best) ? of(l) : best), null)
  return new Set(own.filter(l => l.itemId && of(l) !== grade).map(l => l.classroomId))
}

/** Top three of the displayed grade by season XP: crawler name, rank, XP and the crawler's current portrait only. Same rules as every other board:
 *  OASIS tie order (rankRows), zero XP is never ranked, students who hid themselves from boards are excluded, and
 *  only classes whose teacher turned class rankings on are included. Computed during the page render (no polling). */
export async function gradeProjectorBoard(q: Queryable, classIds: string[]) {
  if (!classIds.length) return {top:[],crawlers:[]}
  const hidden = (await recognitionReady(q)) ? 'and not exists (select 1 from recognition_prefs p where p.student_id=s.user_id and p.hide_from_boards)' : ''
  const rows = await q.query<{ id: string; tag: string; xp: number; level: number; art: string | null; prefs: unknown }>(`select s.user_id as id, s.crawler_name as tag, s.xp, s.level, r.data->>'art' as art, s.prefs
    from students s join app_users u on u.id=s.user_id and u.active left join content r on r.id=s.race_id where s.classroom_id in (select (jsonb_array_elements_text($1::jsonb))::uuid) ${hidden}`, [JSON.stringify(classIds)])
  const face=new Map(rows.map(r=>[r.id,crawlerPortraitPath(r.art,appearanceFromPrefs(r.prefs))??null]))
  const top=rankRows(rows.map(r => ({ ...r, xp: Number(r.xp) }))).filter(r => r.rank <= 3).slice(0, 3).map(r => ({ rank: r.rank, tag: r.tag, xp: r.xp, portrait: face.get(r.id) ?? null }))
  // Alphabetical recognition roll with game XP, including zero-XP crawlers.
  // Respect class rankings settings and individual opt-outs; never return IDs, real names or private activity.
  const crawlers=rows.map(r=>({tag:r.tag,xp:Number(r.xp)})).sort((a,b)=>a.tag.localeCompare(b.tag,undefined,{sensitivity:'base'}))
  return {top,crawlers}
}
export async function gradeTopThree(q: Queryable, classIds: string[]) {
  return (await gradeProjectorBoard(q,classIds)).top
}

export type DisplayLesson = ReturnType<typeof publicLesson>
export type GradeDisplay = {
  grade: string; today: string; items: (DayItem & { label: string })[]; selected: string | null
  item: { id: string; key: string; version: number; fields: LessonFields; edited: string[]; templateId: string | null } | null
  lesson: DisplayLesson | null; source: { published: string[]; custom?: boolean } | null
  classes: GradeClass[]; period: GradeClass | null; question: string | null
}

/** Everything the grade display shows. Read-only: browsing never writes. */
export async function gradeDisplay(q: Queryable, user: SessionUser, grade: string, opts: { day?: string | null; remembered?: string | null; periodId?: string | null; today?: string }): Promise<GradeDisplay> {
  staffOnly(user)
  const today = opts.today ?? schoolDate(new Date())
  const raw = await gradeItems(q, user.id, grade), labels = dayLabels(raw)
  const items = raw.map(({ templateId: _t, version: _v, content: _c, ...i }) => ({ ...i, label: labels.get(i.key)! }))
  const classes = await gradeClasses(q, user, grade, today)
  const period = classes.find(c => c.id === opts.periodId) ?? null
  const scope = period ? [period] : classes
  // The whole-grade view follows the grade's lesson; a makeup is one class's own and is shown for that class.
  const together = scope.filter(c => !c.makeup), planned = (together.length ? together : scope).map(c => c.plannedKey).filter((k): k is string => Boolean(k))
  const day = opts.day && raw.some(i => i.key === opts.day) ? opts.day : defaultDay(raw, today, opts.remembered ?? null, planned)
  const it = raw.find(i => i.key === day) ?? null
  let lesson: DisplayLesson | null = null, source: GradeDisplay['source'] = null, question: string | null = null
  // A one-off display typed by hand today (Customize Display → "Type a one-off display") is what the room should
  // see until the teacher picks a curriculum day explicitly.
  const custom = opts.day ? undefined : scope.find(c => c.publishedToday && (!c.publishedKey || !raw.some(i => i.key === c.publishedKey)))
  if (custom) {
    const [d] = await q.query('select published from classroom_lessons where classroom_id=$1', [custom.id])
    lesson = d.published as DisplayLesson
    source = { published: scope.filter(c => c.publishedToday && c.publishedKey === custom.publishedKey).map(c => c.label), custom: true }
  } else if (it) {
    // Already published today for this day in the shown periods: show exactly what students were given.
    const shown = scope.filter(c => c.publishedToday && c.publishedKey === it.key)
    if (shown.length) {
      const [d] = await q.query('select published from classroom_lessons where classroom_id=$1', [shown[0].id])
      lesson = d.published as DisplayLesson
      source = { published: shown.map(c => c.label) }
    } else {
      const [tpl] = it.templateId ? await q.query('select * from lesson_templates where id=$1', [it.templateId]) : []
      const base = tpl ? rowLesson(tpl) : templateFor(grade as never, it.key, it.content, 1, it.sequence)
      // A Cookbook "current quarter" version (for the first shown period's quarter) is what will be published.
      const qc = scope.length ? await quarterContent(q, it.id, scope[0].id) : null
      lesson = publicLesson(qc ? withContent(base, qc) : base)
    }
    const open = shown.filter(c => c.sessionToday).map(c => c.id)
    if (open.length) {
      const [s] = await q.query(`select snapshot->'body'->>'bellWork' as q from bell_sessions where classroom_id=$1 and instructional_date=$2`, [open[0], today])
      question = s?.q ?? null
    }
  } else if (scope.length) {
    // No curriculum for this grade yet: show what the period's display shows (the hand-typed Customize Display).
    for (const c of scope) {
      const [d] = await q.query('select published from classroom_lessons where classroom_id=$1 and published is not null', [c.id])
      if (d) { lesson = d.published as DisplayLesson; source = { published: [c.label] }; break }
    }
  }
  return { grade, today, items, selected: it?.key ?? null, classes, period, question, lesson, source,
    item: it ? { id: it.id, key: it.key, version: it.version, fields: fieldsOf(it.content as unknown as EditableContent), edited: Object.keys(it.content.edited?.fields ?? {}), templateId: it.templateId } : null }
}

/** Bell Work timing for one class on a day (the existing schedule rules: normal, automatic Wednesday, two-hour delay, holidays). */
export { bellPreview } from '../bell-work/school-day-model.ts'

/** `lock` holds the lesson against another edit or reorder until this save ends. It must not block a class plan that only refers to the
 *  lesson (Teach again, a new plan): that save already holds the classes this one waits for next, and both would wait forever. */
async function ownItem(q: Queryable, user: SessionUser, itemId: string, lock = false) {
  if (!/^[0-9a-f-]{36}$/i.test(itemId)) throw Error('Lesson not found')
  const [it] = await q.query(`select * from curriculum_items where id=$1 and owner_id=$2 ${lock ? 'for no key update' : ''}`, [itemId, user.id])
  if (!it) throw Error('Lesson not found')
  await assertGrade(q, user, it.grade)
  return it
}

/** "Save Lesson Permanently": the reusable curriculum lesson changes for every future use. A new version is recorded
 *  (curriculum_item_versions, import_id null = a teacher edit) and the Lesson Library template follows. Classroom
 *  displays already published, opened Bell Work sessions, responses and grades keep their own copies. */
export async function saveLessonPermanently(q: Queryable, user: SessionUser, itemId: string, version: number, raw: unknown) {
  staffOnly(user)
  const f = lessonFieldsInput.parse(raw)
  const it = await ownItem(q, user, itemId, true)
  if (it.version !== version) throw Error('This lesson changed on another device. Reload before saving.')
  const { content, changed } = applyEdit(it.content as EditableContent, f, new Date().toISOString(), user.id)
  if (!changed.length) return { version: it.version as number, changed: [] as string[] }
  const c = content as unknown as ItemContent
  await q.query('insert into curriculum_item_versions(item_id, version, title, content, import_id) values ($1,$2,$3,$4::jsonb,null)', [it.id, it.version + 1, c.title, JSON.stringify(c)])
  await q.query('update curriculum_items set title=$2, content=$3::jsonb, version=version+1, updated_at=now() where id=$1', [it.id, c.title, JSON.stringify(c)])
  if (it.template_id) {
    const [tpl] = await q.query('select week from lesson_templates where id=$1', [it.template_id])
    const next = templateFor(it.grade, it.curriculum_key, c, tpl?.week ?? 1, it.sequence)
    // Keep any CFU link the teacher set in the Lesson Library.
    await q.query('update lesson_templates set title=$2, body=$3::jsonb, version=version+1, updated_at=now() where id=$1', [it.template_id, next.title, JSON.stringify(next.body)])
  }
  await audit(q, user.id, 'curriculum.edit', 'curriculum-item', it.id, { version: it.version + 1, fields: changed })
  return { version: it.version + 1 as number, changed: changed as string[] }
}

/** The display lesson for one class: the curriculum lesson (or the teacher's edits) with this class's week. */
async function lessonFor(q: Queryable, it: Row, classroomId: string): Promise<LessonInput> {
  const cal = await planDates(q, classroomId)
  const week = weekFor(cal?.dates ?? [], schoolDate(new Date())) ?? undefined
  const [tpl] = it.template_id ? await q.query('select * from lesson_templates where id=$1', [it.template_id]) : []
  const l = tpl ? rowLesson(tpl) : templateFor(it.grade, it.curriculum_key, it.content, 1, it.sequence)
  const qc = await quarterContent(q, String(it.id), classroomId)
  const out = qc ? withContent(l, qc) : l
  return week ? { ...out, week } : out
}
function overlay(l: LessonInput, base: ItemContent, f: z.infer<typeof todayInput>): LessonInput {
  const { content } = applyEdit(base as unknown as EditableContent, f, '', '')
  const next = templateFor(l.grade, l.body.curriculumKey, content as unknown as ItemContent, l.week, l.lessonNumber)
  return lessonInput.parse({ ...l, title: next.title, body: { ...l.body, ...next.body, announcements: f.announcements, curriculumKey: l.body.curriculumKey, dayLabel: l.body.dayLabel } })
}

export type Target = { classroomId: string; version: number }
export const byClass = <T extends { classroomId: string }>(list: T[]) => [...list].sort((a, b) => (a.classroomId < b.classroomId ? -1 : a.classroomId > b.classroomId ? 1 : 0))
/** "Save for today only": the chosen class displays show this lesson with these changes today. The curriculum
 *  lesson, its template, pacing plans and Bell Work are not changed. */
export async function saveToday(q: Queryable, user: SessionUser, itemId: string, targets: Target[], raw: unknown) {
  staffOnly(user)
  const f = todayInput.parse(raw)
  if (!Array.isArray(targets) || !targets.length || targets.length > 40) throw Error('Choose at least one class period')
  const it = await ownItem(q, user, itemId)
  const out: { classroomId: string; name: string }[] = []
  for (const { classroomId, version } of byClass(targets)) { // displays are held in class ID order, as everywhere else
    const cls = await assertClassroom(q, user, classroomId)
    if (cls.campaign_grade !== it.grade) throw Error(`${cls.name} is not a ${it.grade} grade class.`)
    const l = overlay(await lessonFor(q, it, classroomId), it.content, f)
    const saved = await saveDisplay(q, user, classroomId, it.template_id ? 'customized' : 'manual', l, it.template_id, version)
    await publishDisplay(q, user, classroomId, saved.version)
    out.push({ classroomId, name: label(cls) })
  }
  out.sort((a, b) => targets.findIndex(t => t.classroomId === a.classroomId) - targets.findIndex(t => t.classroomId === b.classroomId))
  await audit(q, user.id, 'curriculum.today-only', 'curriculum-item', it.id, { classes: out.map(o => o.classroomId) })
  return out
}

export type PublishResult = { classroomId: string; name: string; status: 'published' | 'skipped'; reason?: string; sessionId?: string | null; deadline?: string | null; paced: boolean }
/** "Publish to students": for each chosen period separately, put this lesson on its display and open that period's own
 *  Bell Work session (bell schedule rules per class; 6th grade Typing.com and other non-written openings open none).
 *  A period that already has a session today is skipped and left exactly as it is: no duplicate, no change. When the
 *  lesson is what the period's pacing plan has for today, that entry is recorded as published (as on the pacing page).
 *  Lessons are never marked complete, and no XP, rewards or world progress are given. */
export async function publishGradeLesson(q: Queryable, user: SessionUser, itemId: string, classIds: string[], day = schoolDate(new Date())) {
  staffOnly(user)
  if (!Array.isArray(classIds) || !classIds.length || classIds.length > 40) throw Error('Choose at least one class period')
  const it = await ownItem(q, user, itemId)
  const results: PublishResult[] = []
  for (const id of classIds) await assertClassroom(q, user, id)
  await lockClassSchedule(q, classIds) // all periods first, in one order; then each period is published
  for (const classroomId of [...new Set(classIds)].sort()) {
    const cls = await assertClassroom(q, user, classroomId)
    const name = label(cls)
    if (cls.campaign_grade !== it.grade) throw Error(`${cls.name} is not a ${it.grade} grade class.`)
    const [open] = await q.query('select id from bell_sessions where classroom_id=$1 and instructional_date=$2', [classroomId, day])
    if (open) { results.push({ classroomId, name, status: 'skipped', reason: 'Bell Work is already open today; that session and its question stay as they are.', paced: false }); continue }
    const makeup = (await dayLessons(q, [classroomId], day)).find(l => l.makeupId)
    if (makeup && makeup.itemId !== it.id) { results.push({ classroomId, name, status: 'skipped', reason: `Its makeup of “${makeup.label}” is planned for today. Prepare that lesson, or change the makeup day on the Curriculum Pacing Calendar.`, paced: false }); continue }
    const [cur] = await q.query(`select version, mode, published_source, published_at >= ${startOfDay} as today from classroom_lessons where classroom_id=$1`, [classroomId, day])
    // A "today only" version of this same lesson saved for this period is what gets published.
    const keepToday = cur?.today && cur?.published_source?.body?.curriculumKey === it.curriculum_key && cur.mode !== 'automatic'
    const saved = keepToday
      ? await saveDisplay(q, user, classroomId, cur.mode, cur.published_source, it.template_id, cur.version)
      : await saveDisplay(q, user, classroomId, it.template_id ? 'customized' : 'manual', await lessonFor(q, it, classroomId), it.template_id, cur?.version ?? 0)
    const r = await publishLesson(q, user, classroomId, saved.version, day)
    const [entry] = await q.query(`select e.id from pacing_entries e where e.classroom_id=$1 and e.item_id=$2 and e.planned_date=$3 and e.status <> 'skipped' order by e.position limit 1`, [classroomId, it.id, day])
    if (makeup) await recordMakeup(q, makeup, r.sessionId)
    else if (entry) await q.query('update pacing_entries set published_at=coalesce(published_at, now()), bell_session_id=coalesce(bell_session_id, $2), updated_at=now() where id=$1', [entry.id, r.sessionId])
    results.push({ classroomId, name, status: 'published', sessionId: r.sessionId, deadline: r.deadline ? new Date(String(r.deadline)).toISOString() : null, paced: Boolean(makeup ?? entry) })
  }
  results.sort((a, b) => classIds.indexOf(a.classroomId) - classIds.indexOf(b.classroomId)) // shown in the order the teacher chose
  await audit(q, user.id, 'curriculum.publish-grade', 'curriculum-item', it.id, { day, results: results.map(r => ({ c: r.classroomId, s: r.status, b: r.sessionId ?? null })) })
  return results
}


/** Morning setup: all active periods of one authorized grade, one transaction.
 * Do not change any period once its daily assignment exists. Custom content is
 * for today only; curriculum versions are untouched. */
/** What the class plans say is taught on a day (class and curriculum lesson). Morning Setup sends back what it was shown. */
export async function plannedToday(q: Queryable, classIds: string[], day: string) {
  // A makeup is one class's own lesson, prepared as it is in the curriculum: its version belongs to what the teacher was shown.
  return (await dayLessons(q,classIds,day)).map(r=>r.classroomId+':'+(r.makeupId?'makeup:'+(r.itemId??r.label)+'@'+r.version:r.itemId??r.label)).join('|')
}

export async function lockGradeDay(q: Queryable, user: SessionUser, raw: unknown) {
  staffOnly(user)
  const input = z.object({grade:z.enum(['6th','7th','8th']),date:z.string(),itemId:z.uuid().nullable(),version:z.number().int().nullable(),custom:todayInput.nullable(),openingMode:z.enum(['written-required','written-optional','typing','other','none']).optional(),plan:z.string().max(8000).optional(),
    // Classes whose own plan has another lesson today and which the teacher leaves on it. A class with a makeup always gets its makeup.
    own:z.array(z.uuid()).max(40).optional()}).strict().parse(raw)
  const day = schoolDate(new Date())
  if (input.date !== day) throw Error('The school date changed. Reload before locking.')
  await assertGrade(q,user,input.grade)
  const authorized=await staffClassrooms(q,user)
  const classes=authorized.filter(c=>c.campaign_grade===input.grade).sort((a,b)=>String(a.id).localeCompare(String(b.id)))
  if (!classes.length) throw Error('No active classrooms for this grade.')
  const ids=classes.map(c=>String(c.id)),own=new Set(input.own??[])
  if([...own].some(c=>!ids.includes(c)))throw Error('Grade classrooms changed. Refresh the page.')
  // Lessons first (all of them in one order, as in the Cookbook), then the classes. A class with a makeup, or left on its own plan, is taught its own lesson.
  const apart=async()=>new Map([...firstLessons(await dayLessons(q,ids,day))].filter(([c,l])=>l.makeupId||own.has(c)&&l.itemId))
  const seen=await apart(),sign=(m:Map<string,DayLesson>)=>JSON.stringify([...m].map(([c,l])=>[c,l.entryId,l.itemId,l.makeupId]).sort())
  await q.query('select 1 from curriculum_items where id=any($1::uuid[]) and owner_id=$2 order by sequence,id for no key update',[[...new Set([input.itemId,...[...seen.values()].map(l=>l.itemId)])].filter(Boolean),user.id])
  const it=input.itemId?await ownItem(q,user,input.itemId,true):null
  if(it&&(it.grade!==input.grade||it.retired_at||it.version!==input.version))throw Error('Lesson changed. Reload before locking.')
  if(!it&&!input.custom)throw Error('Choose a lesson or custom display.')
  // Sixth grade may derive school-wide closure from the teacher's other configured
  // periods. Lock that exact scope in one order so it cannot change mid-confirmation.
  if(input.grade==='6th'){
    for(const c of [...authorized].sort((a,b)=>String(a.id).localeCompare(String(b.id))))await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))",[c.id])
  }
  // Hold every class of the grade before reading the Academic Calendar, which can close one class or the whole grade.
  for(const c of classes)await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))",[c.id])
  // The plan can no longer move now. If it did since the page was loaded, the teacher looks again instead of preparing yesterday's plan.
  if(input.plan!==undefined&&input.plan!==await plannedToday(q,classes.map(c=>String(c.id)),day))throw Error('The lesson planned for today changed since this page was loaded. Reload before confirming.')
  const special=await apart()
  if(sign(special)!==sign(seen))throw Error('The lesson planned for today changed since this page was loaded. Reload before confirming.')
  for(const l of special.values()){if(!l.itemId)throw Error(`The makeup “${l.label}” has no lesson of its own. Choose another makeup on the Curriculum Pacing Calendar.`);if(l.status!=='planned')throw Error(`“${l.label}” is already marked taught for one class. Reload before confirming.`)}
  const off=await closedClasses(q,classes as never,day)
  if(off.size===classes.length&&input.grade==='6th')throw Error('No instruction scheduled today for 6th grade. Reload the schedule before confirming.')
  // One class that is off alone is left out and still needs the lesson; the other classes of the grade are prepared normally.
  const meeting=off.size<classes.length?classes.filter(c=>!off.has(String(c.id))):classes
  for(const c of meeting){
    await q.query("select pg_advisory_xact_lock(hashtextextended('lesson-display:'||$1,0))",[c.id])
    // Recheck the authoritative schedule after the teacher's page was loaded.
    // The UI's closure warning alone can be stale after a schedule change.
    const [cal]=await q.query("select c.config from season_calendars c join seasons s on s.id=c.season_id and s.status='active' where c.grade=$1",[c.campaign_grade])
    const [quarter]=await q.query('select cq.days_off from pacing_plans p join curriculum_quarters cq on cq.id=p.quarter_id where p.classroom_id=$1',[c.id])
    const holidays=[...(cal?.config?.holidays??[]),...(quarter?.days_off??[])]
    const schedule=await classSchedule(q,c as never)
    if(holidays.includes(day))throw Error(label(c)+' has no instruction scheduled today. Reload the schedule before confirming.')
    if(schedule){const preview=previewSchoolDay(schedule,day,holidays);if(!preview.ok)throw Error(label(c)+': '+preview.reason+'. Reload the schedule before confirming.')}
    else if(input.grade==='6th'){
      // Sixth grade may not have bell times. Mirror the existing dashboard rule:
      // when every configured class is closed, do not prepare a sixth-grade day.
      const configured=[]
      for(const other of await staffClassrooms(q,user)){
        const config=await classSchedule(q,other as never)
        if(config){
          const [otherCal]=await q.query("select c.config from season_calendars c join seasons s on s.id=c.season_id and s.status='active' where c.grade=$1",[other.campaign_grade])
          const [otherQuarter]=await q.query('select cq.days_off from pacing_plans p join curriculum_quarters cq on cq.id=p.quarter_id where p.classroom_id=$1',[other.id])
          configured.push(previewSchoolDay(config,day,[...(otherCal?.config?.holidays??[]),...(otherQuarter?.days_off??[])]))
        }
      }
      if(configured.length&&configured.every(p=>!p.ok&&p.reason==='No instruction scheduled on this date'))throw Error('No instruction scheduled today. Reload the schedule before confirming.')
    }
    const [existing]=await q.query('select id from bell_sessions where classroom_id=$1 and instructional_date=$2',[c.id,day])
    const [cur]=await q.query("select published_source->'body'->>'dailyLockDate' as locked from classroom_lessons where classroom_id=$1",[c.id])
    if(existing||cur?.locked===day)throw Error(label(c)+' already has today’s locked work. Nothing was changed.')
  }
  const result:{label:string;sessionId:string|null;deadline:string|null;off?:boolean;own?:string;makeup?:boolean;waits?:string}[]=[]
  for(const c of meeting){
    const [cur]=await q.query('select version from classroom_lessons where classroom_id=$1',[c.id])
    const mine=special.get(String(c.id)),item=mine?await ownItem(q,user,mine.itemId!):it
    let l=item?await lessonFor(q,item,String(c.id)):lessonInput.parse({grade:input.grade,course:'Computer Science',week:1,lessonNumber:1,instructionalDay:1,title:input.custom!.title,body:{}})
    if(input.custom&&!mine){
      const f=input.custom
      const mode=input.grade==='6th'?'typing':input.openingMode??(f.opening.trim()?'written-required':'none')
      l=lessonInput.parse({...l,title:f.title,body:{...l.body,objectives:f.objective,agenda:f.agenda,successCriteria:f.successCriteria,standards:f.standards,turnIn:f.turnIn,assessments:f.turnIn,location:f.location,teacherNotes:f.teacherNotes,expectedAnswer:f.expectedAnswer??l.body.expectedAnswer,gradingGuidance:f.gradingGuidance??l.body.gradingGuidance,resources:f.resources??l.body.resources,announcements:f.announcements,openingMode:mode,bellWork:mode.startsWith('written')?f.opening:'',typingReminder:mode==='typing'?f.opening:l.body.typingReminder,opening:mode==='other'?f.opening:''}})
    }
    if(input.grade==='6th'&&String(l.body.openingMode??'').startsWith('written'))throw Error('Sixth grade uses Typing.com, not written Bell Work.')
    l=lessonInput.parse({...l,body:{...l.body,dailyLockDate:day}})
    const saved=await saveDisplay(q,user,String(c.id),item?.template_id?'customized':'manual',l,item?.template_id??null,cur?.version??0)
    const r=await publishLesson(q,user,String(c.id),saved.version,day)
    if(mine?.makeupId)await recordMakeup(q,mine,r.sessionId)
    else if(item)await q.query("update pacing_entries set published_at=coalesce(published_at,now()),bell_session_id=coalesce(bell_session_id,$3),updated_at=now() where classroom_id=$1 and item_id=$2 and planned_date=$4 and status <> 'skipped'",[c.id,item.id,r.sessionId,day])
    result.push({label:label(c),sessionId:r.sessionId,deadline:r.deadline?new Date(String(r.deadline)).toISOString():null,...(mine?{own:mine.label,makeup:Boolean(mine.makeupId),...(mine.waits?{waits:mine.waits.label}:{})}:{})})
  }
  for(const c of classes)if(!meeting.includes(c))result.push({label:label(c),sessionId:null,deadline:null,off:true})
  await audit(q,user.id,'curriculum.lock-grade','grade',input.grade,{day,periods:meeting.length,custom:!!input.custom,itemId:input.custom?null:it?.id??null,...(special.size?{own:[...special.values()].map(l=>({c:l.classroomId,item:l.itemId,makeup:l.makeupId}))}:{})})
  return result
}

/** Unlock is an editing draft, not a deletion or a change to a student's session.
 * The published lesson continues to run until the teacher saves and locks again. */
function dailyFields(l:LessonInput){
 const b=l.body,mode=openingModeOf(b)
 return {title:l.title,objective:b.objectives,opening:isWritten(mode)?b.bellWork:mode==='typing'?b.typingReminder:b.opening,agenda:b.agenda,successCriteria:b.successCriteria,standards:b.standards,turnIn:b.turnIn||b.assessments,location:b.location,teacherNotes:b.teacherNotes,announcements:b.announcements,expectedAnswer:b.expectedAnswer,gradingGuidance:b.gradingGuidance,resources:b.resources}
}
const revisionBase=z.object({grade:z.enum(['6th','7th','8th']),date:z.string()})
async function revisionTargets(q:Queryable,user:SessionUser,grade:string,day:string){
 staffOnly(user)
 if(day!==schoolDate(new Date()))throw Error('The school date changed. Reload before editing.')
 await assertGrade(q,user,grade)
 const classes=(await staffClassrooms(q,user)).filter(c=>c.campaign_grade===grade).sort((a,b)=>String(a.id).localeCompare(String(b.id)))
 if(!classes.length)throw Error('No authorized classes for this grade.')
 const targets=[]
 for(const lock of ['pacing:','lesson-display:'])for(const c of classes)await q.query("select pg_advisory_xact_lock(hashtextextended($2||$1,0))",[c.id,lock]) // every class, then every display
 // Only the classes that share the grade's lesson today: a class that is off, has its makeup or was left on its own plan is not changed along.
 const off=await closedClasses(q,classes as never,day),plan=firstLessons(await dayLessons(q,classes.map(c=>String(c.id)),day)),others=apartClasses([...plan.values()])
 const published=new Map((await q.query<{c:string;k:string|null}>("select classroom_id::text as c,published_source->'body'->>'curriculumKey' as k from classroom_lessons where classroom_id=any($1::uuid[]) and published_at >= ($2::date::timestamp at time zone 'America/Indiana/Indianapolis')",[classes.map(c=>c.id),day])).map(r=>[r.c,r.k]))
 const alone=(c:string)=>{const l=plan.get(c);return Boolean(l?.key&&published.get(c)===l.key&&(l.makeupId||others.has(c)))}
 const together=classes.filter(c=>!alone(String(c.id))&&!(off.has(String(c.id))&&!published.has(String(c.id)))),left=classes.filter(c=>!together.includes(c)).map(c=>label(c)+(off.has(String(c.id))?' (off today)':' (its own lesson today)'))
 if(!together.length)throw Error('No class of this grade has the grade’s lesson today. Edit a class’s own lesson in Bell Work & Display.')
 for(const c of together){
  const [d]=await q.query("select version,published_source,template_id from classroom_lessons where classroom_id=$1 and published_at >= ($2::date::timestamp at time zone 'America/Indiana/Indianapolis') for update",[c.id,day])
  if(!d?.published_source)throw Error('Not every class has a published lesson today. Prepare those classes first.')
  const [s]=await q.query('select id,snapshot,opens_at,recap_finalized_at from bell_sessions where classroom_id=$1 and instructional_date=$2 for update',[c.id,day])
  if(!s&&d.published_source.body?.dailyLockDate!==day)throw Error('Not every class is locked for today.')
  const l=lessonInput.parse(d.published_source)
  // The original question is the authoritative value, even after a display-only edit.
  if(s){l.body.bellWork=String(s.snapshot.body.bellWork??'');l.body.openingMode=openingModeOf(s.snapshot.body)}
  targets.push({id:String(c.id),version:Number(d.version),templateId:d.template_id?String(d.template_id):null,lesson:l,session:s??null})
 }
 const [{now}]=await q.query('select clock_timestamp() as now')
 let canEditOpening=true
 const first=targets[0].lesson
 for(const t of targets){
  if(openingModeOf(t.lesson.body)!==openingModeOf(first.body)||dailyFields(t.lesson).opening!==dailyFields(first).opening)canEditOpening=false
  if(t.session){const [r]=await q.query('select 1 from bell_responses where session_id=$1 limit 1',[t.session.id])
   if(new Date(now)>=new Date(t.session.opens_at)||r||t.session.recap_finalized_at)canEditOpening=false
  }else if(isWritten(openingModeOf(t.lesson.body)))canEditOpening=false
 }
 return {targets,canEditOpening,left}
}
export async function unlockGradeDay(q:Queryable,user:SessionUser,raw:unknown){
 const p=revisionBase.strict().parse(raw)
 const {targets,canEditOpening,left}=await revisionTargets(q,user,p.grade,p.date)
 const keys=[...new Set(targets.map(t=>t.lesson.body.curriculumKey))]
 return {fields:dailyFields(targets[0].lesson),openingMode:openingModeOf(targets[0].lesson.body),canEditOpening,curriculumKey:keys.length===1&&keys[0]?keys[0]:null,versions:targets.map(t=>({id:t.id,version:t.version})),left}
}
export async function relockGradeDay(q:Queryable,user:SessionUser,raw:unknown){
 const p=revisionBase.extend({fields:todayInput,versions:z.array(z.object({id:z.uuid(),version:z.number().int().nonnegative()})).min(1).max(40)}).strict().parse(raw)
 const {targets,canEditOpening}=await revisionTargets(q,user,p.grade,p.date)
 if(p.versions.length!==targets.length||targets.some(t=>!p.versions.some(v=>v.id===t.id&&v.version===t.version)))throw Error('Today’s display changed. Cancel and unlock again.')
 const base=dailyFields(targets[0].lesson)
 const changed=(Object.keys(base) as (keyof typeof base)[]).filter(k=>p.fields[k]!==undefined&&p.fields[k]!==base[k])
 if(changed.includes('opening')&&!canEditOpening)throw Error('Bell Work has opened, or differs between periods. Cancel and unlock again to edit the other display fields.')
 if(!changed.length)return {openingChanged:false,periods:targets.length}
 for(const t of targets){
  const original=dailyFields(t.lesson),f={...original}
  for(const k of changed)f[k]=p.fields[k]!
  const l=t.lesson,b=l.body,mode=openingModeOf(b)
  if(isWritten(mode)&&!f.opening.trim())throw Error('Enter a Bell Work question.')
  const updated=lessonInput.parse({...l,title:f.title,body:{...b,objectives:f.objective,agenda:f.agenda,successCriteria:f.successCriteria,standards:f.standards,turnIn:changed.includes('turnIn')?f.turnIn:b.turnIn,location:f.location,teacherNotes:f.teacherNotes,announcements:f.announcements,expectedAnswer:f.expectedAnswer,gradingGuidance:f.gradingGuidance,resources:f.resources,dailyLockDate:p.date,
   ...(changed.includes('opening')?{bellWork:isWritten(mode)?f.opening:b.bellWork,typingReminder:mode==='typing'?f.opening:b.typingReminder,opening:mode==='other'?f.opening:b.opening}:{})}})
  // Keep the curriculum/template association and all existing session/roster IDs.
  const saved=await saveDisplay(q,user,t.id,t.templateId?'customized':'manual',updated,t.templateId,t.version)
  await publishDisplay(q,user,t.id,saved.version)
  if(t.session&&(changed.includes('expectedAnswer')||changed.includes('gradingGuidance'))){
   await q.query('insert into bell_guidance_revisions(session_id,expected_answer,grading_guidance,created_by) values($1,$2,$3,$4)',[t.session.id,f.expectedAnswer,f.gradingGuidance,user.id])
   await audit(q,user.id,'bell.guidance-revise','bell-session',t.session.id,{fields:changed.filter(k=>k==='expectedAnswer'||k==='gradingGuidance')})
  }
  if(t.session&&changed.includes('opening')){
   const [s]=await q.query("update bell_sessions set snapshot=jsonb_set(snapshot,'{body,bellWork}',to_jsonb($2::text),true) where id=$1 and opens_at>clock_timestamp() and not exists(select 1 from bell_responses where session_id=$1) returning id",[t.session.id,f.opening])
   if(!s)throw Error('Bell Work opened while saving. Nothing changed. Unlock again to edit display-only fields.')
   await audit(q,user.id,'bell.correct-question','bell-session',t.session.id,{oldQuestion:original.opening,newQuestion:f.opening})
  }
 }
 await audit(q,user.id,'curriculum.relock-grade','grade',p.grade,{day:p.date,fields:changed,periods:targets.length})
 return {openingChanged:changed.includes('opening'),periods:targets.length}
}
