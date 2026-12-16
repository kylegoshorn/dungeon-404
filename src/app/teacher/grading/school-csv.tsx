// The school's nine-column Gemini CSV (7th and 8th grade written Bell Work). Shared by the Grading Center and
// the primary Gemini CSV page. Sixth grade is graded from Typing.com reports, outside Dungeon 404.
import Link from 'next/link'

export function SchoolGeminiCsv({ seasonId, periods, grade, week, from, to }: { seasonId: string; periods: string[]; grade: string; week?: number; from?: string; to?: string }) {
  return <section className="panel stack" aria-labelledby="gemini-csv-h">
      <h2 id="gemini-csv-h">Download Gemini CSV · 7th and 8th grade</h2>
      <p className="muted">One row per student and school date: the latest on-time or late written submission (a make-up counts as On Time when it was turned in by its make-up deadline). Missing and excused work are not in the file; they stay here in the Grading Center. Columns: Date, Timestamp, First_Name, Last_Initial, Grade, Period, Status, Prompt, Response. Upload it yourself to the school-approved Gemini account. Responses are raw student text: review it before uploading, and do not open the raw CSV in a spreadsheet. Sixth grade is graded from Typing.com reports, outside Dungeon 404.</p>
      <form method="get" action="/teacher/grading/gemini-csv" className="row" style={{ flexWrap: 'wrap', gap: '.8rem', alignItems: 'flex-end' }}>
        <input type="hidden" name="season" value={seasonId} />
        <label>Grade <select name="grade" defaultValue={grade}><option value="7th">7th grade</option><option value="8th">8th grade</option></select></label>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className="muted">Periods (none ticked = all of that grade)</legend>
          {periods.map(v => <label key={v} style={{ marginRight: '.6rem' }}><input type="checkbox" name="period" value={v} /> {v}</label>)}
        </fieldset>
        <label>Week <input name="week" type="number" min={1} max={9} defaultValue={week ?? ''} style={{ width: '5rem' }} /></label>
        <span className="muted">or</span>
        <label>From <input name="from" type="date" defaultValue={from ?? ''} /></label>
        <label>To <input name="to" type="date" defaultValue={to ?? ''} /></label>
        <button className="btn primary" type="submit">Download Gemini CSV</button>
      </form>
      <p className="muted"><Link href="/teacher/grading/canvas-mapping">Canvas mapping and grade file (local only) ▸</Link></p>
    </section>
}
