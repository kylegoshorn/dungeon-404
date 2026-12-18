// Deliberately fictional, hard-coded sample reports for the public, read-only demonstration.
// Nothing in this module reads or writes the live database or generates reports for real users.
import type { ReportRow } from './core.ts'

export const DEMO_DATES = ['2026-12-18', '2026-12-17', '2026-12-16'] as const
export const DEMO_TEAM = 'Team Stanford'
type Sample = { first: string; last: string; subjects: string[]; assignment: string; accomplishment: string; progress: string; remaining: string; help?: 'received' | 'requested' | 'unasked' }

const samples: Sample[] = [
  { first:'Adrian', last:'B', subjects:['Math'], assignment:'Unit 3 practice: solving two-step equations', accomplishment:'I finished 12 of the 15 practice problems and checked my answers.', progress:'Made progress', remaining:'Problems 13–15.' },
  { first:'Amira', last:'C', subjects:['English/Language Arts'], assignment:'Independent reading response', accomplishment:'I read two chapters and wrote a paragraph explaining how the main character changed.', progress:'Completed my work', remaining:'Nothing for today.' },
  { first:'Beckett', last:'F', subjects:['Science'], assignment:'Forces and motion lab questions', accomplishment:'I completed my data table. I could not figure out how to explain why the second trial was different.', progress:'Attempted my work but got stuck', remaining:'Finish the explanation for question 4.', help:'unasked' },
  { first:'Callie', last:'M', subjects:['Social Studies'], assignment:'Industrial Revolution webquest', accomplishment:'I finished the questions about factories and working conditions.', progress:'Completed my work', remaining:'Turn in the webquest.' },
  { first:'Dante', last:'R', subjects:['Math','Science'], assignment:'Spiral review and vocabulary practice', accomplishment:'I corrected the math problems I missed yesterday and studied the science vocabulary.', progress:'Made progress', remaining:'Review the science quiz notes.', help:'received' },
  { first:'Elena', last:'K', subjects:['English/Language Arts','Social Studies'], assignment:'Vocabulary journal and timeline', accomplishment:'I wrote my vocabulary sentences and added three events to the timeline.', progress:'Made progress', remaining:'Add the last two events to my timeline.' },
  { first:'Felix', last:'D', subjects:['Math'], assignment:'Spiral Review #19', accomplishment:'I was already finished with the review, so I checked my work again and read my book.', progress:'Already caught up', remaining:'No missing work.' },
  { first:'Gia', last:'L', subjects:['Science'], assignment:'Lab report: energy transfer', accomplishment:'I finished my conclusion after asking how to use evidence from the data table.', progress:'Completed my work', remaining:'Submit the lab report.', help:'received' },
  { first:'Hugo', last:'P', subjects:['Social Studies'], assignment:'Industrial Revolution webquest', accomplishment:'I found information for the first two questions but ran out of time organizing my notes.', progress:'Made progress', remaining:'Questions 3–5.' },
  { first:'Imani', last:'W', subjects:['English/Language Arts'], assignment:'Argumentative writing draft', accomplishment:'I wrote my claim and found two pieces of evidence.', progress:'Made progress', remaining:'Write the conclusion.' },
  { first:'Jasper', last:'V', subjects:['Math'], assignment:'Unit 3 lesson review', accomplishment:'I tried four equations. I still need help checking the ones with negative numbers.', progress:'Attempted my work but got stuck', remaining:'Rework the four equations.', help:'requested' },
  { first:'Keira', last:'N', subjects:['Science','Math'], assignment:'Review packet and practice problems', accomplishment:'I finished the science review and did the first five math questions.', progress:'Made progress', remaining:'Math problems 6–10.' },
  { first:'Luca', last:'H', subjects:['Other'], assignment:'Make up typing practice and organize Canvas assignments', accomplishment:'I checked my missing assignments and completed three minutes of typing.', progress:'Completed my work', remaining:'None.' },
  { first:'Maren', last:'S', subjects:['Social Studies'], assignment:'Primary source analysis', accomplishment:'I completed both source summaries and compared the authors’ opinions.', progress:'Completed my work', remaining:'Nothing.' },
  { first:'Nico', last:'G', subjects:['English/Language Arts'], assignment:'Reading comprehension practice', accomplishment:'I opened the assignment but was distracted and did not finish a question.', progress:'Did not complete work', remaining:'Finish all five questions.' },
  { first:'Orla', last:'T', subjects:['Math'], assignment:'Unit 3 study guide', accomplishment:'I finished the study guide and checked the answer explanations.', progress:'Completed my work', remaining:'Study for the quiz.' },
  { first:'Priya', last:'J', subjects:['Science'], assignment:'Makeup assignment: Newton’s laws', accomplishment:'I completed the assignment from yesterday and answered the example questions.', progress:'Completed my work', remaining:'Nothing for today.' },
  { first:'Quinn', last:'E', subjects:['Math','English/Language Arts'], assignment:'Practice worksheet and writing revision', accomplishment:'I finished the worksheet and revised my first paragraph.', progress:'Made progress', remaining:'Revise the second paragraph.' },
  { first:'Rowan', last:'A', subjects:['Social Studies'], assignment:'Industrial Revolution review', accomplishment:'My assignments were caught up, so I reviewed my notes and read my library book.', progress:'Already caught up', remaining:'No missing assignments.' },
  { first:'Sienna', last:'U', subjects:['Science'], assignment:'Science review packet', accomplishment:'I answered the vocabulary section and asked a question about energy.', progress:'Made progress', remaining:'Finish the graph on page 2.', help:'received' },
  { first:'Tariq', last:'Q', subjects:['Math'], assignment:'Unit 3 practice quiz', accomplishment:'I worked through the example problems and checked my notes.', progress:'Made progress', remaining:'Complete the last three questions.' },
  { first:'Vera', last:'Z', subjects:['English/Language Arts'], assignment:'Reading journal', accomplishment:'I finished my reading and added examples from the text to my journal.', progress:'Completed my work', remaining:'Nothing.' },
  { first:'Wesley', last:'X', subjects:['Science'], assignment:'Vocabulary flashcards', accomplishment:'I reviewed the vocabulary cards and wrote the definitions I missed.', progress:'Made progress', remaining:'Practice four more terms.' },
  { first:'Zara', last:'Y', subjects:['Social Studies'], assignment:'Timeline worksheet', accomplishment:'I added four events and checked their dates.', progress:'Completed my work', remaining:'Nothing for today.' },
]
const assistance = { received:'Requested and received assistance', requested:'Requested assistance but did not receive it', unasked:'Needed assistance but did not ask' }
export const DEMO_MEMBERS = samples.map((s,i) => ({ user_id: 'sample-' + (i + 1), first_name: s.first, last_initial: s.last }))

const earlier: Omit<Sample,'first'|'last'>[] = [
  { subjects:['Math'], assignment:'Unit 3 lesson practice', accomplishment:'I watched the example and completed the first six problems.', progress:'Made progress', remaining:'Finish problems 7–10.' },
  { subjects:['English/Language Arts'], assignment:'Reading and evidence notes', accomplishment:'I read the text and highlighted two sentences that support my answer.', progress:'Made progress', remaining:'Write the response.' },
  { subjects:['Science'], assignment:'Energy vocabulary review', accomplishment:'I finished the vocabulary notes and labeled the diagram.', progress:'Completed my work', remaining:'Review for the quiz.' },
  { subjects:['Social Studies'], assignment:'Industrial Revolution reading', accomplishment:'I read the first section and took notes about inventions.', progress:'Made progress', remaining:'Read the second section.' },
  { subjects:['Other'], assignment:'Check Canvas and make-up work', accomplishment:'I checked all classes and made a list of the assignments I need to finish.', progress:'Made progress', remaining:'Work through my missing assignments.' },
  { subjects:['Math'], assignment:'Spiral review', accomplishment:'I needed help with the word problem. After asking, I solved it using the example.', progress:'Completed my work', remaining:'None.', help:'received' },
  { subjects:['English/Language Arts'], assignment:'Writing outline', accomplishment:'I could not decide which evidence supported my claim.', progress:'Attempted my work but got stuck', remaining:'Ask for feedback on my outline.', help:'unasked' },
  { subjects:['Science'], assignment:'Forces and motion review', accomplishment:'I checked my science notes and finished the review questions.', progress:'Completed my work', remaining:'None.' },
]
export function demoDay(date: (typeof DEMO_DATES)[number]) {
  const day = DEMO_DATES.indexOf(date)
  const notSubmitted = new Set(day === 0 ? [20,21,22,23] : day === 1 ? [2,14,20] : [6,17,22,23,0])
  const reports = samples.flatMap((s,i): ReportRow[] => {
    if (notSubmitted.has(i)) return []
    const work = day === 0 ? s : earlier[(i + day * 3) % earlier.length]
    const min = String(5 + ((i * 7 + day * 4) % 24)).padStart(2,'0')
    return [{ id: date + '-' + (i+1), user_id: DEMO_MEMBERS[i].user_id,
      first_name: s.first, last_initial: s.last, subjects: work.subjects, assignments: work.assignment,
      accomplishments: work.accomplishment, progress: work.progress, needed_assistance: !!work.help,
      assistance: work.help ? assistance[work.help] : 'No assistance needed', remaining: work.remaining,
      submitted_at: date + 'T15:' + min + ':00-05:00' }]
  })
  const submitted = new Set(reports.map(r=>r.user_id))
  return { date, enrolled: DEMO_MEMBERS.length, submitted: reports.length, reports, missing: DEMO_MEMBERS.filter(m=>!submitted.has(m.user_id)) }
}
export function demoHistory(studentId: string) {
  return DEMO_DATES.flatMap(date => demoDay(date).reports.filter(r => r.user_id === studentId).map(r=>({...r,report_date:date})))
}
export function filterDemoReports(reports: ReportRow[], q = '', subject = '', progress = '') {
  const needle = q.trim().toLowerCase().slice(0,40)
  return reports.filter(r=>(!needle || (r.first_name+' '+r.last_initial).toLowerCase().includes(needle)) && (!subject || r.subjects.includes(subject)) && (!progress || r.progress===progress))
}
