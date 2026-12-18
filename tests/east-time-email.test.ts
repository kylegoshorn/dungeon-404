import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { notificationText } from '../src/lib/east-time/email.ts'

const team = {id:'0b5e3c1e-1111-4222-8333-444455556666', name:'Team Stanford'}
const day = '2027-01-12'
const content = () => notificationText(team, day, {enrolled:25, submitted:22}, 'https://dungeon-404.vercel.app', 'Mr. Goshorn')

test('styled aggregate notification shares the same secure report link and text fallback', () => {
  const m = content()
  assert.equal(m.subject, 'Team Stanford — East Time Daily Report — Tuesday, January 12, 2027')
  assert.match(m.body, /Students enrolled: 25\nReports submitted: 22\nNo report submitted: 3/)
  assert.match(m.htmlBody, /25<\/div>.*Enrolled/)
  assert.match(m.htmlBody, /22<\/div>.*Submitted/)
  assert.match(m.htmlBody, /3<\/div>.*Not submitted/)
  assert.ok(m.htmlBody.includes(m.link.replace('&','&amp;')))
  assert.ok(m.body.includes(m.link))
  assert.doesNotMatch(m.htmlBody, /<(?:img|script|iframe|form)\b/i)
})

test('all user-controlled HTML values are escaped and insecure portal links rejected', () => {
  const m = notificationText({...team,name:'<img src=x onerror="x"> & Team'}, day, {enrolled:2,submitted:2}, 'https://example.org', '<script>bad</script>')
  assert.ok(m.htmlBody.includes('&lt;img src=x onerror=&quot;x&quot;&gt; &amp; Team'))
  assert.ok(m.htmlBody.includes('&lt;script&gt;bad&lt;/script&gt;'))
  assert.doesNotMatch(m.htmlBody, /<(?:img|script)\b/i)
  assert.throws(() => notificationText(team,day,{enrolled:0,submitted:0},'http://example.org','Teacher'), /secure/)
})

const script = readFileSync(new URL('../apps-script/EastTimeMailer.gs', import.meta.url), 'utf8')
test('public setup script is identical to the version-controlled mailer', () => {
  assert.equal(readFileSync(new URL('../public/east-time-mailer.txt', import.meta.url), 'utf8'), script)
})

function harness(sender='teacher@school.example', quota=100) {
  const calls: any[] = [], sends: any[] = [], installs: number[] = [], deleted: any[] = []
  const trigger = {getHandlerFunction:()=> 'sendEastTimeNotifications'}
  const other = {getHandlerFunction:()=> 'other'}
  const builder = {timeBased:()=>builder,everyMinutes:(minutes:number)=>{installs.push(minutes);return builder},create:()=>{}}
  const lock = {tryLock:()=>true,releaseLock:()=>{}}
  const ctx = {
    console:{log:()=>{}}, LockService:{getScriptLock:()=>lock},
    PropertiesService:{getScriptProperties:()=>({getProperty:(k:string)=>k==='D404_URL'?'https://dungeon-404.vercel.app':'fake-key'})},
    Session:{getEffectiveUser:()=>({getEmail:()=>sender})},
    MailApp:{getRemainingDailyQuota:()=>quota,sendEmail:(...args:any[])=>sends.push(args)},
    ScriptApp:{getProjectTriggers:()=>[trigger, other],deleteTrigger:(t:any)=>deleted.push(t),newTrigger:()=>builder}
  }
  runInNewContext(script,ctx)
  const functions = ctx as any
  functions.call_ = (_url:string,_key:string,payload:any) => {
    calls.push(payload)
    if(payload.action==='status') return {enabled:false,allowedDomain:'school.example'}
    if(payload.action==='claim') return {enabled:true,messages:[{id:'sample',to:['staff@school.example'],copyToSender:true,...content()}]}
    return {recorded:1}
  }
  return {functions,calls,sends,installs,deleted,trigger}
}
test('installer checks connection without a send, replaces only its trigger, and polls every 15 minutes', () => {
  const h = harness()
  h.functions.installEastTimeTrigger()
  assert.equal(h.calls.length,1)
  assert.equal(h.calls[0].action,'status')
  assert.equal(h.sends.length,0)
  assert.deepEqual(h.installs,[15])
  assert.deepEqual(h.deleted,[h.trigger])
  const wrong = harness('teacher@gmail.com')
  assert.throws(()=>wrong.functions.installEastTimeTrigger(), /school Google account/)
  assert.equal(wrong.installs.length,0)
})
test('mailer passes HTML and plain text to MailApp and reports success without real email', () => {
  const h = harness()
  h.functions.sendEastTimeNotifications()
  assert.equal(h.calls[0].sender,'teacher@school.example')
  assert.equal(h.sends.length,1)
  const [to, subject, body, options] = h.sends[0]
  assert.equal(to,'staff@school.example')
  assert.equal(subject,content().subject)
  assert.equal(body,content().body)
  assert.equal(options.htmlBody,content().htmlBody)
  assert.equal(options.bcc,'teacher@school.example')
  assert.equal(h.calls[1].results[0].ok,true)
  const low = harness('teacher@school.example',1)
  low.functions.sendEastTimeNotifications()
  assert.equal(low.sends.length,0)
  assert.equal(low.calls[1].results[0].ok,false)
})
