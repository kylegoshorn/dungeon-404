// PROGRESSION PLANNING · the January quarter as class work. NOT part of the application.
// CONFIRMED by this repository: quarter dates, days off, number of class days, order and names of lessons, days with written Bell
// Work, Boss Battle days, which lessons say "Submit", "Quiz", "Exam", "Project" or "Challenge" in their title.
// CONFIRMED by Kyle: the XP rules, and that grade 6 has larger point values, grade 7 more projects, grade 8 more exit tickets.
// ASSUMED: every number of points, how many exit tickets there are, and that a finished lesson without such a word is one assignment.
import { adventureWeeks, type QuarterCalendar } from './weeks.ts'
import type { Grade } from '../../../src/lib/achievements/rules.ts'
import type { Kind, Opportunity } from './available.ts'

export const Q3: QuarterCalendar = { start: '2027-01-05', end: '2027-03-10', closed: ['2027-01-18', '2027-02-03', '2027-02-15'] }
export const WEEKS = adventureWeeks(Q3), DAYS = WEEKS.flatMap(w => w.days)
export const weekOfDay = (n: number) => WEEKS.find(w => w.days.includes(DAYS[n - 1]))!.number

/** Class days of the quarter (1 to 44) without a numbered lesson: flex days. Grade 6 has its one on 9 March. */
const FLEX: Record<Grade, number[]> = { '6th': [43], '7th': [30, 33, 36, 39, 42, 43], '8th': [21, 32, 41, 43] }
/** Lesson day of the pacing guide → class day of the quarter. */
export const classDay = (grade: Grade, lesson: number) => DAYS.map((_, i) => i + 1).filter(n => !FLEX[grade].includes(n))[lesson - 1]
export const BOSS_LESSONS: Record<Grade, number[]> = { '6th': [13, 24, 43], '7th': [13, 29, 38], '8th': [8, 23, 40] }
export const bossDays = (grade: Grade) => BOSS_LESSONS[grade].map(l => DAYS[classDay(grade, l) - 1])
/** Lesson days that open with required written Bell Work: 35 in grade 7 (not orientation and the two exams), 40 in grade 8. */
export const BELL_LESSONS: Record<Grade, number[]> = { '6th': [], '7th': Array.from({ length: 38 }, (_, i) => i + 1).filter(n => ![1, 20, 38].includes(n)), '8th': Array.from({ length: 40 }, (_, i) => i + 1) }

type Work = [lesson: number, kind: 'assignment' | 'project' | 'mini-challenge' | 'quiz', title: string]
/** Graded work by the lesson day on which it is finished. Titles are the repository's lesson titles, shortened. */
export const WORK: Record<Grade, Work[]> = {
  '6th': [[2, 'assignment', 'About Me'], [6, 'assignment', 'Intro to HTML'], [8, 'assignment', 'Headings and Lists'], [10, 'project', 'Mini HTML Webpage'], [11, 'assignment', 'Styling Text with CSS'], [12, 'assignment', 'Using Images'],
    [15, 'assignment', 'Styling Elements with CSS'], [17, 'assignment', 'Your Personal CSS'], [20, 'assignment', 'CSS Classes'], [23, 'project', 'One-Page Personal Webpage'], [26, 'assignment', 'Linking Pages'], [28, 'assignment', 'CSS Pseudo-classes'],
    [31, 'project', 'Website for a Purpose'], [34, 'assignment', 'Design Mode in App Lab'], [35, 'assignment', 'Events in App Lab'], [38, 'assignment', 'App Planning'], [42, 'project', 'App Creation']],
  '7th': [[2, 'assignment', 'About Me'], [3, 'assignment', 'Why Computer Science?'], [5, 'quiz', 'Labeling Quiz'], [7, 'project', 'PC Part Picker'], [8, 'assignment', 'The iPad 500'], [10, 'project', 'Tech Tip Tutorial'], [12, 'mini-challenge', 'Tech Tip Challenge'],
    [15, 'assignment', 'Internet & Networks'], [17, 'project', 'Internet & Networks Project'], [19, 'assignment', 'Digital Divide'], [20, 'quiz', 'Midterm Exam'], [23, 'assignment', 'Terms of Service'], [25, 'assignment', 'Cybersecurity Essentials'], [28, 'project', 'Cybersecurity Podcast'],
    [30, 'assignment', 'What Even Is AI?'], [31, 'assignment', 'AI Impact & Ethics Lab'], [32, 'assignment', 'AI & Society'], [33, 'assignment', 'How Generative AI Works'], [35, 'mini-challenge', 'Prompt Engineering Challenge'], [37, 'project', 'AI Research Project'], [38, 'quiz', 'Final Exam']],
  '8th': [[2, 'assignment', 'About Me'], [3, 'assignment', 'Designing Algorithms'], [5, 'assignment', 'Variables & Data Flow'], [7, 'assignment', 'Working with Objects'], [9, 'assignment', 'Functions'], [11, 'mini-challenge', 'Build a Kiosk'], [14, 'assignment', 'Introduction to Loops'],
    [16, 'mini-challenge', 'Smart Window Rules'], [17, 'assignment', 'Decomposition'], [19, 'assignment', 'Two-Way Selection'], [23, 'project', 'Pixels of Me'], [25, 'assignment', 'Spreadsheets as a Calculator'], [26, 'assignment', 'Sorting & Filtering'], [27, 'assignment', 'Intro to Charts'],
    [32, 'mini-challenge', 'OMS: The Final Breach'], [33, 'project', 'Your Index Fund'], [35, 'mini-challenge', 'Two Truths and a Lie'], [39, 'project', 'Shared 8th-Grade Project']],
}
export type Assumption = { name: string; points: Record<Grade, Record<Work[1], number>>; /** exit tickets in a five-day week */ exits: Record<Grade, number> }
const p = (assignment: number, project: number, mini: number, quiz: number) => ({ assignment, project, 'mini-challenge': mini, quiz })
/** Four assumed sets of point values. A conclusion is only worth something if it holds for all of them. */
export const ASSUMED: Record<'low' | 'middle' | 'high' | 'daily', Assumption> = {
  low: { name: 'Small point values, few exit tickets', points: { '6th': p(15, 30, 15, 15), '7th': p(10, 30, 10, 20), '8th': p(10, 30, 10, 20) }, exits: { '6th': 0, '7th': 1, '8th': 2 } },
  middle: { name: 'Middle', points: { '6th': p(20, 50, 25, 25), '7th': p(10, 50, 20, 30), '8th': p(10, 50, 20, 30) }, exits: { '6th': 1, '7th': 1, '8th': 3 } },
  high: { name: 'Large point values, daily exit tickets in grade 8', points: { '6th': p(30, 100, 30, 50), '7th': p(15, 100, 30, 50), '8th': p(15, 100, 30, 50) }, exits: { '6th': 2, '7th': 2, '8th': 5 } },
  daily: { name: 'Middle point values, daily exit tickets in grade 8, few elsewhere', points: { '6th': p(20, 50, 25, 25), '7th': p(10, 50, 20, 30), '8th': p(10, 50, 20, 30) }, exits: { '6th': 0, '7th': 1, '8th': 5 } },
}
export type Planned = Opportunity & { kind: Kind; title: string; date: string }
/** Everything a class of this grade can earn classroom XP with in the January quarter. */
export function quarterWork(grade: Grade, a: Assumption): Planned[] {
  const out: Planned[] = [], add = (id: string, kind: Kind, title: string, day: number, max: number) => out.push({ id, kind, title, date: DAYS[day - 1], week: weekOfDay(day), max })
  for (const l of BELL_LESSONS[grade]) add(`bell-${l}`, 'bell', 'Bell Work', classDay(grade, l), 5)
  if (grade === '6th') for (const w of WEEKS) add(`typing-${w.number}`, 'typing', 'Weekly typing', DAYS.indexOf(w.days.at(-1)!) + 1, 25)
  for (const [l, kind, title] of WORK[grade]) add(`work-${l}`, kind, title, classDay(grade, l), a.points[grade][kind])
  const busy = new Set([...FLEX[grade], ...BOSS_LESSONS[grade].map(l => classDay(grade, l)), 1])
  for (const w of WEEKS) { // evenly over the week's ordinary lessons; a shortened week has fewer
    const days = w.days.map(d => DAYS.indexOf(d) + 1).filter(n => !busy.has(n)), n = Math.min(days.length, Math.round((a.exits[grade] * w.days.length) / 5))
    for (let i = 0; i < n; i++) add(`exit-${w.number}-${i + 1}`, 'exit', 'Exit ticket', days[Math.floor(((i + .5) * days.length) / n)], 10)
  }
  return out.sort((x, y) => x.date.localeCompare(y.date) || x.id.localeCompare(y.id))
}
