// Sprint 18 follow-up: the real pacing workbook's file format, rebuilt here with FICTIONAL content.
// The teacher's workbook (saved by Excel Online / the Open XML SDK) differs from the synthetic fixture in ways that
// broke the first import attempt:
//   - every XML element carries a namespace prefix (<x:sheet>, <x:c>), parts start with a byte-order mark, and the
//     workbook relationships use absolute targets (/xl/worksheets/sheet1.xml);
//   - Day # is text ("Day 1"); a Done checkbox column holds FALSE;
//   - no-response openings are written "N/A", "N/A — orientation", "N/A — exam day";
//   - Quarter Setup lists days off in their own column under a "DAYS OFF" heading, with a note elsewhere;
//   - flex days after the last lesson are open school days with no row; a wrap-up row has no date.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { zipFiles } from '../src/lib/sheets/xlsx-write.ts'
import { parsePacingWorkbook } from '../src/lib/curriculum/workbook.ts'
import { freshDb } from './helpers.ts'
import { previewImport, applyImport } from '../src/lib/curriculum/import.ts'
import { createPlan, loadPlan } from '../src/lib/curriculum/pacing.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const BOM = '﻿'
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const serial = (iso: string) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5)
type V = string | number | boolean | null | { f: string; v: number }
const col = (i: number) => String.fromCharCode(65 + i)
function sheetXml(rows: Record<number, V[]>) {
  const body = Object.entries(rows).map(([r, cells]) => `<x:row r="${r}">${cells.map((v, c) => {
    const ref = `${col(c)}${r}`
    if (v === null) return ''
    if (typeof v === 'boolean') return `<x:c r="${ref}" t="b"><x:v>${v ? 1 : 0}</x:v></x:c>`
    if (typeof v === 'number') return `<x:c r="${ref}"><x:v>${v}</x:v></x:c>`
    if (typeof v === 'object') return `<x:c r="${ref}"><x:f>${esc(v.f)}</x:f><x:v>${v.v}</x:v></x:c>`
    return `<x:c r="${ref}" t="inlineStr"><x:is><x:t xml:space="preserve">${esc(v)}</x:t></x:is></x:c>`
  }).join('')}</x:row>`).join('')
  return `${BOM}<?xml version="1.0" encoding="utf-8"?><x:worksheet xmlns:x="${NS}"><x:sheetData>${body}</x:sheetData></x:worksheet>`
}
const HEADER: V[] = ['Done', 'Date', 'Day #', 'World', 'Lesson / Activity', 'Bell Work', 'Success Looks Like', 'Learning Objective', 'Main Lesson', 'Assessment / Assignment', 'Standards — What This Means for Me', 'Teacher Notes']
const lesson = (date: string | null, day: string | null, world: string, title: string, bell: string, notes = ''): V[] =>
  [false, date ? { f: `'Quarter Setup'!C5+${serial(date) - serial('2027-01-05')}`, v: serial(date) } : null, day, world, title, bell, 'I can do the fictional thing.', 'Fictional objective.', 'Fictional main lesson.', 'N/A', null, notes]

export function realFormatWorkbook(): Buffer {
  const quarter = sheetXml({
    1: ['THE OASIS'],
    4: [null, '1  ·  SET YOUR QUARTER', null, null, '2  ·  DAYS OFF THIS QUARTER'],
    5: [null, 'Quarter start date', serial('2027-01-05'), null, serial('2027-01-08')],
    6: [null, 'Quarter end date', serial('2027-01-12')],
    7: [null, 'Total school days', { f: 'NETWORKDAYS(C5,C6,E5:E34)', v: 5 }],
    8: [null, 'Target lesson days', 3],
    18: [null, null, null, null, null, null, 'January 8', 'Teacher PD — no school'],
  })
  const seventh = sheetXml({
    1: ['7th Grade Computer Science'],
    3: [null, 'Total school days', null, { f: "'Quarter Setup'!C7", v: 5 }],
    7: HEADER,
    8: lesson('2027-01-05', 'Day 1', 'Boot Sector', 'Fictional Orientation', 'N/A — orientation'),
    9: lesson('2027-01-06', 'Day 2', 'Boot Sector', 'Fictional Podcast Day', 'What is one fictional idea?', 'LOCATION: LGI room — fictional podcast day.'),
    10: lesson('2027-01-07', 'Day 3', 'Boot Sector — Required Assessment', 'FICTIONAL MIDTERM EXAM', 'N/A — exam day'),
    11: [false, null, null, 'Quarter Flex / Wrap-Up', 'Makeups, Missing Work + Quarter Wrap-Up', 'What is one fictional skill you will keep?', 'I can finish my work.', null, null, null, null, 'Buffer / flex day — not counted as a planned lesson.'],
    12: [false, null, null, 'Additional Flex / Schedule Buffer'],
  })
  const sixth = sheetXml({
    7: ['Done', 'Date', 'Day #', 'World', 'Lesson / Activity', 'Opening Routine', 'Success Looks Like', 'Learning Objective', 'Main Lesson', 'Assessment / Assignment', 'Standards — What This Means for Me', 'Teacher Notes'],
    8: [false, serial('2027-01-05'), 'Day 1', 'Boot Sector', 'Fictional Class Setup', 'N/A', 'x', 'x', 'x', 'N/A'],
    9: [false, serial('2027-01-06'), 'Day 2', 'Boot Sector', 'Fictional Web Lesson', 'Typing.com', 'x', 'x', 'x', 'N/A'],
    10: [false, serial('2027-01-07'), 'Day 3', 'Boot Sector', 'Makeup Work — Fictional', 'Typing.com', 'x', 'x', 'x', 'N/A'],
    11: [false, serial('2027-01-11'), null, 'Boot Sector', 'Flex Day — Makeup, Review or Extension', 'Typing.com', 'x', 'x', 'x', 'N/A', null, 'FLEX — optional activity.'],
  })
  const sheets = [['Quarter Setup', quarter], ['6th Grade', sixth], ['7th Grade', seventh]] as const
  const wb = `${BOM}<?xml version="1.0" encoding="utf-8"?><x:workbook xmlns:x="${NS}"><x:sheets>${sheets.map(([n], i) => `<x:sheet name="${n}" sheetId="${i + 1}" r:id="Rs${i}" xmlns:r="${R}" />`).join('')}</x:sheets></x:workbook>`
  const rels = `${BOM}<?xml version="1.0" encoding="utf-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Type="${R}/worksheet" Target="/xl/worksheets/sheet${i + 1}.xml" Id="Rs${i}" />`).join('')}</Relationships>`
  return zipFiles([
    { name: 'xl/workbook.xml', data: Buffer.from(wb) },
    ...sheets.map(([, xml], i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: Buffer.from(xml) })),
    { name: 'xl/_rels/workbook.xml.rels', data: Buffer.from(rels) },
    { name: '[Content_Types].xml', data: Buffer.from(`${BOM}<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>`) },
  ])
}

test('real-format workbook: prefixed XML, "Day N" text, N/A openings, column days-off list, open flex days', () => {
  const wb = parsePacingWorkbook(realFormatWorkbook())
  assert.deepEqual(wb.sheetNames, ['Quarter Setup', '6th Grade', '7th Grade'])
  assert.equal(wb.quarter.start, '2027-01-05'); assert.equal(wb.quarter.end, '2027-01-12')
  assert.deepEqual(wb.quarter.daysOff, ['2027-01-08'])
  assert.equal(wb.quarter.daysOffSources['2027-01-08'], 'January 8: Teacher PD — no school')
  assert.equal(wb.quarter.instructionalDays, 5); assert.equal(wb.quarter.statedInstructionalDays, 5)
  const s7 = wb.grades['7th']!, s6 = wb.grades['6th']!
  assert.deepEqual(s7.rows.map(r => r.dayNumber), [1, 2, 3, null])
  assert.deepEqual(s7.rows.map(r => r.openingMode), ['other', 'written-required', 'other', 'written-optional'])
  assert.equal(s7.rows[1].location, 'LGI room')
  assert.equal(s7.rows[3].kind, 'flex'); assert.ok(s7.rows[3].tags.includes('wrap-up'))
  assert.deepEqual(s7.openDates, ['2027-01-11', '2027-01-12'])
  assert.equal(s7.counts.writtenRequired, 1)
  assert.ok(!wb.issues.some(i => i.level !== 'info' && i.grade === '7th'), JSON.stringify(wb.issues))
  assert.deepEqual(s6.rows.map(r => r.openingMode), ['none', 'typing', 'typing', 'typing'])
  assert.equal(s6.counts.makeup, 1, 'a flex day listing makeup as a use is not a makeup day')
  assert.equal(s6.counts.flex, 1)
})

test('real-format workbook: the undated wrap-up is suggested for the first open school day in a class plan', async () => {
  const db = await freshDb()
  const [t] = await db.query("select id from app_users where username='demo.teacher'")
  const teacher = { id: t.id, role: 'teacher' } as SessionUser
  const [c7] = await db.query("select id from classrooms where campaign_grade='7th' limit 1")
  const { id } = await db.tx(q => previewImport(q, teacher, 'Real_Format.xlsx', realFormatWorkbook()))
  const r = await db.tx(q => applyImport(q, teacher, { importId: id, quarter: { name: 'Fictional', start: '2027-01-05', end: '2027-01-12', daysOff: ['2027-01-08'] }, grades: ['7th'], rows: {}, retire: [] }))
  await db.tx(q => createPlan(q, teacher, c7.id, r.quarterId))
  const plan = await loadPlan(db, teacher, c7.id, '2027-01-11')
  assert.deepEqual(plan.entries!.map(e => e.plannedDate), ['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-11'])
  assert.equal(plan.standing!.today[0]?.kind, 'flex')
})
