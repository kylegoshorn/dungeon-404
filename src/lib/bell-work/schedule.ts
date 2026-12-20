import {z} from 'zod'
import {schoolDate,validDate} from '../season/calendar.ts'
const time=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const slot=z.object({start:time,end:time}).refine(s=>s.end>s.start,'End must follow start')
export const scheduleInput=z.object({types:z.record(z.string().min(1).max(40),slot),defaultType:z.string(),wednesdayType:z.string(),overrides:z.record(z.string().refine(validDate),z.string().nullable()).default({}),holidays:z.array(z.string().refine(validDate)).max(400).default([])}).refine(c=>Boolean(c.types[c.defaultType]&&c.types[c.wednesdayType])&&Object.values(c.overrides).every(t=>t===null||Boolean(c.types[t])),'Schedule references an unknown type')
export type Schedule=z.infer<typeof scheduleInput>
export const SCHEDULE_CONFLICT='The schedule was updated in another tab. Refresh the schedule before saving your changes.'
/** Compare validated schedule values independently of JSON object key ordering. */
export function sameSchedule(a:unknown,b:unknown){
 const stable=(v:any):any=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v
 return JSON.stringify(stable(a==null?null:scheduleInput.parse(a)))===JSON.stringify(stable(b==null?null:scheduleInput.parse(b)))
}
const defaults:Record<string,string[][]>={ '8th:1':[['09:15','10:00'],['09:55','10:30'],['10:40','11:10']], '8th:2':[['10:05','10:50'],['10:35','11:10'],['11:15','11:45']], '7th:3':[['11:27','12:12'],['11:53','12:28'],['12:01','12:31']], '7th:4':[['12:47','13:32'],['13:03','13:38'],['12:36','13:06']] }
export function defaultSchedule(grade:string,period:string|number):Schedule|null{
 const slots=defaults[grade+':'+period];if(!slots)return null
 return {types:Object.fromEntries(['standard','wednesday','delay'].map((key,i)=>[key,{start:slots[i][0],end:slots[i][1]}])),defaultType:'standard',wednesdayType:'wednesday',overrides:{},holidays:[]}
}
export function schoolInstant(day:string,time:string){
 if(!validDate(day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Invalid school date or time')
 const target=Date.parse(day+'T'+time+':00Z');let guess=target
 for(let i=0;i<3;i++){
 const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Indiana/Indianapolis',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(guess));const v=Object.fromEntries(p.map(x=>[x.type,x.value]));const shown=Date.parse(`${v.year}-${v.month}-${v.day}T${v.hour}:${v.minute}:${v.second}Z`);guess+=target-shown
 }
 return new Date(guess)
}
export function sessionWindow(raw:unknown,day:string,calendarHolidays:string[]=[]){
 const c=scheduleInput.parse(raw);if(!validDate(day))throw Error('Invalid instructional date')
 const hasOverride=Object.hasOwn(c.overrides,day),weekday=new Date(day+'T12:00Z').getUTCDay()
 if(c.holidays.includes(day)||calendarHolidays.includes(day)||(!hasOverride&&(weekday===0||weekday===6))||hasOverride&&c.overrides[day]===null)throw Error('No instruction scheduled on this date')
 const type=hasOverride?c.overrides[day]!:(weekday===3?c.wednesdayType:c.defaultType),s=c.types[type];if(!s)throw Error('Configure a schedule first')
 const bell=schoolInstant(day,s.start),close=schoolInstant(day,s.end)
 return {type,opensAt:new Date(bell.getTime()-15*60000),deadline:new Date(bell.getTime()+3*60000),closesAt:close}
}
export {schoolDate}
