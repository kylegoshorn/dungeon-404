// Local-only Canvas mapping and grade file (fictional data). Pure browser logic; no server involvement.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  parseGradebook, suggestMappings, validateMapping, mappingFile, readMappingFile, parseGeminiMarkdown, matchGemini,
  approvedCanvasRows, buildCanvasCsv, cleanGrade, sectionPeriod, splitCanvasName, type DungeonStudent,
} from '../src/lib/grading/canvas-local.ts'

const GB = [
  'Student,ID,SIS User ID,SIS Login ID,Section,Bell Work Week 3 (90123),Current Score',
  '    Points Possible,,,,,10,',
  '"Quillfeather, Avery",1001,S1001,aq1001,Period 3 Computer Science,,',
  '"Pebblestone, Jordan Lee",1002,S1002,jp1002,Period 3 Computer Science,,',
  '"Moonwhistle, Riley",1003,S1003,rm1003,P5 Computer Science,,',
  '"Morrow, Riley",1004,S1004,rm1004,P5 Computer Science,,',
  '"Student, Test",9999,,,Period 3 Computer Science,,',
].join('\r\n')
const d = (id: string, firstName: string, lastInitial: string, period: string, extra: Partial<DungeonStudent> = {}): DungeonStudent =>
  ({ id, firstName, lastInitial, grade: '8th', period, submitted: 4, required: 5, excused: 0, missing: 1, ...extra })
const roster = [d('u-avery', 'Avery', 'Q', '3'), d('u-jordan', 'Jordan', 'P', '3'), d('u-riley1', 'Riley', 'M', '5'), d('u-riley2', 'Riley', 'M', '5')]

test('Canvas gradebook: identity columns, points row and test student skipped, names split locally', () => {
  const gb = parseGradebook(GB)
  assert.deepEqual(gb.assignments, ['Bell Work Week 3 (90123)'])
  assert.equal(gb.students.length, 4)
  assert.deepEqual(splitCanvasName('Pebblestone, Jordan Lee'), { firstName: 'Jordan', lastName: 'Pebblestone', lastInitial: 'P' })
  assert.equal(sectionPeriod('Period 3 Computer Science'), '3'); assert.equal(sectionPeriod('P05 CS'), '5'); assert.equal(sectionPeriod('4th Period'), '4'); assert.equal(sectionPeriod('Computer Science'), null)
  assert.throws(() => parseGradebook('Name,ID\r\nx,1'), /Not a Canvas gradebook/)
  assert.throws(() => parseGradebook(GB + '\r\n"Dup, A",1001,,,P3,,'), /appears twice/)
})

test('suggestions only for unique first name + last initial + period; collisions need manual review', () => {
  const s = suggestMappings(parseGradebook(GB), roster)
  assert.equal(s.find(x => x.canvas.id === '1001')!.suggestion, 'u-avery')
  assert.equal(s.find(x => x.canvas.id === '1002')!.suggestion, 'u-jordan')
  for (const id of ['1003', '1004']) { const r = s.find(x => x.canvas.id === id)!; assert.equal(r.suggestion, null); assert.match(r.reason, /Several/) }
})

test('mapping file is one-to-one and round-trips', () => {
  const e = [{ canvasId: '1001', sisUser: 'S1001', sisLogin: 'aq1001', student: 'Quillfeather, Avery', section: 'P3', dungeonId: 'u-avery' }]
  assert.deepEqual(readMappingFile(JSON.stringify(mappingFile(e))), e)
  assert.throws(() => validateMapping([...e, { ...e[0], canvasId: '1002' }]), /two Canvas students/)
  assert.throws(() => readMappingFile('{"kind":"other"}'), /Not a Dungeon 404/)
})

test('Gemini Markdown parsed; duplicate names are never assigned', () => {
  const md = ['Some intro text', '| Student | Period | Days Completed | Canvas Grade | Effort / Integrity Flags |', '|---|---|---|---|---|',
    '| Avery Q. | 3 | 4/5 | 8 | none |', '| **Riley M.** | 5 | 5/5 | 10 | possible copied text |', '| Jordan P. | 3 | 0/5 | EX | |'].join('\n')
  const rows = parseGeminiMarkdown(md)
  assert.equal(rows.length, 3); assert.equal(rows[1].firstName, 'Riley'); assert.equal(rows[1].flags, 'possible copied text')
  const m = matchGemini(rows, roster, '8th')
  assert.equal(m[0].dungeonId, 'u-avery'); assert.equal(m[1].dungeonId, null); assert.match(m[1].problem, /share/)
  assert.equal(matchGemini(rows, roster, '7th')[0].dungeonId, null)
})

test('grades: 0–10 or EX only', () => {
  assert.equal(cleanGrade(' ex '), 'EX'); assert.equal(cleanGrade('10'), '10'); assert.equal(cleanGrade('7.50'), '7.5'); assert.equal(cleanGrade('0'), '0')
  for (const bad of ['11', '-1', 'A', '9/10', '']) assert.throws(() => cleanGrade(bad))
})

test('Canvas CSV: exact identity columns, original assignment header, Points Possible 10, approved rows sorted by last name', () => {
  const csv = buildCanvasCsv(parseGradebook(GB), 'Bell Work Week 3 (90123)', [{ canvasId: '1001', grade: '8' }, { canvasId: '1002', grade: 'EX' }])
  assert.equal(csv, [
    'Student,ID,SIS User ID,SIS Login ID,Section,Bell Work Week 3 (90123)',
    'Points Possible,,,,,10',
    '"Pebblestone, Jordan Lee",1002,S1002,jp1002,Period 3 Computer Science,EX',
    '"Quillfeather, Avery",1001,S1001,aq1001,Period 3 Computer Science,8', ''].join('\r\n'))
  assert.throws(() => buildCanvasCsv(parseGradebook(GB), 'Bell Work Week 3 (90123)', [{ canvasId: '5555', grade: '8' }]), /not in this gradebook/)
  assert.throws(() => buildCanvasCsv(parseGradebook(GB), 'Bell Work Week 3 (90123)', [{ canvasId: '1001', grade: '12' }]))
  assert.throws(() => buildCanvasCsv(parseGradebook(GB), 'Current Score', []), /assignment/)
})

test('only persisted, current, unambiguous 10-point approvals are eligible for Canvas export', () => {
  const row = {id:'s1',classroomId:'c1',grade:'8th',points:8,maxPoints:10,stale:false}
  assert.deepEqual(approvedCanvasRows({'1001':'s1'}, [row], '8th'), {rows:[{canvasId:'1001',grade:'8'}],blocked:[]})
  for (const candidate of [{...row,stale:true},{...row,points:null},{...row,maxPoints:20}]) {
    assert.equal(approvedCanvasRows({'1001':'s1'}, [candidate], '8th').rows.length, 0)
    assert.equal(approvedCanvasRows({'1001':'s1'}, [candidate], '8th').blocked.length, 1)
  }
  assert.equal(approvedCanvasRows({'1001':'s1'}, [row,{...row,classroomId:'c2'}], '8th').blocked.length, 1)
  assert.equal(approvedCanvasRows({'1001':'s1'}, [row], '7th').rows.length, 0)
  assert.equal(approvedCanvasRows({'1001':'s1','1002':'s1'}, [row], '8th').rows.length, 0)
  const mismatch = parseGradebook(GB.replace('Points Possible,,,,,10,', 'Points Possible,,,,,20,'))
  assert.throws(() => buildCanvasCsv(mismatch, 'Bell Work Week 3 (90123)', [{canvasId:'1001',grade:'8'}]), /10-point/)
})

test('Canvas files and mappings stay local; only season and week request saved approvals', () => {
  const client = readFileSync('src/app/teacher/grading/canvas-mapping/client.tsx', 'utf8')
  const lib = readFileSync('src/lib/grading/canvas-local.ts', 'utf8')
  for (const src of [client, lib]) assert.doesNotMatch(src.replace(/\/\/.*$/gm, ''), /\bfetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB/)
  assert.doesNotMatch(client, /@\/app\/actions/ )
  assert.match(client, /loadApprovedGrades\(seasonId, week\)/)
  assert.equal((client.match(/loadApprovedGrades\(/g) ?? []).length, 1)
  assert.doesNotMatch(lib, /^import /m)
})
