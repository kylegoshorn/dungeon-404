'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { setRecognitionSettingsAction, setStudentPrefsAction } from '@/app/actions/recognition'

type S = { hall_enabled: boolean; showcase_enabled: boolean; grade_board: boolean; school_board: boolean; board_size: number }
export function HallControls({ classroomId, settings, students, rankingsEnabled }: { classroomId: string; settings: S; rankingsEnabled: boolean; students: { id: string; name: string; tag: string; hideBoards: boolean; hideHall: boolean }[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => { const r = await fn(); setMsg(r.ok ? { t: 'Saved.' } : { t: r.error ?? 'Error', err: true }); router.refresh() })
  const toggle = (k: keyof Omit<S, 'board_size'>, label: string, help: string) => (
    <tr><td>{label}<div className="dim">{help}</div></td><td><button className="btn sm" aria-pressed={settings[k]} disabled={pending} onClick={() => run(() => setRecognitionSettingsAction(classroomId, { [k]: !settings[k] }))}>{settings[k] ? 'On' : 'Off'}</button></td></tr>)
  return (
    <div className="stack">
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
      <section className="panel">
        <div className="panel-title"><h2>Recognition switches</h2><span className="dim">Everything public starts off</span></div>
        <table><tbody>
          {toggle('hall_enabled', 'Hall of Legends', 'Students in this class see featured awards, legendary finds and featured projects by gamer tag.')}
          {toggle('showcase_enabled', 'Student Showcase', 'Students may submit work for your review. Nothing is visible to classmates until you approve it.')}
          {toggle('grade_board', 'Grade leaderboard', 'Joins other opted-in classes in the same grade campaign. Top crawlers only, never the bottom.')}
          {toggle('school_board', 'Schoolwide leaderboard', 'Joins every opted-in class. Top crawlers only.')}
          <tr><td>Leaderboard size<div className="dim">How many top crawlers public boards show (3–10).</div></td><td>
            <select aria-label="Leaderboard size" value={settings.board_size} disabled={pending} onChange={e => run(() => setRecognitionSettingsAction(classroomId, { board_size: Number(e.target.value) }))}>{[3, 5, 8, 10].map(n => <option key={n} value={n}>{n}</option>)}</select></td></tr>
        </tbody></table>
        <p className="dim">Class rankings are {rankingsEnabled ? 'on' : 'off'} in Settings. Classroom leaderboards follow that existing switch.</p>
      </section>
      <section className="panel">
        <div className="panel-title"><h2>Student privacy</h2><span className="dim">Students can also set these themselves</span></div>
        <div style={{ overflowX: 'auto', maxHeight: 420 }}><table><thead><tr><th>Student</th><th>Off leaderboards</th><th>Out of the Hall</th></tr></thead><tbody>
          {students.map(s => <tr key={s.id}><td>{s.name} <span className="dim">· {s.tag}</span></td>
            <td><button className="btn xs" aria-pressed={s.hideBoards} aria-label={`${s.name} off leaderboards`} disabled={pending} onClick={() => run(() => setStudentPrefsAction(s.id, { hide_from_boards: !s.hideBoards }))}>{s.hideBoards ? 'Hidden' : 'Shown'}</button></td>
            <td><button className="btn xs" aria-pressed={s.hideHall} aria-label={`${s.name} out of the Hall`} disabled={pending} onClick={() => run(() => setStudentPrefsAction(s.id, { hide_from_hall: !s.hideHall }))}>{s.hideHall ? 'Hidden' : 'Shown'}</button></td></tr>)}
        </tbody></table></div>
      </section>
    </div>
  )
}
