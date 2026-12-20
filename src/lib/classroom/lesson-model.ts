import {z} from 'zod'
import {OPENING_MODES,openingModeOf} from '../curriculum/opening.ts'
const text=z.string().max(6000).default('')
export const lessonBody=z.object({bellWork:text,expectedAnswer:text,gradingGuidance:text,objectives:text,successCriteria:text,agenda:text,typingReminder:text.default('Typing.com: three minutes today; normally 15 minutes in a full instructional week.'),materials:text,miniChallenges:text,projects:text,exitTickets:text,announcements:text,resources:text,teacherNotes:text,
 // Sprint 18 (curriculum engine). Optional, so lessons saved earlier still parse unchanged.
 openingMode:z.enum(OPENING_MODES).optional(),opening:text,location:z.string().max(120).default(''),standards:text,assessments:text,curriculumWorld:z.string().max(120).default(''),curriculumKey:z.string().max(80).default(''),dayLabel:z.string().max(60).default(''),
 // Pacing & display readiness: separate submission instructions. Blank means the projector's Turn In shows Assessments.
 turnIn:text,dailyLockDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()}).strict()
export const lessonInput=z.object({grade:z.enum(['6th','7th','8th']),course:z.string().trim().min(1).max(120),week:z.number().int().min(1).max(9),lessonNumber:z.number().int().min(1).max(999),instructionalDay:z.number().int().min(1).max(99),title:z.string().trim().min(1).max(300),cfuLessonId:z.uuid().nullable().default(null),body:lessonBody}).strict()
export type LessonInput=z.infer<typeof lessonInput>
// An explicit allowlist. Never serialize a whole template to the projector.
export function publicLesson(l:LessonInput){return {grade:l.grade,course:l.course,week:l.week,world:Math.ceil(l.week/3),lessonNumber:l.lessonNumber,instructionalDay:l.instructionalDay,title:l.title,bellWork:l.body.bellWork,objectives:l.body.objectives,successCriteria:l.body.successCriteria,agenda:l.body.agenda,typingReminder:l.body.typingReminder,materials:l.body.materials,miniChallenges:l.body.miniChallenges,projects:l.body.projects,exitTickets:l.body.exitTickets,announcements:l.body.announcements,resources:l.body.resources,openingMode:openingModeOf(l.body),opening:l.body.opening,location:l.body.location,standards:l.body.standards,assessments:l.body.assessments,turnIn:l.body.turnIn,curriculumWorld:l.body.curriculumWorld,dayLabel:l.body.dayLabel}}
export function rowLesson(r:Record<string,any>):LessonInput{return lessonInput.parse({grade:r.grade,course:r.course,week:r.week,lessonNumber:r.lesson_number,instructionalDay:r.instructional_day,title:r.title,cfuLessonId:r.cfu_lesson_id,body:r.body})}
