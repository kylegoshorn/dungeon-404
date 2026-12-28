// Grade-first selection (pure; shared by the server pages and the client toolbar so both resolve the same way).
// One top-level choice: 6th, 7th or 8th grade. An optional second choice: all of that grade's class periods, or
// one authorized class period. Classroom IDs stay the unit of authorization, scheduling and submission status.
// A grade with a single class period is never ambiguous, so it resolves to that class.
export type ScopeClass = { id: string; name: string; grade: string; period: string }
export type Remembered = { cls?: string | null; grade?: string | null; scope?: string | null }
export type Scope = { grade: string; cls: ScopeClass | null; gradeClasses: ScopeClass[]; grades: string[]; all: boolean }

export const GRADE_ORDER = ['6th', '7th', '8th'] as const
const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)

export function gradesOf(classes: ScopeClass[]) {
  return GRADE_ORDER.filter(g => classes.some(c => c.grade === g)) as string[]
}

/** URL first (`?c=` one class, `?grade=` all of a grade), then what this device remembered. */
export function resolveScope(classes: ScopeClass[], url: { c?: string | null; grade?: string | null }, saved: Remembered = {}): Scope | null {
  if (!classes.length) return null
  const grades = gradesOf(classes)
  const make = (grade: string, cls: ScopeClass | null): Scope => {
    const gradeClasses = classes.filter(c => c.grade === grade)
    const only = !cls && gradeClasses.length === 1 ? gradeClasses[0] : cls
    return { grade, cls: only, gradeClasses, grades, all: !cls }
  }
  const byId = (id?: string | null) => (isId(id) ? classes.find(c => c.id === id) : undefined) ?? null
  const fromUrl = byId(url.c)
  if (fromUrl) return make(fromUrl.grade, fromUrl)
  if (url.grade && grades.includes(url.grade)) return make(url.grade, null)
  const remembered = byId(saved.cls)
  if (saved.scope === 'class' && remembered) return make(remembered.grade, remembered)
  const grade = saved.grade && grades.includes(saved.grade) ? saved.grade : remembered?.grade ?? classes[0].grade
  return make(grade, null)
}

/** For pages that always work on one class (the older tools): the remembered class if it is in the selected grade,
 *  otherwise that grade's first class. The toolbar shows exactly this class, so nothing is chosen invisibly. */
export function resolveClass(classes: ScopeClass[], wanted: string | null | undefined, saved: Remembered = {}, grade?: string | null): ScopeClass | null {
  // An explicit grade must never fall back to an unrelated remembered classroom.
  if (!wanted && grade && !gradesOf(classes).includes(grade)) return null
  const s = resolveScope(classes, { c: wanted, grade }, saved)
  if (!s) return null
  if (s.cls) return s.cls
  const remembered = classes.find(c => c.id === saved.cls && c.grade === s.grade)
  return remembered ?? s.gradeClasses[0] ?? null
}

/** Short label for a class inside its grade ("Period 3"); falls back to the class name. */
export const periodLabel = (c: { name: string; period?: string | null }) => c.period ? `Period ${c.period}` : c.name
export const gradeLabel = (g: string) => `${g} Grade`

/** Which pages can act on a whole grade, which need one class period chosen first, and which are the older
 *  single-class tools. Paths are matched on the pathname plus the `tab`/`mode` query where it matters. */
export type ScopeKind = 'grade' | 'choose' | 'class'
export function scopeKind(path: string, params: { get(k: string): string | null }): ScopeKind {
  const tab = params.get('tab') ?? ''
  if (path === '/teacher/bell-display' || path === '/teacher/cfu' || path === '/teacher/xp-import' || path === '/teacher/achievements') return 'grade'
  if (path === '/teacher/xp') return tab === 'seating' ? 'choose' : 'grade'
  if (['/teacher', '/teacher/today', '/teacher/timer', '/teacher/seating', '/teacher/bell-work', '/teacher/pacing', '/teacher/help'].includes(path)) return 'choose'
  if (path.startsWith('/teacher/east-time') || path.startsWith('/teacher/grading') || path.startsWith('/teacher/curriculum')) return 'grade'
  return 'class'
}

export const SCOPE_COOKIES = { cls: 'd404_class', grade: 'd404_grade', scope: 'd404_scope' } as const
