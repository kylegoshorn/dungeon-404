import {test} from 'node:test'
import assert from 'node:assert/strict'
import {submitWithDraft, clearBellDrafts, clearSubmittedDraft} from '../src/lib/bell-work/draft.ts'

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


test('sign-out clears only Bell Work drafts on a shared device', () => {
  const entries = new Map([['d404:bell-draft:student:session','answer'],['other','keep']])
  const storage = {get length(){return entries.size},key(i:number){return [...entries.keys()][i] ?? null},removeItem(key:string){entries.delete(key)}}
  clearBellDrafts(storage)
  assert.deepEqual([...entries], [['other','keep']])
})


test('confirmation does not erase a newer edit made during submission', () => {
  let value: string | null = 'newer answer'
  const storage = {getItem: () => value, removeItem: () => {value = null}}
  clearSubmittedDraft(storage, 'key', 'older answer')
  assert.equal(value, 'newer answer')
  clearSubmittedDraft(storage, 'key', 'newer answer')
  assert.equal(value, null)
})
