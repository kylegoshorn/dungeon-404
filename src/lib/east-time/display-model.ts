// Browser-local East Time display prototype. No student records, cloud writes, or automatic external integrations.
export const JOURNAL_PROMPTS = [
'Describe a challenge you overcame recently. What helped you succeed?',
'If you could improve one thing about your school, what would it be and why?',
'Describe a mistake that taught you something useful.',
'What makes someone a good teammate? Give an example.',
'Explain how you would teach a new student one school routine.',
'What is one skill you would like to learn this year? Why?',
'Describe a time you kept trying even when something was difficult.',
'Invent a useful tool for your classroom. How would it work?',
'What makes an explanation easy to understand?',
'Describe a place where you like to concentrate and why.',
'What is one small habit that could make your day better?',
'Write about a fictional character who solves a problem creatively.',
'Which is more important in a group project: planning or flexibility? Explain.',
'Imagine you are designing a library for the future. What would it include?',
'What makes feedback helpful?',
'Describe a time you changed your mind after learning something new.',
'Explain a game to someone who has never played it.',
'What does being responsible for your own learning look like?',
'Invent a new school club and explain its purpose.',
'How can someone show kindness without spending money?',
'What is one way technology makes learning easier?',
'What is one way technology can make learning harder?',
'Imagine a world without clocks. How would people organize their day?',
'Describe a problem a robot could solve for your community.',
'What makes a goal realistic?',
'Write a short story beginning with a surprising discovery.',
'What advice would you give yourself at the beginning of this quarter?',
'Explain why asking questions is useful.',
'Describe a task that becomes easier with practice.',
'What is the difference between being busy and being productive?',
'Imagine your classroom is on a spaceship. What rules would you create?',
'What is one invention you think people take for granted?',
'Describe how to prepare for a challenging assignment.',
'What qualities make a leader trustworthy?',
'Write a conversation between two characters who disagree respectfully.',
'What would make a school day feel successful?',
'If you could explore any place on Earth, where would you go and why?',
'Explain how a checklist can help someone finish a project.',
'Describe a time you learned from another person.',
'What is one subject you would like to understand better?',
'Invent a board game that teaches a useful skill.',
'What makes a story memorable?',
'Describe a useful way to handle distractions.',
'How can a group divide work fairly?',
'What does perseverance mean to you?',
'Write a persuasive paragraph about the value of reading.',
'Imagine you could ask an inventor three questions. What would they be?',
'Describe a small act that could improve your community.',
'What is the difference between a fact and an opinion? Give examples.',
'Explain how you would plan a project with a one-week deadline.',
'What does good digital citizenship look like?',
'Describe a fictional character facing a difficult decision.',
'What would you include in a guide for incoming middle school students?',
'How can people learn from failure without giving up?',
'Invent a new holiday that celebrates a useful habit.',
'What makes someone a good listener?',
'Describe how you would organize a messy workspace.',
'What is one way to make a difficult task feel manageable?',
'Write about a time a book, movie, or game made you think differently.',
'What are the advantages of working independently and with a partner?',
'Imagine you could design a new public park. Describe it.',
'Explain why it is useful to check your work before submitting it.',
'What is one question you wish you could ask a scientist?',
'Write about a fictional student who learns an unexpected lesson.',
'What makes a source of information trustworthy?',
'Describe a creative way to reuse an everyday object.',
'How could a school reduce waste?',
'What is one thing you can do today that your future self would appreciate?',
'Explain the difference between a short-term and a long-term goal.',
'Write a review of a book, game, or activity you would recommend.',
'Describe an imaginary device that helps people learn.',
'What is one accomplishment you are proud of this quarter, and what comes next?'
] as const
export type MathResource={id:string;week:string;title:string;url:string}
export const ACTIVITY_OPTIONS=[['auto','Automatic — based on weekday'],['ela','ELA Journal'],['math','Math Practice'],['friday','iPad Free Choice'],['announcements','Announcements only']] as const
export type ActivityOverride=typeof ACTIVITY_OPTIONS[number][0]
export type ActivityKind=Exclude<ActivityOverride,'auto'>
export type Published={date:string;slides:string;kind:ActivityKind;activityOverride?:ActivityOverride;prompt?:string;math?:MathResource}
export type DisplayState={slides:string;resources:MathResource[];days:Record<string,Published>;slideImage?:string;slideVersion?:number;projectorSize?:number;teamLogo?:string}
/** The full display (not just text) sits inside this fraction of the projector viewport. */
export const EAST_PROJECTOR_SIZES=[75,80,85,90,95,100] as const
export const DEFAULT_EAST_PROJECTOR_SIZE=90
export function eastProjectorSize(value:unknown):number{
 return EAST_PROJECTOR_SIZES.some(n=>n===value)?Number(value):DEFAULT_EAST_PROJECTOR_SIZE
}
export const EMPTY_DISPLAY:DisplayState={slides:'',resources:[],days:{}}
export function kindFor(date:string):Published['kind']|null {
  const n=new Date(date+'T12:00:00Z').getUTCDay()
  return n===1||n===3?'ela':n===2||n===4?'math':n===5?'friday':null
}
/** A manual choice applies only to the selected date, and never schedules student work on a non-instructional day. */
export function resolveActivity(date:string,instructional:boolean,override:ActivityOverride='auto'):ActivityKind|null {
  if(override==='announcements')return 'announcements'
  if(!instructional)return null
  return override==='auto'?kindFor(date):override
}
export function savedOverride(day?:Published):ActivityOverride {
  const value=day?.activityOverride
  return ACTIVITY_OPTIONS.some(([key])=>key===value)?value!:'auto'
}
export function previousWeek(date:string) {
  const d=new Date(date+'T12:00:00Z')
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7-7)
  return d.toISOString().slice(0,10)
}
export function availablePrompts(days:Record<string,Published>,date:string) {
  const used=new Set(Object.values(days).filter(d=>d.date!==date&&d.kind==='ela').map(d=>d.prompt))
  return JOURNAL_PROMPTS.filter(p=>!used.has(p))
}
/** Export only the deck's first slide, regardless of any selected slide in the shared URL.
 * The image is requested directly in the teacher's browser; never proxy a private school deck.
 */
export function slideLinks(value:string,version?:number) {
  try {
    const u=new URL(value.trim())
    if(u.protocol!=='https:'||u.hostname!=='docs.google.com'||u.username||u.password||u.port)return null
    const m=/^\/presentation\/d\/([A-Za-z0-9_-]{10,150})(?:\/|$)/.exec(u.pathname)
    if(!m||m[1]==='e')return null
    const root='https://docs.google.com/presentation/d/'+m[1]
    const png=new URL(root+'/export/png')
    const view=new URL(root+'/edit')
    const resourceKey=u.searchParams.get('resourcekey')
    if(resourceKey&&/^[A-Za-z0-9_-]{1,200}$/.test(resourceKey)){
      png.searchParams.set('resourcekey',resourceKey);view.searchParams.set('resourcekey',resourceKey)
    }
    if(typeof version==='number'&&Number.isFinite(version)&&version>0)png.searchParams.set('v',String(version))
    return {image:png.href,view:view.href}
  } catch {return null}
}
// Optional local, single-slide PNG/JPEG/WebP backup for school-restricted Google exports.
export const MAX_SLIDE_BYTES=2*1024*1024
export function isSlideImage(value:unknown):value is string {
  return typeof value==='string'&&value.length<=Math.ceil(MAX_SLIDE_BYTES/3)*4+40&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
}
/** Team logo images are browser-local and smaller than a full announcement slide. */
export const MAX_LOGO_BYTES=512*1024
export function isTeamLogo(value:unknown):value is string {
 return typeof value==='string'&&value.length<=Math.ceil(MAX_LOGO_BYTES/3)*4+40&&isSlideImage(value)
}
/** Only this named school team gets the user's supplied Stanford artwork by default.
 * Other teams still use their custom upload or the neutral ET mark.
 */
export function defaultEastLogo(teamName:unknown):string|undefined{
 return typeof teamName==='string'&&/^(?:team\s+)?stanford$/i.test(teamName.trim())?'/images/east-time/team-stanford.webp':undefined
}
export function worksheetLink(value:string) {
  try {
    const u=new URL(value.trim())
    if(u.protocol!=='https:'||u.username||u.password||u.port)return null
    if(u.hostname!=='drive.google.com'&&u.hostname!=='docs.google.com'&&!u.hostname.endsWith('.instructure.com'))return null
    return u.href
  }catch{return null}
}
