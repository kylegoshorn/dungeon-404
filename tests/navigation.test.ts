import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import {
  teacherGroups,
  studentGroups,
  studentPrimary,
  teacherToolbar,
  cockpitToolbar,
} from '../src/components/navigation/groups.ts'

// Every functional destination of the pre-simplification teacher menu (the planned placeholder
// "Classroom Display Tools" was not a destination). Each must still be reachable from the menu.
const PREVIOUS_TEACHER_DESTINATIONS = [
  '/teacher', '/teacher/quick-actions', '/teacher/activity', '/teacher/rosters', '/teacher/seating', '/teacher/seating?mode=xp',
  '/teacher/roster-import', '/teacher/xp-import', '/teacher/help', '/teacher/students', '/teacher/accounts', '/teacher/cfu',
  '/teacher/cfu#curriculum', '/teacher/cfu#question-bank', '/teacher/objectives', '/teacher/curriculum', '/teacher/pacing',
  '/teacher/lessons', '/teacher/bell-work', '/teacher/grading', '/teacher/grading/export', '/teacher/grading/canvas',
  '/teacher/reports', '/teacher/east-time', '/teacher/projects', '/teacher/broadcast', '/teacher/showcase', '/teacher/awards',
  '/teacher/legends', '/teacher/campaign', '/teacher/campaign#floors', '/teacher/studio?kind=boss', '/teacher/events',
  '/teacher/rewards', '/teacher/studio?kind=achievement', '/teacher/studio?kind=companion', '/teacher/progress',
  '/teacher/cfu#history', '/teacher/activity#recent-xp', '/teacher/rankings', '/teacher/leaderboards', '/teacher/studio',
  '/teacher/quarter-setup', '/teacher/campaign#seasons', '/teacher/season-control', '/teacher/artwork', '/teacher/audit',
  '/teacher/settings', '/teacher/security', '/display', '/display/checkpoint', '/teacher/timer',
]
const root = path.join(import.meta.dirname, '..')
const SECTIONS = ['quick-actions', 'projects', 'progress', 'rankings', 'accounts', 'artwork'] // served by teacher/[section]
const routeExists = (href: string) => {
  const p = new URL(href, 'https://x.invalid').pathname
  if (existsSync(path.join(root, 'src/app', p, 'page.tsx'))) return true
  const m = p.match(/^\/teacher\/([^/]+)$/)
  if (m && SECTIONS.includes(m[1])) return true
  const w = p.match(/^\/teacher\/workspace\/([^/]+)$/)
  return Boolean(w && new RegExp(`\\b${w[1]}: \\{`).test(readFileSync(path.join(root, 'src/app/teacher/workspace/[slug]/page.tsx'), 'utf8')))
}

test('teacher navigation: six daily workspaces, then a quieter Settings & Administration area', () => {
  assert.deepEqual(teacherGroups.map(g => g.name), ['Command Center', 'My Classes', 'Curriculum & Pacing', 'Bell Work & Reports', 'East Time', 'Dungeon Management', 'Settings & Administration'])
  assert.deepEqual(teacherGroups.map(g => Boolean(g.secondary)), [false, false, false, false, false, false, true])
  assert.equal(teacherGroups[0].hub, '/teacher', 'Command Center is the landing page')
  for (const g of teacherGroups) {
    assert.ok(g.hub && routeExists(g.hub), `${g.name} has a working hub`)
    assert.ok(g.items.length > 0 && g.items.every(([, href]) => href), `${g.name}: no placeholder entries`)
  }
  assert.deepEqual(new Set(teacherGroups.map(g => g.icon)).size, teacherGroups.length)
  assert.deepEqual(teacherGroups.find(g => g.name === 'East Time')!.items.map(([l]) => l), ['Today', 'Display', 'History', 'Roster', 'Core Teachers & Accounts', 'Team Settings', 'Email Settings'])
  assert.deepEqual(teacherGroups.flatMap(g => g.items).find(([label]) => label === 'Timers')?.slice(0, 2), ['Timers', '/teacher/timer'])
})

test('every previous teacher destination is still in the menu, and every menu entry is a real route', () => {
  const hrefs = teacherGroups.flatMap(g => g.items.map(([, href]) => href!))
  for (const old of PREVIOUS_TEACHER_DESTINATIONS) assert.ok(hrefs.includes(old), `missing ${old}`)
  for (const href of hrefs) {
    assert.match(href, /^\/(teacher|display)([/?#]|$)/)
    assert.ok(routeExists(href), `no route for ${href}`)
  }
  for (const added of ['/teacher/grading/canvas-mapping', '/teacher/curriculum/dashboard', '/teacher/bell-display', '/teacher/xp', '/teacher/grading/gemini']) assert.ok(hrefs.includes(added))
})

test('daily tasks are one click from their workspace; email settings stay off the East Time Today tab', () => {
  const within = (label: string, group: string) => assert.ok(teacherGroups.find(g => g.name === group)!.items.some(([l]) => l === label), `${label} in ${group}`)
  within('Seating Chart', 'My Classes'); within('Timers', 'Command Center'); within('Live CFU', 'Command Center'); within('Bell Work & Display', 'Command Center'); within('XP', 'My Classes')
  within('Project Help', 'My Classes'); within('Import or Update Pacing Guide', 'Curriculum & Pacing'); within('Class Pacing', 'Curriculum & Pacing')
  within('Weekly Bell Work Export', 'Bell Work & Reports')
  for (const l of ['Earlier Grading Records', 'Earlier Grading Batches', 'Gemini CSV', 'Local Canvas Mapping', 'Canvas Grade Export']) within(l, 'Settings & Administration') // optional, out of the weekly routine
  const today = readFileSync(path.join(root, 'src/app/teacher/today-classroom.tsx'), 'utf8')
  for (const action of ['Preview classroom display', 'Open seating chart', 'Start timer', 'Launch CFU', 'Typing.com']) assert.ok(today.includes(action), action)
  const page = readFileSync(path.join(root, 'src/app/teacher/east-time/page.tsx'), 'utf8')
  const todayTab = page.slice(page.indexOf('async function TodayTab'), page.indexOf('async function RosterTab'))
  assert.ok(!/mail\.settings|mail\.key|notify\.queue|allowed_domain/.test(todayTab), 'advanced email settings are not on the Today tab')
  assert.ok(page.includes('Create your first team'))
})

test('crawler navigation exposes every group and only crawler destinations or sign out', () => {
  assert.deepEqual(
    studentGroups.map((g) => g.name),
    [
      'Overview',
      'Character',
      'Adventure',
      'Learning',
      'Entertainment',
      'Collection',
      'Rankings',
      'Profile',
    ],
  )
  for (const [, href] of studentGroups.flatMap((g) => g.items))
    assert.match(href!, /^(\/crawler([/?#]|$)|logout$)/)
})
test('each destination has one canonical navigation entry per role', () => {
  for (const groups of [teacherGroups, studentGroups]) {
    const urls = groups
      .flatMap((g) => g.items.map(([, href]) => href))
      .filter(Boolean)
    assert.equal(new Set(urls).size, urls.length)
  }
})

test('top toolbar: six daily workspaces (Curriculum added); East Time ignores the CS class period; Gemini CSV is the school file', () => {
  assert.deepEqual(teacherToolbar.map(([l]) => l), ['Display', 'Bell Work', 'XP', 'CFU', 'Curriculum', 'East Time'])
  for (const [, href] of teacherToolbar) assert.ok(routeExists(href), href)
  assert.deepEqual(teacherToolbar.map(([, , , scoped]) => scoped), [false, true, true, true, false, false])
  assert.deepEqual(teacherToolbar.map(t => t[4]), ['Display', 'Bell', 'XP', 'CFU', 'Curric', 'East'], 'short labels for narrow phones')
  assert.equal(teacherToolbar[3][1], '/teacher/cfu')
  const gem = teacherGroups.flatMap(g => g.items).find(([l]) => l === 'Gemini CSV')!
  assert.equal(gem[1], '/teacher/grading/gemini', 'the older nine-column school CSV is still reachable')
  const page = readFileSync(path.join(root, 'src/app/teacher/grading/gemini/page.tsx'), 'utf8')
  assert.ok(page.includes('SchoolGeminiCsv') && page.includes('/teacher/grading/canvas-mapping') && page.includes('/teacher/grading/export'))
  assert.ok(readFileSync(path.join(root, 'src/app/teacher/grading/school-csv.tsx'), 'utf8').includes('action="/teacher/grading/gemini-csv"'))
  const tabs = (f: string) => readFileSync(path.join(root, f), 'utf8')
  // Timers: no tabs, no class bar; the timer itself is the page, with one projector link.
  const timer = tabs('src/app/teacher/timer/page.tsx')
  assert.ok(!timer.includes('WorkspaceTabs') && !timer.includes('ClassBar') && timer.includes('projectorHref') && timer.includes('roomKey') && !timer.includes('ChooseClass'))
  assert.match(tabs('src/app/teacher/bell-display/page.tsx'), /'Today’s Lesson'\], \['customize', 'Customize Display'\], \['responses', 'Responses'\]/)
  assert.match(tabs('src/app/teacher/xp/page.tsx'), /\['upload', 'Weekly Upload'\], \['classes', 'Students'\], \['seating', 'Seating Chart'\]/)
  assert.match(tabs('src/app/teacher/east-time/page.tsx'), /\['today', 'Today'\], \['display', 'Display'\], \['history', 'History'\], \['manage', 'Manage'\]/)
  const shell = tabs('src/components/navigation/shell.tsx')
  assert.ok(shell.includes("localStorage.setItem('d404.sidebar'") && shell.includes('aria-label="Daily tools"'))
})

test('cross-grade home omits classroom selectors and links to closure settings',()=>{
 const shell=readFileSync(path.join(root,'src/components/navigation/shell.tsx'),'utf8')
 assert.ok(shell.includes("path !== '/teacher' && path !== '/teacher/display'"))
 const schedule=readFileSync(path.join(root,'src/app/teacher/home-schedule.tsx'),'utf8')
 assert.ok(schedule.includes('href="/teacher/curriculum/dashboard#missed-days"'))
})


test('cockpit workflow links reach existing authorized workspaces', () => {
  assert.deepEqual(cockpitToolbar.map(([label]) => label), ['Morning Setup', 'Teach Live', 'CFU', 'Broadcast', 'Timer'])
  for (const [, href] of cockpitToolbar) assert.ok(routeExists(href), href)
  // Phase G: Teach Live chooses the scheduled class itself (automatic selection); the toolbar link carries no class.
  // A carried ?c= would read as a manual override. Manual choice and return to automatic: tests/auto-class.test.ts.
  assert.equal(cockpitToolbar.find(([label]) => label === 'Teach Live')?.[3], false)
  assert.equal(cockpitToolbar.find(([label]) => label === 'Teach Live')?.[1], '/teacher/teach-live')
})


test('student quick navigation uses existing student routes and preserves the full menu', () => {
  assert.deepEqual(studentPrimary.map(([label]) => label), ['Today', 'Crawler', 'Activities', 'Collection', 'Profile'])
  const destinations = new Set(studentGroups.flatMap(group => group.items.map(([,href]) => href)))
  assert.ok(studentPrimary.every(([,href]) => destinations.has(href)))
})

test('Today is classwork; the character has its own page with nothing above it', () => {
  const page = readFileSync(path.join(root, 'src/app/crawler/page.tsx'), 'utf8'), me = readFileSync(path.join(root, 'src/app/crawler/identity/page.tsx'), 'utf8')
  assert.match(page, /<BellWork\s*\/>\s*<LiveCheckpoint\s*\/>\s*<header className="td-head"/)
  assert.equal((page.match(/<LiveCheckpoint\s*\/>/g) ?? []).length, 1)
  assert.ok(!page.includes('cx-stage'), 'no character stage on Today')
  assert.match(me, /<div className="cx"[^\n]*>\s*\{\/\*[^]*?\*\/\}\s*<section className="cx-stage"/, 'the character is the first thing on its page')
  assert.ok(!/BellWork|LiveCheckpoint/.test(me))
  assert.equal(studentPrimary[1][1], '/crawler/identity')
})
test('students get one navigation: quick links plus the full Menu, never a second sidebar', () => {
  const shell = readFileSync(path.join(root, 'src/components/navigation/shell.tsx'), 'utf8')
  assert.match(shell, /\{teacher && <aside className="workspace-rail">/)
  assert.equal((shell.match(/className="workspace-rail"/g) ?? []).length, 1)
  assert.match(shell, /aria-label="Menu"/)
})
