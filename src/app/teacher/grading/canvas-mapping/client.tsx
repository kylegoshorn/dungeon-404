'use client'
// Runs entirely in the browser: files are read with FileReader and results are downloaded as Blobs.
// Only the selected season and week are sent to load saved approvals; Canvas data stays local.
import { useMemo, useState } from 'react'
import {
  approvedCanvasRows, buildCanvasCsv, mappingFile, parseGradebook, readMappingFile, suggestMappings,
  type DungeonStudent, type Gradebook, type MappingEntry,
} from '@/lib/grading/canvas-local'
import { loadApprovedGrades } from './approved'

const readFile = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsText(f) })
function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const label = (d: DungeonStudent) => `${d.firstName} ${d.lastInitial}. · ${d.grade} P${d.period}`

export function CanvasMapping({ roster, week, seasonId }: { roster: DungeonStudent[]; week: number; seasonId: string }) {
  const [grade, setGrade] = useState<'7th' | '8th'>('8th')
  const [gb, setGb] = useState<Gradebook | null>(null)
  const [assignment, setAssignment] = useState('')
  const [map, setMap] = useState<Record<string, string>>({})          // canvasId → dungeonId (teacher-confirmed)
  const [err, setErr] = useState('')
  const people = useMemo(() => roster.filter(d => d.grade === grade), [roster, grade])
  const byId = useMemo(() => new Map(roster.map(d => [d.id, d])), [roster])
  const suggestions = useMemo(() => (gb ? suggestMappings(gb, people) : []), [gb, people])
  const canvasFor = useMemo(() => new Map(Object.entries(map).map(([c, d]) => [d, c])), [map])
  const used = new Set(Object.values(map))

  const guard = (fn: () => void | Promise<void>) => async () => { setErr(''); try { await fn() } catch (e) { setErr((e as Error).message) } }
  const loadGradebook = (f?: File) => f && guard(async () => {
    const g = parseGradebook(await readFile(f)); setGb(g); setAssignment(g.assignments.find(a => new RegExp(`week\\s*${week}\\b`, 'i').test(a)) ?? '')
  })()
  const loadMapping = (f?: File) => f && guard(async () => {
    const entries = readMappingFile(await readFile(f))
    const known = new Set(gb?.students.map(s => s.id) ?? [])
    setMap(Object.fromEntries(entries.filter(e => byId.has(e.dungeonId) && (!gb || known.has(e.canvasId))).map(e => [e.canvasId, e.dungeonId])))
  })()
  const acceptSuggestions = () => setMap(m => {
    const next = { ...m }; const taken = new Set(Object.values(next))
    for (const s of suggestions) if (s.suggestion && !next[s.canvas.id] && !taken.has(s.suggestion)) { next[s.canvas.id] = s.suggestion; taken.add(s.suggestion) }
    return next
  })
  const saveMapping = guard(() => {
    if (!gb) throw new Error('Load the Canvas gradebook first')
    const entries: MappingEntry[] = Object.entries(map).map(([canvasId, dungeonId]) => {
      const s = gb.students.find(x => x.id === canvasId)!
      return { canvasId, sisUser: s.sisUser, sisLogin: s.sisLogin, student: s.student, section: s.section, dungeonId }
    })
    download(`Dungeon404_Canvas_Mapping_${grade}.json`, JSON.stringify(mappingFile(entries), null, 2), 'application/json')
  })
  const exportCsv = guard(async () => {
    if (!gb) throw new Error('Load the Canvas gradebook first')
    if (!assignment) throw new Error('Choose the Bell Work assignment column')
    const current = await loadApprovedGrades(seasonId, week)
    const {rows, blocked} = approvedCanvasRows(map, current, grade)
    if (blocked.length) throw new Error(`${blocked.length} mapped student(s) cannot be exported: ${[...new Set(blocked)].join('; ')}. Review the Weekly Grading Center and mapping.`)
    if (!rows.length) throw new Error('Map at least one student with a current approved weekly grade')
    const csv = buildCanvasCsv(gb, assignment, rows)
    download(`Canvas_Bell_Work_Week_${week}_Grade_${grade[0]}.csv`, csv, 'text/csv;charset=utf-8')
  })

  return <div className="stack">
    {err && <p className="notice err" role="alert">{err}</p>}
    <section className="panel stack" aria-labelledby="cm1">
      <h2 id="cm1">1 · Canvas gradebook (stays on this computer)</h2>
      <div className="row" style={{ gap: '.8rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label>Grade <select value={grade} onChange={e => { setGrade(e.target.value as '7th' | '8th'); setMap({}) }}><option value="7th">7th grade</option><option value="8th">8th grade</option></select></label>
        <label>Gradebook export (.csv) <input type="file" accept=".csv,text/csv" onChange={e => loadGradebook(e.target.files?.[0])} /></label>
        {gb && <label>Assignment <select value={assignment} onChange={e => setAssignment(e.target.value)}><option value="">Choose…</option>{gb.assignments.map(a => <option key={a}>{a}</option>)}</select></label>}
      </div>
      {gb && <p className="muted">{gb.students.length} Canvas students read. The column header is kept exactly, including Canvas&apos;s assignment ID.</p>}
    </section>

    {gb && <section className="panel stack" aria-labelledby="cm2">
      <h2 id="cm2">2 · Match Canvas students to Dungeon 404 students</h2>
      <p className="muted">Nothing is matched automatically. Suggestions appear only when exactly one {grade} student has the same first name, last initial and period. Confirm each one, choose the others by hand, and save the mapping file to reuse next week.</p>
      <div className="row" style={{ gap: '.6rem', flexWrap: 'wrap' }}>
        <button className="btn" type="button" onClick={acceptSuggestions}>Use all unique suggestions</button>
        <label className="btn ghost">Load saved mapping <input type="file" accept=".json,application/json" hidden onChange={e => loadMapping(e.target.files?.[0])} /></label>
        <button className="btn" type="button" onClick={saveMapping}>Save mapping file</button>
      </div>
      <table className="table"><thead><tr><th>Canvas student</th><th>Section</th><th>Dungeon 404 student</th><th>Note</th></tr></thead><tbody>
        {suggestions.map(s => <tr key={s.canvas.id}>
          <td>{s.canvas.student}</td><td>{s.canvas.section}</td>
          <td><select aria-label={`Dungeon 404 student for ${s.canvas.student}`} value={map[s.canvas.id] ?? ''} onChange={e => setMap(m => { const n = { ...m }; if (e.target.value) n[s.canvas.id] = e.target.value; else delete n[s.canvas.id]; return n })}>
            <option value="">— not mapped —</option>
            {people.map(d => <option key={d.id} value={d.id} disabled={used.has(d.id) && map[s.canvas.id] !== d.id}>{label(d)}</option>)}
          </select></td>
          <td className="muted">{map[s.canvas.id] ? (map[s.canvas.id] === s.suggestion ? 'Suggested · confirmed' : 'Chosen by hand') : s.reason || (s.suggestion ? `Suggestion: ${label(byId.get(s.suggestion)!)}` : '')}</td>
        </tr>)}
      </tbody></table>
    </section>}

    <section className="panel stack" aria-labelledby="cm3">
      <h2 id="cm3">3 · Saved weekly grades</h2>
      <p>Review and approve grades in the Weekly Grading Center. This export checks the saved approvals again when you download; stale, missing, ambiguous or non-10-point grades must be resolved there first. Student and assignment mappings are confirmed on this page. No second grade approval is needed.</p>
    </section>

    <section className="panel stack" aria-labelledby="cm4">
      <h2 id="cm4">4 · Canvas import file ({grade})</h2>
      <p className="muted">Contains Student, ID, SIS User ID, SIS Login ID, Section and the chosen assignment column, a Points Possible row of 10, and only current saved weekly approvals for mapped students, sorted by last name as in Canvas. Import it into Canvas yourself; nothing is published automatically.</p>
      <div><button className="btn primary" type="button" onClick={exportCsv}>Download Canvas CSV</button></div>
    </section>
  </div>
}
