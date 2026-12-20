'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  generateWeeks,
  type Calendar,
} from '@/lib/season/calendar'
import {
  clearCalendarOverrides,
  saveCalendar,
  previewCalendar,
} from '@/app/actions/season'
export function SeasonControls({
  grade,
  initial,
  initialSaved,
  name,
  start,
  end,
  admin,
}: {
  grade: string
  initial: Calendar
  initialSaved: Calendar | null
  name: string
  start: string
  end: string
  admin: boolean
}) {
  const [config, setConfig] = useState(initial),
    [info, setInfo] = useState({ name, start, end }),
    [text, setText] = useState(''),
    [busy, begin] = useTransition()
  const [baseline,setBaseline]=useState<Calendar|null>(initialSaved)
  const [baselineInfo,setBaselineInfo]=useState({name,start,end})
  const router = useRouter()
  const holidays = config.holidays.join('\n')
  const save = () =>
    begin(async () => {
      const result = await saveCalendar(grade, config, admin ? info : undefined, {calendar:baseline,info:baselineInfo})
      setText(result.ok ? 'Calendar saved.' : result.error)
      if (result.ok) {setBaseline(result.config);setBaselineInfo(info);router.refresh()}
    })
  return (
    <section className="panel stack">
      <h2>Instructional calendar</h2>
      {text.includes('another tab')&&<button type="button" className="btn ghost" onClick={()=>window.location.reload()}>Reload calendar</button>}
      <p className="muted">
        Eastern time · Five instructional days per generated week. Enter breaks
        before generating, then adjust any week directly. Changes affect this
        grade campaign.
      </p>
      <label>
        Season name
        <input
          disabled={!admin}
          value={info.name}
          onChange={(e) => setInfo({ ...info, name: e.target.value })}
        />
      </label>
      <div className="row">
        <label>
          Start
          <input
            disabled={!admin}
            type="date"
            value={info.start}
            onChange={(e) => setInfo({ ...info, start: e.target.value })}
          />
        </label>
        <label>
          End
          <input
            disabled={!admin}
            type="date"
            value={info.end}
            onChange={(e) => setInfo({ ...info, end: e.target.value })}
          />
        </label>
      </div>
      <label>
        Holidays and break dates, one per line
        <textarea
          rows={3}
          value={holidays}
          onChange={(e) =>
            setConfig({ ...config, holidays: e.target.value.split('\n') })
          }
        />
      </label>
      <button
        className="btn"
        onClick={() => {
          try {
            setConfig({
              ...config,
              weeks: generateWeeks(info.start, config.holidays.filter(Boolean)),
              holidays: config.holidays.filter(Boolean),
            })
          } catch (e) {
            setText((e as Error).message)
          }
        }}
      >
        Generate nine weeks
      </button>
      {config.weeks.map((w, i) => (
        <div className="row" key={i}>
          <strong>
            Week {i + 1} · World {Math.floor(i / 3) + 1}
          </strong>
          <label>
            Starts
            <input
              aria-label={'Week ' + (i + 1) + ' starts'}
              type="date"
              value={w.start}
              onChange={(e) =>
                setConfig({
                  ...config,
                  weeks: config.weeks.map((old, n) =>
                    n === i ? { ...old, start: e.target.value } : old,
                  ),
                })
              }
            />
          </label>
          <label>
            Ends
            <input
              aria-label={'Week ' + (i + 1) + ' ends'}
              type="date"
              value={w.end}
              onChange={(e) =>
                setConfig({
                  ...config,
                  weeks: config.weeks.map((old, n) =>
                    n === i ? { ...old, end: e.target.value } : old,
                  ),
                })
              }
            />
          </label>
        </div>
      ))}
      <label>
        Manual week override
        <select
          value={config.override ?? ''}
          onChange={(e) =>
            setConfig({
              ...config,
              override: e.target.value ? Number(e.target.value) : null,
            })
          }
        >
          <option value="">Follow calendar</option>
          {config.weeks.map((_, i) => (
            <option key={i} value={i + 1}>
              Week {i + 1}
            </option>
          ))}
        </select>
      </label>
      <label className="row">
        <input
          type="checkbox"
          checked={config.paused}
          onChange={(e) => setConfig({ ...config, paused: e.target.checked })}
        />
        Pause automatic processing
      </label>
      <div className="row">
        <button className="btn primary" disabled={busy} onClick={save}>
          Save calendar
        </button>
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            begin(async () => {
              const r = await previewCalendar(grade)
              setText(r.ok ? JSON.stringify(r.result, null, 2) : r.error)
            })
          }
        >
          Dry run saved calendar
        </button>
      </div>
      <button
        className="btn ghost"
        disabled={busy}
        onClick={() =>
          begin(async () => {
            const r = await clearCalendarOverrides(grade)
            setText(
              r.ok ? 'Encounter controls returned to automation.' : r.error,
            )
            if (r.ok) router.refresh()
          })
        }
      >
        Return encounter controls to automation
      </button>
      {text && (
        <pre
          role="status"
          style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
        >
          {text}
        </pre>
      )}
    </section>
  )
}
