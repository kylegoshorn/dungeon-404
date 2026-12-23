import test from 'node:test'
import assert from 'node:assert/strict'
import { SCHOOL_GEMINI_HEADER, schoolGeminiCsv, schoolTimestamp, demoNameParts, nameCollisions, timingStatus } from '../src/lib/grading/school-gemini-csv.ts'

type Week = Parameters<typeof schoolGeminiCsv>[0][number]
type Day = Week['days'][number]
const day = (overrides: Partial<Day> = {}): Day => ({
  date: '2026-12-14', question: 'What is a leading question?', status: 'on time',
  responseId: 'r1', response: 'Isn’t it unfair?', revision: 1,
  submittedAt: '2026-12-14T13:12:04Z', revisedAt: null, revisions: [], ...overrides,
})
const week = (overrides: Partial<Week> = {}): Week => ({
  studentId: 'internal-uuid-a', name: 'Hadley Brown', grade: '8th', period: '2', isDemo: true,
  days: [day()], ...overrides,
})

test('school CSV exact header, date, Indianapolis time, minimized name, raw answer', () => {
  assert.equal(schoolGeminiCsv([week()]), SCHOOL_GEMINI_HEADER + '\r\n' +
    '2026-12-14,2026-12-14 08:12:04,Hadley,B,8,2,On Time,"What is a leading question?","Isn’t it unfair?"\r\n')
  assert.ok(!schoolGeminiCsv([week()]).includes('Brown'))
  assert.ok(!schoolGeminiCsv([week()]).includes('internal-uuid-a'))
})
test('UTF-8, commas, doubled quotes, line breaks and raw formula-like text', () => {
  const csv = schoolGeminiCsv([week({ days: [day({ question: '選擇, "A"', response: '=1+1\n你好, "yes"' })] })])
  assert.ok(csv.includes('"選擇, ""A""","=1+1\n你好, ""yes"""'))
  assert.equal(Buffer.from(csv, 'utf8').toString('utf8'), csv)
})
test('latest revision owns the text; the first submission owns timestamp and status; original text never exported', () => {
  const revised = day({ status: 'on time', revision: 2, response: 'final', revisedAt: '2026-12-14T13:15:22Z',
    revisions: [
      { revision: 1, response: 'old answer', submitted_at: '2026-12-14T13:12:04Z', status: 'on time', deadline: '2026-12-14T13:14:00Z' },
      { revision: 2, response: 'final', submitted_at: '2026-12-14T13:15:22Z', status: 'late', deadline: '2026-12-14T13:14:00Z' },
    ] })
  const csv = schoolGeminiCsv([week({ days: [day(), revised] })])
  assert.equal(csv.split('\r\n').length, 3)
  assert.ok(csv.includes('08:12:04,Hadley,B,8,2,On Time'))
  assert.ok(!csv.includes('Late'))
  assert.ok(csv.endsWith(',"final"\r\n'))
  assert.ok(!csv.includes('old answer'))
})
test('missing, excused, not required and open days are excluded', () => {
  const days = (['missing', 'excused', 'not required', 'open'] as const).map(status => day({ status }))
  assert.equal(schoolGeminiCsv([week({ days })]), SCHOOL_GEMINI_HEADER + '\r\n')
})
test('7th and 8th grade with arbitrary numeric periods; sixth grade (Typing.com) is never exported', () => {
  const csv = schoolGeminiCsv([week({ grade: '6th', period: '17' }),
    week({ studentId: 'b', grade: '7th', period: '12' }), week({ studentId: 'c', grade: '8th', period: '9' })])
  assert.ok(!csv.includes(',6,17,'))
  assert.ok(csv.includes(',7,12,On Time,'))
  assert.ok(csv.includes(',8,9,On Time,'))
  assert.equal(csv.split('\r\n').length, 4)
  assert.throws(() => schoolGeminiCsv([week({ period: 'A' })]), /period/)
})
test('make-up status follows the make-up deadline the teacher set', () => {
  const mk = (at: string) => day({ status: 'makeup submitted', submittedAt: at,
    revisions: [{ revision: 1, response: 'Isn’t it unfair?', submitted_at: at, status: 'makeup submitted', deadline: '2026-12-16T21:00:00Z' }] })
  assert.ok(schoolGeminiCsv([week({ days: [mk('2026-12-16T20:00:00Z')] })]).includes(',On Time,'))
  assert.ok(schoolGeminiCsv([week({ days: [mk('2026-12-16T22:00:00Z')] })]).includes(',Late,'))
  assert.equal(timingStatus('late', '2026-12-16T20:00:00Z', '2026-12-17T00:00:00Z'), 'Late')
  assert.throws(() => timingStatus('makeup submitted', '2026-12-16T20:00:00Z', null), /deadline/)
})
test('real students need structured names; the demo adapter is never used for them', () => {
  const real = week({ isDemo: false, name: 'Ana Ruiz' })
  assert.throws(() => schoolGeminiCsv([real]), /structured first name/)
  const csv = schoolGeminiCsv([week({ isDemo: false, name: 'Ana R.', firstName: 'Ana', lastInitial: 'R' })])
  assert.ok(csv.includes(',Ana,R,8,2,On Time,'))
})
test('same first name + last initial + grade + period is reported as a collision, never merged', () => {
  const ws = [week(), week({ studentId: 'b', name: 'Hadley Baker' }), week({ studentId: 'c', name: 'Hadley Baker', period: '3' })]
  assert.deepEqual(nameCollisions(ws), [{ firstName: 'hadley', lastInitial: 'B', grade: '8', period: '2' }])
  assert.deepEqual(nameCollisions([week(), week()]), [])
})
test('same visible name does not merge distinct internal students; duplicate sessions do deduplicate', () => {
  const csv = schoolGeminiCsv([week(), week(), week({ studentId: 'b', name: 'Hadley Baker' })])
  assert.equal(csv.split('\r\n').length, 4)
  assert.equal((csv.match(/Hadley,B,8,2/g) ?? []).length, 2)
})
test('school timestamp handles summer DST and midnight; malformed names fail closed', () => {
  assert.equal(schoolTimestamp('2027-06-15T12:05:01Z'), '2027-06-15 08:05:01')
  assert.equal(schoolTimestamp('2026-12-14T05:00:00Z'), '2026-12-14 00:00:00')
  assert.deepEqual(demoNameParts('élodie Duval'), { firstName: 'Élodie', lastInitial: 'D' })
  assert.throws(() => demoNameParts('student@example.com'))
  assert.throws(() => schoolTimestamp('not a time'))
})
test('missing later revision and conflicting same-time records are refused', () => {
  assert.throws(() => schoolGeminiCsv([week({ days: [day({ revision: 2 })] })]), /revision/)
  assert.throws(() => schoolGeminiCsv([week({ days: [day(), day({ response: 'conflict' })] })]), /conflicting/)
})
