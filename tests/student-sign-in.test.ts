import {test} from 'node:test'
import assert from 'node:assert/strict'
import {studentSignInName,uniquePinMatch} from '../src/lib/security/student-sign-in.ts'
import {hashSecret} from '../src/lib/seed.ts'

test('first name and last initial normalize without a surname',()=>{
 assert.deepEqual(studentSignInName('  ALEX  ','g.'),{first:'alex',initial:'g'})
 assert.throws(()=>studentSignInName('Alex','Goshorn'))
})
test('PIN distinguishes same-name students; ambiguous identical PINs never log in',()=>{
 const a={id:'a',password_hash:hashSecret('482915')},b={id:'b',password_hash:hashSecret('673824')}
 assert.equal(uniquePinMatch([a,b],'482915')?.id,'a')
 assert.equal(uniquePinMatch([a,b],'673824')?.id,'b')
 assert.equal(uniquePinMatch([a,b],'111111'),null)
 assert.equal(uniquePinMatch([a,{id:'c',password_hash:hashSecret('482915')}],'482915'),null)
})
