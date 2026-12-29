// The one lock order, read off the real statements. Each of the 25 changes runs once in every situation it can happen in, and every
// lock it takes is written down. Required, for all of them alike:
//   student names → the teacher's calendar → quarters → the Cookbook order → lessons → classes → class displays → class lists →
//   Bell Work sessions → a student's place in a session → an XP request → students
// and inside one group always in the same order (class ID). Two changes that both follow this can wait for each other, never deadlock.
// Runs on PGlite as well: one connection is enough. Fictional data.
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { matrixWorld, OPEN, OPS, type Base } from './fixtures/calendar-ops.ts'
import type { Queryable } from '../src/lib/db.ts'

const GROUPS = ['student-group:', 'academic-calendar:', 'quarters', 'cookbook-seq:', 'lessons', 'pacing:', 'lesson-display:', 'bell-roster:', 'sessions', 'session list', 'xp-request:', 'students']
const ROWS: Record<string, string> = { curriculum_quarters: 'quarters', curriculum_items: 'lessons', students: 'students', app_users: 'students', bell_sessions: 'sessions', bell_roster: 'session list' }
/** The lock one statement asks for: [group, key]. Rows count from the first statement that locks or writes them; a student row
 *  counts only when the student was there before (nobody else can hold the row of an account that this change has just created). */
function lock(sql: string, args: unknown[], known: Set<string>): [string, string] | null {
  if (/pg_advisory_xact_lock/.test(sql)) {
    const all = args.map(String), prefix = /'([a-z-]+:)'/.exec(sql)?.[1] ?? all.find(x => /^[a-z-]+:$/.test(x)), rest = all.filter(x => x !== prefix).join(',')
    return prefix ? [prefix, rest] : [/^[a-z-]+:/.exec(rest)?.[0] ?? '?', rest.replace(/^[a-z-]+:/, '')]
  }
  const t = /^\s*(?:update|delete from)\s+(?:public\.)?"?([a-z_]+)/i.exec(sql)?.[1] ?? (/\bfor (?:no key )?update|\bfor share/i.test(sql) ? /\bfrom\s+([a-z_]+)/i.exec(sql)?.[1] : undefined)
  if (!t || !ROWS[t]) return null
  if (ROWS[t] !== 'students') return [ROWS[t], '']
  const id = args.flat().map(String).filter(x => known.has(x)).sort()[0]
  return id ? ['students', id] : null
}

test('every change takes its locks in the one order, and classes always by class ID', async () => {
  const w = await matrixWorld(), wrong: string[] = [], seenGroups = new Set<string>(); let runs = 0
  try {
    for (const base of ['morning', 'prepared', 'day off', 'opened'] as Base[]) {
      if (base === 'opened') await w.now(OPEN)
      for (const o of OPS.filter(x => x.bases.includes(base))) {
        await w.restore(base); const run = await o.ready(w); await w.restore(base)
        const taken: [string, string][] = [], known = new Set((await w.db.query<{ id: string }>('select id::text from app_users')).map(r => r.id))
        await w.db.tx(q => run({ ...q, query: (sql: string, args: unknown[] = []) => { const l = lock(sql, args, known); if (l && !taken.some(t => t[0] === l[0] && t[1] === l[1])) taken.push(l); return q.query(sql, args) } } as Queryable)).catch(e => { if (e.code) throw e })
        runs++; for (const t of taken) seenGroups.add(t[0])
        if (process.env.TRACE_LOG) console.log(`${base}: ${o.name}: ${taken.map(t => t[0] + (t[1] ? t[1].slice(0, 4) : '')).join(' → ')}`)
        for (let i = 1; i < taken.length; i++) {
          const [a, b] = [taken[i - 1], taken[i]], [ra, rb] = [GROUPS.indexOf(a[0]), GROUPS.indexOf(b[0])]
          if (ra < 0 || rb < 0 || rb < ra || (rb === ra && b[1] < a[1])) wrong.push(`${base}: ${o.name}: ${a.join('')} was taken before ${b.join('')}`)
        }
      }
    }
  } finally { await w.db.close(); mock.timers.reset() }
  assert.deepEqual(wrong, []); assert.ok(runs >= OPS.length)
  for (const g of ['academic-calendar:', 'quarters', 'cookbook-seq:', 'lessons', 'pacing:', 'lesson-display:', 'bell-roster:']) assert.ok(seenGroups.has(g), `${g} was seen`)
})
