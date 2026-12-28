// PROGRESSION PLANNING · the curriculum data agrees with the repository, so that only the points are assumed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ASSUMED, BELL_LESSONS, BOSS_LESSONS, bossDays, classDay, DAYS, Q3, quarterWork, WEEKS, WORK } from './prepared/progression/curriculum.ts'
import { worldPlan } from './prepared/progression/weeks.ts'
import { buildFixtureWorkbook, eighthRows, QUARTER, quarterDates, seventhRows, sixthRows } from './fixtures/pacing-workbook.ts'
import { parsePacingWorkbook } from '../src/lib/curriculum/workbook.ts'
import { BOSS_CHECKPOINTS } from '../src/lib/curriculum/boss.ts'
import type { Grade } from '../src/lib/achievements/rules.ts'

const GRADES: Grade[] = ['6th', '7th', '8th'], rows = { '6th': sixthRows(), '7th': seventhRows(), '8th': eighthRows() }
test('dates, class days, lesson days and boss days are the documented ones', () => {
  assert.deepEqual([Q3.start, Q3.end, Q3.closed], [QUARTER.start, QUARTER.end, QUARTER.daysOff]); assert.deepEqual(DAYS, quarterDates()); assert.equal(DAYS.length, 44); assert.equal(WEEKS.length, 10)
  for (const g of GRADES) {
    assert.deepEqual(BOSS_LESSONS[g], BOSS_CHECKPOINTS[g])
    for (const r of rows[g]) if (r.day) assert.equal(DAYS[classDay(g, r.day) - 1], r.date, `${g} day ${r.day}`)
  }
})
test('Bell Work days are the days with required written Bell Work', () => {
  const book = parsePacingWorkbook(buildFixtureWorkbook())
  for (const g of GRADES) assert.deepEqual(BELL_LESSONS[g], book.grades[g]!.rows.filter(r => r.numbered && r.openingMode === 'written-required').map(r => r.dayNumber))
  assert.deepEqual(GRADES.map(g => BELL_LESSONS[g].length), [0, 35, 40])
})
test('every graded piece of work is a lesson of the repository\'s curriculum', () => {
  const bank = JSON.parse(readFileSync('db/curriculum/OASIS_CFU_Question_Bank_All_Grades.json', 'utf8')).lessons as { grade: number; lesson_title: string }[], plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '')
  const other: Record<string, string> = { 'Designing Algorithms': 'designing algorithms', 'Shared 8th-Grade Project': 'shared 8thgrade project', 'App Planning': 'app design', 'App Creation': 'app design', 'Cybersecurity Essentials': 'cybersecurity essentials', 'OMS: The Final Breach': 'the final breach', 'Sorting & Filtering': 'sorting filtering' }
  for (const g of GRADES) { const titles = bank.filter(l => l.grade === Number(g[0])).map(l => plain(l.lesson_title)); for (const [, , t] of WORK[g]) assert.ok(titles.some(x => x.includes(plain(other[t] ?? t).trim())), `${g} ${t}`) }
})
test('Kyle\'s three statements about the grades hold in every assumed set', () => {
  for (const a of Object.values(ASSUMED)) {
    const work = GRADES.map(g => quarterWork(g, a)), count = (k: string) => work.map(w => w.filter(o => o.kind === k).length)
    assert.ok(a.points['6th'].assignment > a.points['8th'].assignment && a.points['6th'].assignment > a.points['7th'].assignment, 'larger values in grade 6')
    const projects = count('project'); assert.ok(projects[1] > projects[0] && projects[1] > projects[2], `more projects in grade 7: ${projects}`); const exits = count('exit'); assert.ok(exits[2] > exits[0] && exits[2] > exits[1], `more exit tickets in grade 8: ${exits}`)
    assert.ok(work.every(w => new Set(w.map(o => o.id)).size === w.length && w.every(o => DAYS.includes(o.date))))
  }
})
test('worlds end with each grade\'s own boss day', () => { assert.deepEqual(GRADES.map(g => worldPlan(WEEKS, bossDays(g)).map(w => w.bossWeek)), [[3, 6, 10], [3, 7, 10], [2, 6, 10]]) })
