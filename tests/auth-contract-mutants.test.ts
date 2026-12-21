// Proves the P2-F checks have teeth: each deliberately broken reference variant must FAIL the check written for
// its defect, while the correct reference passes it (tests/auth-concurrency.test.ts with AUTH_IMPL=reference).
// Test-only; fictional data; deterministic on any database.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as C from './auth-checks.ts'
import { referenceImpl } from './auth-harness.ts'
import type { Mutation } from './p2f-reference.ts'

const cases: [Mutation, string, (impl: ReturnType<typeof referenceImpl>) => Promise<string>][] = [
  ['refund-by-bucket', 'refunds by bucket instead of by exact row id', C.exactRefund],
  ['oversize-charges', 'charges every candidate of an oversized (>12) group', C.oversizedGroup],
  ['no-recheck', 'creates the session without revalidating the credential', C.resetDuringVerification],
  ['no-recheck', 'creates the staff session without revalidating the password', C.staffSessionAfterRecovery],
  ['inflight-refuses', 'refuses legitimate sign-ins while others are in flight', C.waitsOutsideTransactions],
  ['wait-in-transaction', 'waits inside the reservation transaction', C.waitsOutsideTransactions],
  ['unbounded-hashing', 'runs scrypt without a concurrency bound', C.boundedHashing],
]

for (const [mutation, defect, check] of cases) {
  test(`mutant "${mutation}" (${defect}) is caught by ${check.name}`, async t => {
    const err = await check(referenceImpl({ mutation })).then(() => null, (e: Error) => e)
    assert.ok(err, `${check.name} did not detect a reference that ${defect}`)
    assert.equal(err.name, 'AssertionError', `failed by assertion, not by crashing: ${err.message}`)
    t.diagnostic(`caught: ${err.message.split('\n')[0]}`)
  })
}
