import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { actionError, SIGNED_OUT, BELL_SIGNED_OUT } from '../src/lib/action-error.ts'

test('a sign-in that ended is explained in plain words; other messages are unchanged', () => {
  assert.equal(actionError(new Error('Not authorized'), 'x'), SIGNED_OUT)
  assert.equal(actionError(new Error('Not authorized'), 'x', BELL_SIGNED_OUT), BELL_SIGNED_OUT)
  assert.equal(actionError(new Error('Bell Work is closed'), 'x'), 'Bell Work is closed'); assert.equal(actionError(null, 'Unable to save'), 'Unable to save')
  assert.match(BELL_SIGNED_OUT, /answer is still here/i)
})
test('no action shows a raw error message without handling an ended sign-in', () => {
  for (const f of readdirSync('src/app/actions')) {
    const s = readFileSync('src/app/actions/' + f, 'utf8')
    if (/assertRole/.test(s) && /error: ?(\(e as Error\)|e instanceof Error ?\? ?e)\.message/.test(s)) assert.match(s, /Not authorized|actionError/, f)
  }
})
