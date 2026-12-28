// Builds the achievement table (CSV and Markdown) from the REAL catalog plus the audit judgements below. Reads source only; changes nothing in the game.
//   node --experimental-strip-types --no-warnings docs/next-generation/data/build-achievement-audit.mjs
import { writeFileSync } from 'node:fs'
import { ACHIEVEMENTS } from '../../../src/lib/content/achievements.ts'
import { BELL_ACHIEVEMENTS } from '../../../src/lib/bell-work/recognition.ts'
const REWARD = { 'item-glasses-of-reading-the-manual': 'Item: Glasses of Reading the Manual', 'item-flag-of-floor-nine': 'Item: Flag of Floor Nine', 'item-the-copper-keycard': 'Item: The Copper Keycard', 'frame-gold-filigree': 'Frame: Gold Filigree' }
// Verdicts: KEEP already automatic, fine · REPAIR already automatic, needs a repair · AUTO make automatic in the next sprint · LINK automatic when the teacher verifies a linked objective ·
//           SUGGEST the app suggests, the teacher taps · TEACHER stays a personal decision of the teacher
const T = { // teacher-only today: [evidence already in the application, verdict, what could go wrong, recommendation]
  'tutorial-wasnt-optional': ['Yes. The welcome steps store "done" or "skipped" on the student record.', 'AUTO', 'Low. A student can tap through quickly; it is a one-time common badge.', 'Award when the student finishes the welcome steps. Require an explicit "done": older records without a value count as done in the code and must not be used.'],
  'read-the-manual': ['No. Reading directions is not recorded.', 'TEACHER', 'None beyond a wrong tap.', 'Keep. It is the only easy source of its item besides loot; offer it in a "recognize now" tray.'],
  'its-alive': ['Partly. A verified objective can stand for "first working program".', 'LINK', 'Low, the teacher verifies the work.', 'Link the badge to one objective per grade. Verifying the objective awards it.'],
  'the-duck-was-right': ['Partly. A verified debugging objective can stand for it.', 'LINK', 'Low, the teacher verifies the work.', 'Link to the debugging objective of the grade; keep the manual award as well.'],
  'keyboard-gladiator': ['Yes, when typing practice exists as an objective (category "Typing practice"). Typing.com itself sends nothing.', 'AUTO', 'Low. Must never be inferred from XP or sign-ins.', 'Award on the first verified typing objective.'],
  'home-row-hero': ['Yes, same source as above.', 'AUTO', 'Low.', 'Award on three verified typing objectives in one quarter. Excused ones are left out, never counted against the student.'],
  'academic-plot-armor': ['No reliable evidence.', 'TEACHER', 'Judging effort automatically would be wrong and sensitive.', 'Keep as a private teacher recognition.'],
  'unexpected-character-development': ['Yes. A wrong first answer followed by a correct answer on the linked recheck question.', 'REPAIR', 'A student could answer wrong on purpose and then right. One badge, once, no XP.', 'Already awarded automatically, but the student page still says "Teacher confirms". Correct the text only.'],
  'the-redemption-arc': ['No reliable evidence.', 'TEACHER', 'Publicly labels an earlier struggle.', 'Keep, private.'],
  'return-of-the-missing-assignment': ['No. The app stores when the teacher verified, not when the student handed in.', 'TEACHER', 'Handing in late on purpose would pay off if automated.', 'Keep, private.'],
  'functioning-human': ['Partly. On-time Bell Work is recorded for grades 7 and 8 only.', 'SUGGEST', 'Low.', 'Suggest after five on-time openings; the teacher taps to award. Grade 6 stays manual.'],
  'bell-work-speedrun': ['Yes, submission time and bell time are recorded.', 'TEACHER', 'Rewards speed: rushed answers, and unfair to students with extra time.', 'Do not automate as a speed award. Reword to "settled in and on task".'],
  'remarkably-productive-tuesday': ['Partly. The weekly suggestions already detect a personal best week.', 'SUGGEST', 'Low. Compares a student only with their own earlier weeks.', 'Add it as a one-tap choice to the existing weekly suggestions.'],
  'employee-of-the-minute': ['No.', 'TEACHER', 'None beyond a wrong tap.', 'Keep. Good candidate for the "recognize now" tray.'],
  'department-of-unexpected-outcomes': ['No.', 'TEACHER', 'None beyond a wrong tap.', 'Keep.'],
  'error-404-bug-not-found': ['Partly. A verified project objective can stand for it.', 'LINK', 'Low, the teacher verifies the work.', 'Link to the project objective that includes a run check.'],
  'tried-it-first': ['No. Help requests must not be used, so asking for help never costs anything.', 'TEACHER', 'Automating it would discourage asking for help.', 'Keep.'],
  'great-question': ['Yes. The quick XP reason "Great question" is stored with the teacher and an undo mark.', 'AUTO', 'Low. The teacher already chose the reason.', 'Award on the first quick XP with this reason that is not undone.'],
  'mini-challenge-master': ['Yes, when mini-challenges exist as objectives.', 'AUTO', 'Low.', 'Award when every required mini-challenge of one week is complete, at least two; excused ones are left out of the set.'],
  'project-launch-day': ['Yes. A verified objective of category Project.', 'REPAIR', 'Low.', 'Already awarded automatically, but the text says "Teacher confirms". Correct the text only.'],
  'quiz-survivor': ['Yes. A verified objective of category Quiz.', 'REPAIR', 'Low.', 'Already awarded automatically, but the text says "Teacher confirms". Correct the text only.'],
  'team-player-plus': ['No.', 'TEACHER', 'None beyond a wrong tap.', 'Keep.'],
  'helpful-crawler': ['Yes. The quick XP reason "Helping a classmate" is stored.', 'AUTO', 'Low. Counting different days stops one lively lesson from filling it.', 'Award after three different days with this reason.'],
  'focused-like-a-laser': ['Yes. The quick XP reason "Focused work" is stored.', 'AUTO', 'Low.', 'Award after three different days with this reason.'],
  'clean-workstation': ['No.', 'TEACHER', 'None beyond a wrong tap.', 'Keep. Suited to awarding a whole table at once.'],
  'the-comeback-kid': ['No reliable evidence.', 'TEACHER', 'Publicly labels an earlier struggle.', 'Keep, private.'],
  'certified-dungeon-survivor': ['Yes, if the quarter has required objectives.', 'SUGGEST', 'Without a minimum, a quarter with one objective would give a legendary badge.', 'In week 9 list the students whose required objectives are all complete or excused (at least five complete). The teacher confirms the list once.'],
}
const A = { // automatic today: [evidence, verdict, risk, recommendation]
  xp: ['Yes, XP ledger.', 'KEEP', 'Undoing the XP does not remove the badge. Harmless.', 'Keep.'],
  level: ['Yes, student level.', 'KEEP', 'None. Lifetime badge, so quarter 2 offers nothing new.', 'Keep; add quarterly level badges to the new chapter.'],
  race: ['Yes.', 'KEEP', 'None.', 'Keep.'], class: ['Yes.', 'KEEP', 'None.', 'Keep.'], companion: ['Yes.', 'KEEP', 'None.', 'Keep.'], equip: ['Yes.', 'KEEP', 'None.', 'Keep.'], title: ['Yes.', 'KEEP', 'None. The starter titles count, so it is reachable on day one.', 'Keep.'],
  boxes: ['Yes.', 'KEEP', 'If "Grant box" is repeated after a dropped connection, the student gets two boxes.', 'Keep; let the server recognize a repeated box grant, as it already does for XP.'],
  collection: ['Yes, inventory.', 'REPAIR', 'Items given by the teacher, an event or an achievement are not checked until the next box or craft.', 'Check after every way of receiving an item. Show "7 of 10".'],
  rarity: ['Yes, inventory.', 'REPAIR', 'Same delay as the collection badges.', 'Check after every way of receiving an item.'],
  craft: ['Yes.', 'KEEP', 'Practically out of reach: in the simulation almost nobody could craft in a whole quarter.', 'Keep the badge; the salvage economy needs a decision (see PROGRESSION_AUDIT.md).'],
  keycard: ['Yes, but the teacher awards the keycard and no written rule says when.', 'KEEP', 'Unequal treatment between classes, because there is no rule.', 'Keep; define keycards (sprint 3).'], 'all-keycards': ['Yes, same as above.', 'KEEP', 'Same as above.', 'Keep.'],
  objectives: ['Yes, verified objectives. Nothing counts if no objectives are created.', 'KEEP', 'Objectives are written by hand; excused ones do not count.', 'Keep; show "3 of 5".'],
  boss: ['Yes, the week record of the grade.', 'REPAIR', 'Checked only at the moment of victory. A student whose check fails or who changes class that day waits for the next victory.', 'Check again later, but only for students who were enrolled at the time of the victory.'],
  floor: ['Yes, the week record of the grade.', 'REPAIR', 'Releasing a week early by mistake gives it to the whole grade for good. Late arrivals wait for the next release; after week 9 they miss it.', 'Award from the calendar week, not from the release click; include late arrivals the next day.'],
  event: ['Yes, the event contributions the teacher records.', 'KEEP', 'Absent students miss it, but any later event counts.', 'Keep.'],
}
const BELL = { 'first-signal': 'Award at the first recorded Bell Work answer.', 'on-time-streak': 'Award after ten on-time answers. It is a total, not a streak; an absence never resets it.', 'full-week': 'Award when no required Bell Work of a finished week is missing. Excused and absent days are left out.', 'world-complete': 'Three such weeks in one world; weeks without required Bell Work are neutral.', 'quarter-complete': 'No missing required Bell Work in the quarter, with at least six weeks that had some.', 'makeup-recovery': 'Award when the makeup answer is handed in.' }
const CHECK = [['ach-first-checkpoint', 'Checkpoint Cleared', 'Answer one closed lesson check.'], ['ach-checkpoint-five', 'Regularly Scheduled Understanding', 'Answer five closed lesson checks in one quarter.'], ['ach-checkpoint-ten-correct', 'The Evidence Department', 'Ten correct answers in closed lesson checks in one quarter.'], ['ach-checkpoint-perfect-set', 'Suspiciously Well Prepared', 'All three questions of one lesson check correct.']]
const LABEL = { KEEP: 'Keep', REPAIR: 'Repair', AUTO: 'Automate next', LINK: 'Link to an objective (sprint 2)', SUGGEST: 'Suggest, teacher taps', TEACHER: 'Teacher decides' }
const DUP = 'Can only be stored once per student for life (primary key). A teacher revoke blocks automatic re-award.'
const rows = []
for (const a of ACHIEVEMENTS) {
  const key = a.id.replace(/^ach-/, ''), manual = a.trigger.type === 'teacher', x = manual ? T[key] : A[a.trigger.type]
  if (!x) throw Error('No judgement for ' + a.id)
  const auto = !manual || ['unexpected-character-development', 'project-launch-day', 'quiz-survivor'].includes(key)
  rows.push({ id: a.id, name: a.name, group: a.category, rarity: a.rarity, requirement: a.condition, reward: a.reward ? REWARD[a.reward] ?? a.reward : 'None', automatic: auto ? 'Yes' : 'No', teacher: !auto ? 'Yes, every award' : manual || ['objectives', 'boss', 'keycard', 'all-keycards', 'event'].includes(a.trigger.type) ? 'Indirectly (teacher verifies or records)' : a.trigger.type === 'floor' ? 'Indirectly (release or calendar)' : 'No', evidence: x[0], type: 'Permanent, once', duplicate: DUP, risk: x[2], verdict: LABEL[x[1]], recommendation: x[3] })
}
for (const b of BELL_ACHIEVEMENTS) rows.push({ id: b.id, name: b.name, group: 'Bell Work (hidden, status "review")', rarity: b.rarity, requirement: b.condition, reward: 'None', automatic: 'Not active', teacher: 'Yes: needs approved Bell Work grades, which the normal weekly routine does not create', evidence: 'Yes for grades 7 and 8: every first answer is stored with its time. Grade 6 has no written Bell Work.', type: 'Permanent, once', duplicate: DUP, risk: 'Any non-empty answer counts, so reward completion, not quality.', verdict: LABEL.AUTO, recommendation: BELL[b.key] })
for (const [id, name, requirement] of CHECK) rows.push({ id, name, group: 'Lesson checks (created when first earned)', rarity: 'common', requirement, reward: 'None', automatic: 'Yes', teacher: 'Indirectly (teacher runs the lesson check)', evidence: 'Yes, stored answers of closed questions.', type: 'Permanent, once', duplicate: DUP, risk: 'Invisible in the student list until the first student in the school earns it; then the total changes for everybody.', verdict: LABEL.REPAIR, recommendation: 'Create them from the start so students can see the goal. Show "3 of 5".' })
if (rows.length !== 67) throw Error('Expected 67, got ' + rows.length)
const COLS = [['id', 'ID'], ['name', 'Name'], ['group', 'Group'], ['rarity', 'Rarity'], ['requirement', 'Requirement'], ['reward', 'Current reward'], ['automatic', 'Awarded automatically today'], ['teacher', 'Teacher needed today'], ['evidence', 'Evidence already in the application'], ['type', 'Repeatable, seasonal or permanent'], ['duplicate', 'Duplicate protection'], ['risk', 'Possible exploitation or problem'], ['verdict', 'Verdict'], ['recommendation', 'Recommendation']]
const q = v => `"${String(v).replaceAll('"', '""')}"`
const here = new URL('.', import.meta.url)
writeFileSync(new URL('achievements.csv', here), '\ufeff' + [COLS.map(c => q(c[1])).join(','), ...rows.map(r => COLS.map(c => q(r[c[0]])).join(','))].join('\r\n') + '\r\n')
const cell = v => String(v).replaceAll('|', '\\|')
const groups = [...new Set(rows.map(r => r.group))]
let md = '# All 67 achievements\n\nBuilt from the real catalog by `data/build-achievement-audit.mjs`. The same table for a spreadsheet: `data/achievements.csv`.\n\nTrue for every row, so not repeated below: **none gives XP**; each is **permanent and can be earned once per student for life**; duplicates are impossible because the database accepts one record per student and achievement; if you revoke one, it is never awarded automatically again.\n'
for (const g of groups) { md += `\n## ${g}\n\n| Name | Rarity | Requirement | Reward | Automatic today | Teacher needed | Evidence in the app | What could go wrong | Verdict and recommendation |\n|---|---|---|---|---|---|---|---|---|\n`; for (const r of rows.filter(r => r.group === g)) md += `| ${[`**${r.name}**`, r.rarity, r.requirement, r.reward, r.automatic, r.teacher, r.evidence, r.risk, `**${r.verdict}.** ${r.recommendation}`].map(cell).join(' | ')} |\n` }
writeFileSync(new URL('../ACHIEVEMENT_TABLE.md', here), md)
const count = k => rows.reduce((m, r) => (m[r[k]] = (m[r[k]] ?? 0) + 1, m), {})
console.log(rows.length, count('verdict'), count('automatic'), count('reward'))
