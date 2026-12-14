'use client'
import { useState } from 'react'

export function PrintButton() {
  return <button type="button" className="btn primary" onClick={() => window.print()}>Print</button>
}

/** Checkbox list that submits the chosen ids as one comma-separated "students" field. */
export function StudentPicker({ roster, chosen }: { roster: { user_id: string; real_name: string }[]; chosen: string[] }) {
  const [ids, setIds] = useState<string[]>(chosen)
  return <>
    <input type="hidden" name="students" value={ids.join(',')} />
    <div className="row"><button type="button" className="btn xs ghost" onClick={() => setIds(roster.map(r => r.user_id))}>Select all</button><button type="button" className="btn xs ghost" onClick={() => setIds([])}>Clear</button></div>
    {roster.map(s => <label key={s.user_id} className="row"><input type="checkbox" checked={ids.includes(s.user_id)} onChange={e => setIds(e.target.checked ? [...ids, s.user_id] : ids.filter(x => x !== s.user_id))} /> {s.real_name}</label>)}
  </>
}
