'use client'
import { useRouter } from 'next/navigation'

export function QuarterPick({ grade, value, quarters }: { grade: string; value: string; quarters: { id: string; group: string; label: string }[] }) {
  const router = useRouter(), groups = [...new Set(quarters.map(q => q.group))]
  return <label>Quarter <select value={value} onChange={e => router.push(`/teacher/curriculum/calendar?g=${grade}&q=${e.target.value}`)}>
    {groups.map(g => <optgroup key={g} label={g}>{quarters.filter(q => q.group === g).map(q => <option key={q.id} value={q.id}>{q.label}</option>)}</optgroup>)}</select></label>
}
