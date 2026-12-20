// Name-based sign-in uses the existing hashed code and never selects an ambiguous account.
import {cleanFirstName,cleanLastInitial} from '../identity.ts'
import {verifySecret} from '../secrets.ts'
import type {Db} from '../db.ts'
import {STUDENT_LOCK,studentBucket} from './accounts.ts'

export function studentSignInName(first:string,initial:string){
 return {first:cleanFirstName(first).toLowerCase(),initial:cleanLastInitial(initial).toLowerCase()}
}

export function uniquePinMatch<T extends {password_hash:string}>(candidates:T[],pin:string):T|null{
 const matches=candidates.filter(c=>verifySecret(c.password_hash,pin))
 return matches.length===1?matches[0]:null
}

export type StudentPinAttempt<T>={status:'matched';student:T}|{status:'invalid';reason?:'confirm'}|{status:'locked'}

/**
 * Serialize the check and any failure records so simultaneous guesses cannot bypass the limit.
 * `confirm` is an extra check for the uniquely matched account (the demo passcode). When it fails, the attempt is a
 * failure charged to the network and to that account only, so the extra secret cannot be guessed without limit.
 */
export async function attemptStudentPin<T extends {password_hash:string;crawler_name:string}>(
 db:Db, candidates:T[], pin:string, networkBucket:string, fallbackName?:string, confirm?:(student:T)=>boolean,
):Promise<StudentPinAttempt<T>>{
 const accounts=[...new Set(candidates.length ? candidates.map(c=>studentBucket(c.crawler_name)) : fallbackName ? [studentBucket(fallbackName)] : [])].sort()
 const buckets=[...new Set([networkBucket,...accounts])].sort()
 return db.tx(async q=>{
  for(const bucket of buckets)await q.query('select pg_advisory_xact_lock(hashtextextended($1::text,0))',[`student-login:${bucket}`])
  for(const bucket of buckets){
   const [r]=await q.query<{n:number}>(`select count(*)::int as n from login_attempts where bucket=$1 and attempted_at > now() - make_interval(mins => $2::int)`,[bucket,STUDENT_LOCK.minutes])
   if(r.n >= (bucket===networkBucket ? 120 : STUDENT_LOCK.max))return {status:'locked'}
  }
  const matches=candidates.filter(candidate=>verifySecret(candidate.password_hash,pin))
  if(matches.length===1){
   if(!confirm||confirm(matches[0]))return {status:'matched',student:matches[0]}
   for(const bucket of [...new Set([networkBucket,studentBucket(matches[0].crawler_name)])].sort())await q.query('insert into login_attempts(bucket) values ($1)',[bucket])
   return {status:'invalid',reason:'confirm'}
  }
  // An ambiguous but correct PIN is not charged to either account; retain the network abuse limit.
  if(matches.length>1){await q.query('insert into login_attempts(bucket) values ($1)',[networkBucket]);return {status:'invalid'}}
  for(const bucket of buckets)await q.query('insert into login_attempts(bucket) values ($1)',[bucket])
  if(Math.random()<0.05)await q.query(`delete from login_attempts where attempted_at < now() - interval '1 day'`)
  return {status:'invalid'}
 })
}
