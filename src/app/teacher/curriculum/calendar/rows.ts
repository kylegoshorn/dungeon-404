import type { Board } from '@/lib/curriculum/pacing-calendar'
export type Row = Board['rows'][number]
export type Tone = 'taught' | 'part' | 'ready' | 'late' | 'planned'
export const KIND: Record<string, string> = { boss: 'Boss', project: 'Project', makeup: 'Makeup', flex: 'Flex', review: 'Review', activity: 'Activity' }
export const lessonName = (r: Pick<Row, 'number' | 'title'>) => (r.number != null ? `Lesson ${r.number}: ${r.title}` : r.title)
export const tone = (r: Row, today: string, classes: number): Tone => (r.status === 'completed' ? (r.taught.length && r.taught.length + r.excused.length < classes ? 'part' : 'taught') : r.date && r.date < today ? 'late' : r.prepared ? 'ready' : 'planned')
export const TONE: Record<Tone, string> = { taught: 'Taught', part: 'Not every class', ready: 'Prepared', late: 'Not marked', planned: '' }
export function statusText(r: Row, today: string, classes: number) {
  if (r.status === 'skipped') return 'Skipped. It stays in the plan and is not taught this quarter.'
  const t = tone(r, today, classes)
  return t === 'taught' ? 'Taught' : t === 'part' ? 'Taught, but not in every class' : t === 'ready' ? 'Prepared for class today' : t === 'late' ? 'Its day has passed and it is not marked taught' : r.date === today ? 'Planned for today' : r.date ? 'Planned' : 'Planned, without a day'
}
