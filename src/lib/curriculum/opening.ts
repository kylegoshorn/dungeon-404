// Shared by server and client code: no Node or database imports here.
export const OPENING_MODES = ['written-required', 'written-optional', 'typing', 'other', 'none'] as const
export type OpeningMode = (typeof OPENING_MODES)[number]
export const OPENING_LABEL: Record<OpeningMode, string> = {
  'written-required': 'Required written Bell Work',
  'written-optional': 'Optional written Bell Work',
  typing: 'Typing.com (no written Bell Work)',
  other: 'Other opening activity (no written Bell Work)',
  none: 'No opening activity',
}
/** Lessons saved before Sprint 18 have no opening mode: a question means required written Bell Work. */
export function openingModeOf(body: { openingMode?: string; bellWork?: string }): OpeningMode {
  if (body.openingMode && (OPENING_MODES as readonly string[]).includes(body.openingMode)) return body.openingMode as OpeningMode
  return body.bellWork?.trim() ? 'written-required' : 'none'
}
export const isWritten = (m: OpeningMode) => m === 'written-required' || m === 'written-optional'
