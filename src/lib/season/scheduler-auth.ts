import { timingSafeEqual } from 'node:crypto'
export function schedulerAuthorized(
  secret: string | undefined,
  supplied: string | null,
) {
  if (!secret || !supplied) return false
  const expected = Buffer.from('Bearer ' + secret),
    actual = Buffer.from(supplied)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}
