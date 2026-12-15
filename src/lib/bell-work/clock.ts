// Sprint 19 · What the Bell Work clock says at a given (server-corrected) instant. Pure; shared by the teacher
// countdown and the projector. Windows come from the server session (opens 15 min before the bell, on-time
// cutoff 3 min after it, late answers accepted until class ends); this only describes them.
export type BellClock = { state: 'waiting' | 'open' | 'late' | 'closed'; seconds: number; text: string; detail: string }
const hm = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { timeZone: 'America/Indiana/Indianapolis', hour: 'numeric', minute: '2-digit' })
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
export function bellClock(now: number, deadline: number, opensAt?: number | null, closesAt?: number | null): BellClock {
  if (opensAt != null && now < opensAt) { const s = Math.ceil((opensAt - now) / 1000); return { state: 'waiting', seconds: s, text: `Bell Work opens at ${hm(opensAt)}`, detail: `in ${mmss(s)}` } }
  if (now < deadline) { const s = Math.ceil((deadline - now) / 1000); return { state: 'open', seconds: s, text: `${mmss(s)} until on-time cutoff`, detail: `Due at ${hm(deadline)}` } }
  if (closesAt == null) return { state: 'late', seconds: 0, text: 'On-time cutoff passed', detail: '' }
  if (now < closesAt) { const s = Math.ceil((closesAt - now) / 1000); return { state: 'late', seconds: s, text: 'On-time cutoff passed', detail: `Late answers accepted until ${hm(closesAt)}` } }
  return { state: 'closed', seconds: 0, text: 'Bell Work is closed for today', detail: '' }
}
