import { getSessionUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { gradingReady } from '@/lib/grading/policy'
import { studentReport, parseRange, type StudentReport, reportBlocks, reportCsvRows, reportFileBase, logReportExport, type ReportType } from '@/lib/grading/reports'
import { writePdf } from '@/lib/sheets/pdf-write'
import { toCsv, zipFiles } from '@/lib/sheets/xlsx-write'

export const dynamic = 'force-dynamic'
const TYPES: ReportType[] = ['weekly', 'detailed', 'quarter', 'combined']

export async function GET(req: Request) {
  const user = await getSessionUser()
  if (!user || !['teacher', 'admin'].includes(user.role)) return new Response('Not authorized', { status: 401 })
  const p = Object.fromEntries(new URL(req.url).searchParams)
  const type = (TYPES.includes(p.type as ReportType) ? p.type : 'weekly') as ReportType
  const format = p.format === 'csv' ? 'csv' : 'pdf'
  const ids = [...new Set((p.students ?? '').split(',').filter(id => /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 200)
  if (!ids.length) return new Response('Choose at least one student', { status: 400 })
  const db = await getDb()
  if (!(await gradingReady(db))) return new Response('Bell Work grading migrations are not applied', { status: 409 })
  try {
    const range = parseRange(p)
    const reports: StudentReport[] = []
    for (const id of ids) reports.push(await studentReport(db, user, id, range))
    await logReportExport(db, user, ids, type, format, range)
    const file = (r: (typeof reports)[number]) => format === 'csv'
      ? { name: `${reportFileBase(r, type)}.csv`, data: Buffer.from('﻿' + toCsv(reportCsvRows([r])), 'utf8') }
      : { name: `${reportFileBase(r, type)}.pdf`, data: writePdf(reportBlocks(r, type), { title: `Bell Work report - ${r.name}`, footer: `Dungeon 404 Bell Work - ${r.name} - ${r.rangeLabel}` }) }
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
    if (reports.length === 1) {
      const f = file(reports[0])
      return new Response(new Uint8Array(f.data), { headers: { ...headers, 'Content-Type': format === 'csv' ? 'text/csv; charset=utf-8' : 'application/pdf', 'Content-Disposition': `attachment; filename="${f.name}"` } })
    }
    const seen = new Map<string, number>()
    const files = reports.map(r => { const f = file(r); const n = (seen.get(f.name) ?? 0) + 1; seen.set(f.name, n); return n > 1 ? { ...f, name: f.name.replace(/(\.\w+)$/, `_${n}$1`) } : f })
    return new Response(new Uint8Array(zipFiles(files)), { headers: { ...headers, 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="Bell_Work_${type}_reports.zip"` } })
  } catch (e) {
    const status = (e as { status?: number }).status ?? 400
    return new Response(e instanceof Error ? e.message : 'Unable to build the report', { status })
  }
}
