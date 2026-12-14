// Original H.A.L.L. recognition announcements (Sprint 12). Corporate-satire tone aimed at H.A.L.L. and
// "the company", never at the crawler. No references to grades, intelligence, appearance, identity,
// disability, attendance or personal circumstances. {crawler} is always a gamer tag, never a real name.

export type RecognitionLine = { id: string; headline: string; body: string; expression: string }

export const RECOGNITION_LINES: RecognitionLine[] = [
  { id: 'employee-of-the-week', headline: 'EMPLOYEE OF THE WEEK', expression: 'excited',
    body: 'Corporate has reviewed the paperwork and discovered someone doing an exceptionally good job. This was not included in our projections. Congratulations, {crawler}.' },
  { id: 'unexpected-protagonist', headline: 'UNEXPECTED PROTAGONIST', expression: 'impressed',
    body: 'The writers have requested additional screen time for {crawler}. Apparently, the audience has spoken.' },
  { id: 'excessive-competence', headline: 'THE DEPARTMENT OF EXCESSIVE COMPETENCE', expression: 'shocked',
    body: '{crawler}, your accomplishment has exceeded the department\'s expectations. Several managers are now updating their résumés.' },
  { id: 'certified-legend', headline: 'CERTIFIED LEGEND', expression: 'excited',
    body: 'Congratulations, {crawler}. Your name has been added to the official corporate wall of legends. We have even spelled it correctly.' },
  { id: 'memo-of-appreciation', headline: 'MEMO OF APPRECIATION', expression: 'smug',
    body: 'A memo of appreciation has been issued to {crawler}. It has been laminated. Lamination is our highest honor.' },
  { id: 'quarterly-highlight', headline: 'QUARTERLY HIGHLIGHT REEL', expression: 'impressed',
    body: 'Our highlight reel was running short. {crawler} fixed that personally. The editing department is thrilled and slightly overworked.' },
  { id: 'trophy-budget', headline: 'TROPHY BUDGET APPROVED', expression: 'excited',
    body: 'Finance has approved emergency trophy spending for {crawler}. Finance would like everyone to know this does not happen often.' },
  { id: 'plaque-installed', headline: 'PLAQUE INSTALLED', expression: 'smug',
    body: 'A commemorative plaque for {crawler} has been bolted to the Hall of Legends. Maintenance used the good bolts.' },
  { id: 'ratings-spike', headline: 'RATINGS SPIKE DETECTED', expression: 'shocked',
    body: 'Viewer engagement just spiked. Analysts traced it to {crawler}. Analysts are now asking for autographs, which is against policy.' },
  { id: 'teamwork-protocol', headline: 'TEAMWORK PROTOCOL ACTIVATED', expression: 'impressed',
    body: '{crawler} helped the whole party move forward. The company did not know cooperation was a supported feature. We are updating the manual.' },
  { id: 'creative-department', headline: 'CREATIVE DEPARTMENT ALERT', expression: 'excited',
    body: 'The Creative Department has reviewed work by {crawler} and requested a nap to recover from being impressed.' },
  { id: 'problem-solved', headline: 'TICKET CLOSED: PROBLEM SOLVED', expression: 'impressed',
    body: 'A problem was reported. {crawler} solved it. The help desk would like to know how and is too proud to ask.' },
]

const BY_CATEGORY: Record<string, string[]> = {
  effort: ['employee-of-the-week', 'memo-of-appreciation', 'plaque-installed'],
  creativity: ['creative-department', 'ratings-spike', 'unexpected-protagonist'],
  improvement: ['unexpected-protagonist', 'quarterly-highlight', 'memo-of-appreciation'],
  collaboration: ['teamwork-protocol', 'employee-of-the-week'],
  'problem-solving': ['problem-solved', 'excessive-competence'],
  contribution: ['employee-of-the-week', 'teamwork-protocol', 'plaque-installed'],
  academic: ['excessive-competence', 'certified-legend', 'trophy-budget'],
  custom: ['certified-legend', 'trophy-budget', 'plaque-installed', 'ratings-spike'],
}

/** Deterministic pick so the same award always narrates the same way (stable across retries). */
export function recognitionLine(category: string, seed: string): RecognitionLine {
  const ids = BY_CATEGORY[category] ?? BY_CATEGORY.custom
  let h = 0
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const id = ids[h % ids.length]
  return RECOGNITION_LINES.find(l => l.id === id)!
}

export function fillLine(text: string, crawler: string) {
  return text.replaceAll('{crawler}', crawler)
}
