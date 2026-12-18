import type { ReportRow } from './core.ts'

export type StudentStatus = 'finished' | 'progress' | 'help' | 'incomplete' | 'missing'

export const STUDENT_STATUS: Record<StudentStatus, { label: string; glyph: string }> = {
  finished: {label:'Completed',glyph:'✓'},
  progress: {label:'In progress',glyph:'↗'},
  help: {label:'Needs help',glyph:'?'},
  incomplete: {label:'Not completed',glyph:'!'},
  missing: {label:'No report',glyph:'—'},
}

export function studentStatus(report: ReportRow | undefined): StudentStatus {
  if (!report) return 'missing'
  if (report.progress === 'Attempted my work but got stuck' ||
      (report.needed_assistance && report.assistance !== 'Requested and received assistance')) return 'help'
  if (report.progress === 'Did not complete work') return 'incomplete'
  if (report.progress === 'Completed my work' || report.progress === 'Already caught up') return 'finished'
  return 'progress'
}
