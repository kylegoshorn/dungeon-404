'use client'
// Runs entirely in the browser: files are read with FileReader and results are downloaded as Blobs.
// There is deliberately no fetch, server action, localStorage or sessionStorage in this component.
import { useMemo, useState } from 'react'
import {
  buildCanvasCsv, cleanGrade, mappingFile, matchGemini, parseGeminiMarkdown, parseGradebook, readMappingFile, suggestMappings,
  type DungeonStudent, type Gradebook, type MappingEntry,
} from '@/lib/grading/canvas-local'

const readFile = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsText(f) })
function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const label = (d: DungeonStudent) => `${d.firstName} ${d.lastInitial}. · ${d.grade} P${d.period}`

export function CanvasMapping({ roster, week }: { roster: DungeonStudent[]; week: number }) {
  const [grade, setGrade] = useState<'7th' | '8th'>('8th')
  const [gb, setGb] = useState<Gradebook | null>(null)
  const [assignment, setAssignment] = useState('')
  const [map, setMap] = useState<Record<string, string>>({})          // canvasId → dungeonId (teacher-confirmed)
  const [gemini, setGemini] = useState('')
  const [grades, setGrades] = useState<Record<string, { grade: string; approved: boolean }>>({}) // dungeonId →
  const [err, setErr] = useState('')
  const people = useMemo(() => roster.filter(d => d.grade === grade), [roster, grade])
  const byId = useMemo(() => new Map(roster.map(d => [d.id, d])), [roster])
  const suggestions = useMemo(() => (gb ? suggestMappings(gb, people) : []), [gb, people])
  const geminiRows = useMemo(() => { try { return matchGemini(parseGeminiMarkdown(gemini), people, grade) } catch { return [] } }, [gemini, people, grade])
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
  const applyGemini = () => setGrades(g => {
    const next = { ...g }
    for (const r of geminiRows) if (r.dungeonId && !next[r.dungeonId]?.approved) { try { next[r.dungeonId] = { grade: cleanGrade(r.row.grade), approved: false } } catch { /* shown in the table */ } }
    return next
  })
  const approvedRows = Object.entries(grades).filter(([id, g]) => g.approved && canvasFor.has(id) && byId.get(id)?.grade === grade)
  const exportCsv = guard(() => {
    if (!gb) throw new Error('Load the Canvas gradebook first')
    if (!assignment) throw new Error('Choose the Bell Work assignment column')
    if (!approvedRows.length) throw new Error('Approve at least one grade first')
    const csv = buildCanvasCsv(gb, assignment, approvedRows.map(([id, g]) => ({ canvasId: canvasFor.get(id)!, grade: g.grade })))
    download(`Canvas_Bell_Work_Week_${week}_Grade_${grade[0]}.csv`, csv, 'text/csv;charset=utf-8')
  })

  return <div className="stack">
    {err && <p className="notice err" role="alert">{err}</p>}
    <section className="panel stack" aria-labelledby="cm1">
      <h2 id="cm1">1 · Canvas gradebook (stays on this computer)</h2>
      <div className="row" style={{ gap: '.8rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label>Grade <select value={grade} onChange={e => { setGrade(e.target.value as '7th' | '8th'); setMap({}); setGrades({}) }}><option value="7th">7th grade</option><option value="8th">8th grade</option></select></label>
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
      <h2 id="cm3">3 · Gemini results and your review</h2>
      <p className="muted">Paste Gemini&apos;s Markdown grading table (Student, Period, Days Completed, Canvas grade out of 10 or EX, flags). Gemini only saw first names and last initials, so it cannot know missing or excused students. Compare its days with Dungeon 404&apos;s own counts below. Flags are prompts for your review, not proof of misconduct.</p>
      <textarea rows={6} value={gemini} onChange={e => setGemini(e.target.value)} placeholder="| Student | Period | Days Completed | Canvas Grade | Effort / Integrity Flags |" aria-label="Gemini Markdown table" />
      <div><button className="btn" type="button" onClick={applyGemini} disabled={!geminiRows.length}>Use Gemini suggestions as drafts</button></div>
      {geminiRows.some(r => !r.dungeonId) && <ul className="notice warn">{geminiRows.filter(r => !r.dungeonId).map(r => <li key={r.row.line}>{r.row.student} (period {r.row.period}): {r.problem}. Not used.</li>)}</ul>}
      <table className="table"><thead><tr><th>Student</th><th>Period</th><th>Dungeon 404 (submitted / required · excused)</th><th>Gemini</th><th>Grade /10 or EX</th><th>Approve</th><th>Canvas</th></tr></thead><tbody>
        {people.map(d => {
          const gr = geminiRows.find(r => r.dungeonId === d.id)
          const g = grades[d.id] ?? { grade: '', approved: false }
          let bad = ''; if (g.grade) { try { cleanGrade(g.grade) } catch (e) { bad = (e as Error).message } }
          const mismatch = gr && gr.row.daysCompleted && !gr.row.daysCompleted.startsWith(String(d.submitted))
          return <tr key={d.id}>
            <td>{d.firstName} {d.lastInitial}.</td><td>{d.period}</td>
            <td>{d.submitted}/{d.required}{d.excused ? ` · ${d.excused} excused` : ''}{d.required === 0 && d.excused ? ' (consider EX)' : ''}{!gr && d.required > 0 ? ' · not in Gemini output' : ''}</td>
            <td>{gr ? <>{gr.row.daysCompleted} · {gr.row.grade}{gr.row.flags && <div className="muted">⚑ {gr.row.flags}</div>}{mismatch && <div className="notice warn">Days differ from Dungeon 404</div>}</> : '—'}</td>
            <td><input aria-label={`Grade for ${d.firstName} ${d.lastInitial}.`} value={g.grade} style={{ width: '4.5rem' }} onChange={e => setGrades(x => ({ ...x, [d.id]: { grade: e.target.value, approved: false } }))} />{bad && <div className="notice err">{bad}</div>}</td>
            <td><input type="checkbox" aria-label={`Approve grade for ${d.firstName} ${d.lastInitial}.`} checked={g.approved} disabled={!g.grade || Boolean(bad)} onChange={e => setGrades(x => ({ ...x, [d.id]: { grade: cleanGrade(g.grade), approved: e.target.checked } }))} /></td>
            <td>{canvasFor.has(d.id) ? '✔ mapped' : <span className="muted">not mapped</span>}</td>
          </tr>
        })}
      </tbody></table>
    </section>

    <section className="panel stack" aria-labelledby="cm4">
      <h2 id="cm4">4 · Canvas import file ({grade})</h2>
      <p className="muted">Contains Student, ID, SIS User ID, SIS Login ID, Section and the chosen assignment column, a Points Possible row of 10, and only the {approvedRows.length} grade(s) you approved, sorted by last name as in Canvas. Import it into Canvas yourself; nothing is published automatically.</p>
      <div><button className="btn primary" type="button" onClick={exportCsv}>Download Canvas CSV</button></div>
    </section>
  </div>
}
