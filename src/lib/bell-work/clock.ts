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

/**
 * Free tier: when should the student's Bell Work panel refresh next? The countdown runs locally, so only the
 * moments when the server's answer can change matter: 2 s after the next opens/deadline/closes boundary if it
 * falls within the minute, otherwise 60 s (teacher-side changes). `now`/`clientAt` measure server-clock skew.
 */
export function nextBellPoll(data: { now?: string; clientAt?: number; sessions?: { opensAt: string; deadline: string; closesAt: string }[] } | null, clientNow: number) {
  const skew = data?.now && data.clientAt ? Date.parse(data.now) - data.clientAt : 0
  const serverNow = clientNow + skew
  const next = (data?.sessions ?? []).flatMap(s => [s.opensAt, s.deadline, s.closesAt]).map(t => Date.parse(t))
    .filter(t => Number.isFinite(t) && t > serverNow).sort((a, b) => a - b)[0]
  return next !== undefined && next - serverNow < 60_000 ? Math.max(1000, next - serverNow + 2000) : 60_000
}
