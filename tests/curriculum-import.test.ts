// Sprint 18 · Quarterly Curriculum Engine — workbook reading and import. Fictional data only: the workbook is a synthetic fixture that mirrors
// the structure described in the sprint brief (see tests/fixtures/pacing-workbook.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, quarterDates, QUARTER } from './fixtures/pacing-workbook.ts'
import { readXlsx, XlsxError } from '../src/lib/sheets/xlsx-read.ts'
import { zipFiles } from '../src/lib/sheets/xlsx-write.ts'
import { parsePacingWorkbook, type Grade } from '../src/lib/curriculum/workbook.ts'
import { previewImport, applyImport, loadImport, curriculumReady, type ImportDecisions } from '../src/lib/curriculum/import.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const wb = parsePacingWorkbook(buildFixtureWorkbook())
const rows = (g: Grade) => wb.grades[g]!.rows

test('workbook: quarter calendar, 121 numbered days (43 / 38 / 40) and flex activities kept separately', () => {
  assert.equal(wb.quarter.start, '2027-01-05')
  assert.equal(wb.quarter.end, '2027-03-10')
  assert.deepEqual(wb.quarter.daysOff, QUARTER.daysOff)
  assert.equal(wb.quarter.instructionalDays, 44)
  const c = (g: Grade) => wb.grades[g]!.counts
  assert.equal(c('6th').numbered + c('7th').numbered + c('8th').numbered, 121)
  assert.deepEqual([c('6th').numbered, c('7th').numbered, c('8th').numbered], [43, 38, 40])
  assert.deepEqual([c('6th').flex, c('7th').flex, c('8th').flex], [1, 6, 4])
  assert.equal(c('7th').otherUnnumbered, 1, 'the unnumbered wrap-up is neither a lesson nor a flex day')
  assert.equal(wb.grades['8th']!.holidays.length, 1, 'a “No School” row is a day off, not a lesson')
  assert.equal(wb.issues.filter(i => i.level === 'error').length, 0)
  assert.ok(wb.standardsKey && wb.standardsKey.rows.length === 3, 'Standards Key preserved')
})

test('workbook: sixth-grade makeup days, App Creation, Mar 9 flex and the final Boss stay where the guide puts them', () => {
  const six = rows('6th'), day = (n: number) => six.find(r => r.dayNumber === n)!
  for (const n of [18, 25, 32, 33]) assert.ok(day(n).tags.includes('makeup'), `Day ${n} is a makeup day`)
  assert.equal(day(34).date, '2027-02-24'); assert.equal(day(35).date, '2027-02-25')
  assert.equal(day(36).date, '2027-02-26'); assert.equal(day(37).date, '2027-03-01'); assert.equal(day(38).date, '2027-03-02')
  assert.deepEqual([39, 40, 41].map(n => day(n).date), ['2027-03-03', '2027-03-04', '2027-03-05'])
  assert.equal(day(42).date, '2027-03-08'); assert.ok(day(42).tags.includes('optional') && day(42).tags.includes('project'))
  const flex = six.find(r => !r.numbered)!
  assert.equal(flex.date, '2027-03-09'); assert.equal(flex.kind, 'flex')
  assert.equal(day(43).date, '2027-03-10'); assert.ok(day(43).tags.includes('boss'))
  assert.ok(six.every(r => r.openingMode === 'typing' && !r.bellWork), 'sixth grade opens with Typing.com, never written Bell Work')
})

test('workbook: seventh-grade openings, LGI locations and eighth-grade Bell Work', () => {
  const seven = rows('7th').filter(r => r.numbered)
  assert.equal(seven.filter(r => r.openingMode === 'written-required').length, 35)
  assert.deepEqual(seven.filter(r => r.openingMode === 'other').map(r => r.dayNumber), [1, 20, 38])
  const wrap = rows('7th').find(r => r.tags.includes('wrap-up') && !r.numbered)!
  assert.equal(wrap.openingMode, 'written-optional'); assert.ok(wrap.sameDayAsPrevious)
  const loc = Object.fromEntries(seven.filter(r => r.location).map(r => [r.dayNumber, [r.date, r.location]]))
  assert.deepEqual(loc, { 27: ['2027-02-12', 'LGI Room'], 28: ['2027-02-16', 'LGI Room'] })
  assert.equal(seven.find(r => r.dayNumber === 26)!.location, '', 'Day 26 is in the usual classroom')
  assert.equal(rows('8th').filter(r => r.numbered && r.openingMode === 'written-required').length, 40)
  // Blanks stay blank: nothing is invented.
  assert.ok(rows('8th').every(r => r.gradingGuidance === '' && r.resources === '' && r.assessment === ''))
})

test('xlsx reader: refuses non-workbooks, encryption, DOCTYPE and decompression bombs; reads shared strings and flags formulas', () => {
  assert.throws(() => readXlsx(Buffer.from('not a zip at all, just text')), XlsxError)
  const part = (name: string, xml: string) => ({ name, data: Buffer.from(xml) })
  const base = [
    part('xl/workbook.xml', '<workbook><sheets><sheet name="6th Grade" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    part('xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
    part('xl/sharedStrings.xml', '<sst><si><t>Lesson / Activity</t></si><si><r><t>Fish &amp; </t></r><r><t>Chips</t></r><rPh><t>x</t></rPh></si></sst>'),
    part('xl/worksheets/sheet1.xml', '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="C2"><f>1+1</f><v>2</v></c></row></sheetData></worksheet>'),
  ]
  const book = readXlsx(zipFiles(base))
  assert.equal(book.sheets[0].rows[1][0].value, 'Fish & Chips')
  assert.equal(book.sheets[0].rows[1][2].value, 2); assert.equal(book.sheets[0].rows[1][2].formula, true)
  assert.equal(book.sheets[0].formulaCells, 1)
  const doctype = base.map(p => p.name === 'xl/workbook.xml' ? part(p.name, '<!DOCTYPE x [<!ENTITY a "aaaa">]><workbook/>') : p)
  assert.throws(() => readXlsx(zipFiles(doctype)), /DOCTYPE/)
  const encrypted = zipFiles(base); encrypted.writeUInt16LE(1, encrypted.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])) + 8)
  assert.throws(() => readXlsx(encrypted), /encrypted/i)
  // A bomb: 30 MB of zeros declared honestly — refused by the per-part limit before it is inflated.
  const zeros = Buffer.alloc(30 * 1024 * 1024)
  const bomb = zipFiles([...base, { name: 'xl/worksheets/sheet2.xml', data: zeros }])
  assert.ok(bomb.length < 200000 && deflateRawSync(zeros).length < 100000)
  const relsBomb = [...base.filter(p => !/workbook/.test(p.name)), part('xl/workbook.xml', '<workbook><sheets><sheet name="6th Grade" sheetId="1" r:id="rId1"/><sheet name="B" sheetId="2" r:id="rId2"/></sheets></workbook>'),
    part('xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>'), { name: 'xl/worksheets/sheet2.xml', data: zeros }]
  assert.throws(() => readXlsx(zipFiles(relsBomb)), /too large|compression bomb/)
})

async function setup() {
  const db = await freshDb()
  const [teacherRow] = await db.query("select id from app_users where username='demo.teacher'")
  const teacher = { id: teacherRow.id, role: 'teacher' } as SessionUser
  const cls = Object.fromEntries((await db.query('select id, campaign_grade from classrooms')).map(r => [r.campaign_grade, r.id as string])) as Record<Grade, string>
  return { db, teacher, cls }
}
const decisions = (importId: string, extra: Partial<ImportDecisions> = {}): ImportDecisions => ({
  importId, quarter: { name: 'Fixture Quarter', start: QUARTER.start, end: QUARTER.end, daysOff: QUARTER.daysOff }, grades: ['6th', '7th', '8th'], rows: {}, retire: [], ...extra,
})

test('import: preview stores the original workbook; apply creates stable items and templates; re-import creates no duplicates', async () => {
  const { db, teacher } = await setup()
  try {
    assert.equal(await curriculumReady(db), true)
    const bytes = buildFixtureWorkbook()
    const { id } = await db.tx(q => previewImport(q, teacher, 'Fixture_Pacing.xlsx', bytes))
    const [stored] = await db.query('select original_b64, byte_size from curriculum_imports where id=$1', [id])
    assert.ok(Buffer.from(stored.original_b64, 'base64').equals(bytes), 'the uploaded workbook is preserved byte for byte')
    const preview = await loadImport(db, teacher, id)
    assert.ok(Object.values(preview.parsed.plans).every(p => p!.rows.every(r => r.action === 'new')))
    assert.equal((await db.query('select count(*)::int n from curriculum_items'))[0].n, 0, 'preview writes no curriculum')
    const receipt = await db.tx(q => applyImport(q, teacher, decisions(id)))
    assert.deepEqual(Object.values(receipt.grades).map(g => g.created), [44, 45, 44])
    const [{ n, numbered, keys, templates }] = await db.query('select count(*)::int n, count(day_number)::int numbered, count(distinct curriculum_key)::int keys, count(template_id)::int templates from curriculum_items')
    assert.deepEqual([n, numbered, keys, templates], [133, 121, 133, 133])
    await assert.rejects(() => db.tx(q => applyImport(q, teacher, decisions(id))), /already applied/)
    // Same workbook again: everything matches, nothing new.
    const again = await db.tx(q => previewImport(q, teacher, 'Fixture_Pacing.xlsx', bytes))
    const p2 = await loadImport(db, teacher, again.id)
    assert.ok(Object.values(p2.parsed.plans).every(p => p!.rows.every(r => r.action === 'unchanged')))
    const r2 = await db.tx(q => applyImport(q, teacher, decisions(again.id)))
    assert.deepEqual(Object.values(r2.grades).map(g => g.created), [0, 0, 0])
    assert.equal((await db.query('select count(*)::int n from curriculum_items'))[0].n, 133)
    // An updated guide: a question edited, a title renamed, a row inserted. Matching is shown for review.
    const edited = buildFixtureWorkbook(s => {
      s.eighth[4].bell = 'Fixture question 8-5 (revised): explain a fictional concept twice.'
      s.eighth[6].title = 'Fixture 8th lesson 7 — Loops'
      s.seventh.splice(3, 0, { date: s.seventh[3].date, day: null, title: 'Assembly schedule note' })
    })
    const third = await db.tx(q => previewImport(q, teacher, 'Fixture_Pacing_v2.xlsx', edited))
    const p3 = (await loadImport(db, teacher, third.id)).parsed.plans
    const e8 = p3['8th']!.rows
    const revised = e8.find(r => r.title === 'Fixture 8th lesson 5')!
    assert.equal(revised.action, 'update'); assert.deepEqual(revised.changes.map(c => c.field), ['bellWork'])
    const renamed = e8.find(r => r.title === 'Fixture 8th lesson 7 — Loops')!
    assert.equal(renamed.action, 'review', 'a renamed row is a reviewed, low-confidence match')
    assert.equal(p3['7th']!.rows.filter(r => r.action === 'new').length, 1)
    const [before] = await db.query("select id, version, content->>'bellWork' as q from curriculum_items where title='Fixture 8th lesson 5'")
    await db.tx(q => applyImport(q, teacher, decisions(third.id, { rows: { [renamed.key]: { action: 'update' } } })))
    const [after] = await db.query("select version, content->>'bellWork' as q from curriculum_items where id=$1", [before.id])
    assert.equal(after.version, before.version + 1); assert.match(after.q, /revised/)
    const versions = await db.query('select version, content->>\'bellWork\' as q from curriculum_item_versions where item_id=$1 order by version', [before.id])
    assert.equal(versions.length, 2); assert.equal(versions[0].q, before.q, 'the earlier version is kept')
    assert.equal((await db.query("select count(*)::int n from curriculum_items where title like 'Fixture 8th lesson 7%'"))[0].n, 1, 'the renamed lesson updated in place')
    assert.equal((await db.query('select count(*)::int n from curriculum_items'))[0].n, 134)
  } finally { await db.close() }
})

