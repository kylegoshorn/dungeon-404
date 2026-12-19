import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveClass, type ScopeClass } from '../src/lib/scope.ts'
const c = (id: string, grade: string, period: string): ScopeClass => ({ id: id.padEnd(36, '0'), name: `${grade} ${period}`, grade, period })
const seventh = c('a1', '7th', '3'), eighth = c('b1', '8th', '1'), eighth2 = c('b2', '8th', '2')
const classes = [seventh, eighth, eighth2]
test('single-class pages honor the requested grade ahead of an unrelated remembered class', () => {
  const saved = { cls: eighth.id, grade: '8th', scope: 'class' }
  assert.equal(resolveClass(classes, undefined, saved, '7th')?.id, seventh.id)
  assert.equal(resolveClass(classes, seventh.id, saved, '8th')?.id, seventh.id)
  assert.equal(resolveClass(classes, undefined, saved, '6th'), null)
  assert.equal(resolveClass(classes, undefined, saved)?.id, eighth.id)
  assert.equal(resolveClass(classes, undefined, { ...saved, cls: eighth2.id }, '8th')?.id, eighth2.id)
})
