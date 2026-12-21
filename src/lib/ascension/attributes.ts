/**
 * Pure attribute arithmetic. Persistence, authorization, idempotent transactions,
 * class metadata and audited teacher corrections must be implemented by the caller.
 */
export const ATTRIBUTE_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const
export type Attribute = typeof ATTRIBUTE_KEYS[number]
export type Attributes = Record<Attribute, number>
export type AttributeState = { highestLevel: number; allocated: Attributes }
export const emptyAllocation = (): Attributes => ({ str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 })

function levelNumber(level: number): number {
  if (!Number.isSafeInteger(level) || level < 1) throw new Error('Level must be a positive whole number')
  return level
}

function checkedAllocation(value: Attributes): Attributes {
  if (!value || Object.keys(value).length !== ATTRIBUTE_KEYS.length || Object.keys(value).some(k => !ATTRIBUTE_KEYS.includes(k as Attribute))) throw new Error('Invalid attributes')
  const copy = emptyAllocation()
  for (const key of ATTRIBUTE_KEYS) {
    if (!Number.isSafeInteger(value[key]) || value[key] < 0) throw new Error('Attribute allocations must be nonnegative whole numbers')
    copy[key] = value[key]
  }
  return copy
}

/** Apply a new observed level to the high-water mark, including old-student backfill. */
export function reconcileAttributeLevel(state: AttributeState, currentLevel: number): AttributeState {
  const high = Math.max(levelNumber(state.highestLevel), levelNumber(currentLevel))
  const allocated = checkedAllocation(state.allocated)
  if (Object.values(allocated).reduce((a, b) => a + b, 0) > 3 * (high - 1)) throw new Error('Allocated points exceed earned points')
  return { highestLevel: high, allocated }
}

export function unspentPoints(state: AttributeState): number {
  const valid = reconcileAttributeLevel(state, state.highestLevel)
  return 3 * (valid.highestLevel - 1) - Object.values(valid.allocated).reduce((a, b) => a + b, 0)
}

/** The whole proposed allocation is validated before a caller saves it. */
export function allocateAttributes(state: AttributeState, additions: Attributes): AttributeState {
  const valid = reconcileAttributeLevel(state, state.highestLevel)
  const increment = checkedAllocation(additions)
  const sum = Object.values(increment).reduce((a, b) => a + b, 0)
  if (sum === 0 || sum > unspentPoints(valid)) throw new Error('Choose at least one point without exceeding your available points')
  const next = emptyAllocation()
  for (const key of ATTRIBUTE_KEYS) next[key] = valid.allocated[key] + increment[key]
  return { highestLevel: valid.highestLevel, allocated: next }
}
