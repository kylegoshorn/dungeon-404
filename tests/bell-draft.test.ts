import {test} from 'node:test'
import assert from 'node:assert/strict'
import {submitWithDraft} from '../src/lib/bell-work/draft.ts'

test('a lost connection and server rejection preserve a draft; a successful retry clears it', async () => {
  let draft: string | null = 'A fictional answer'
  const clear = () => { draft = null }
  const failed = await submitWithDraft(async (): Promise<{ok:boolean}> => { throw new Error('offline') }, clear)
  assert.equal(failed, null)
  assert.equal(draft, 'A fictional answer')
  const rejected = await submitWithDraft(async () => ({ok:false}), clear)
  assert.equal(rejected?.ok, false)
  assert.equal(draft, 'A fictional answer')
  const saved = await submitWithDraft(async () => ({ok:true}), clear)
  assert.equal(saved?.ok, true)
  assert.equal(draft, null)
})
