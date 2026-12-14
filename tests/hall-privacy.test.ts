import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scopeFor } from '../src/lib/hall/scope.ts'

const A = 'ae63165c-300a-4bed-b2db-ac378c43cc77', B = '0b1c2d3e-4f50-4617-8899-aabbccddeeff'
const S1 = '11111111-1111-4111-8111-111111111111', S2 = '22222222-2222-4222-8222-222222222222'

test('H.A.L.L. storage is scoped per crawler and per season', () => {
  assert.equal(scopeFor(A, S1), scopeFor(A, S1), 'stable for the same crawler and season')
  assert.notEqual(scopeFor(A, S1), scopeFor(B, S1), 'two crawlers on one device never share a cache')
  assert.notEqual(scopeFor(A, S1), scopeFor(A, S2), 'a new season starts a fresh cache')
  assert.notEqual(scopeFor(A, null), scopeFor(A, S1))
})

test('scope ids never contain the raw user or season id', () => {
  const s = scopeFor(A, S1)
  assert.ok(!s.includes(A) && !s.includes(A.slice(0, 8)) && !s.includes(S1.slice(0, 8)))
  assert.match(s, /^[0-9a-z]+$/)
})
