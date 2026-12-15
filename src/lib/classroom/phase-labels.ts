// Shared by server and client: the classroom phases, in teaching order.
export const PHASES = [
  ['before', 'Before class'], ['bell-work', 'Bell Work'], ['instruction', 'Instruction'], ['independent', 'Independent work'],
  ['cfu', 'Check for understanding'], ['project', 'Project work'], ['cleanup', 'Cleanup'],
] as const
export type Phase = typeof PHASES[number][0]
export const PHASE_LABEL = Object.fromEntries(PHASES) as Record<Phase, string>
export const isPhase = (v: unknown): v is Phase => typeof v === 'string' && v in PHASE_LABEL
