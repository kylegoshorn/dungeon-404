import Link from 'next/link'
/** Shown on every earlier grading page: optional administration, not part of the weekly routine. */
export function EarlierTools() {
  return <p className="notice">Earlier grading tools, kept for past records. You do not need them each week: grading happens in Gemini and Canvas. <Link href="/teacher/grading/export">Go to the Weekly Bell Work Export</Link></p>
}
