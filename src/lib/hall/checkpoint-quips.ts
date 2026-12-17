import type {HallMood} from './look.ts'

export type CheckpointPhase='standby'|'preview'|'answering'|'final-seconds'|'closed'|'revealed'
type Quip={mood:HallMood;text:string}
type PublicTiming={status:string;expiresAt:string|null;serverNow:number;revealed:boolean}

// Only public timing and reveal state determine H.A.L.L.'s mood.
// Never use correctness, individual responses, XP or unrevealed statistics.
export function checkpointPhase(preview:boolean,boards:readonly PublicTiming[]):CheckpointPhase{
 if(preview)return 'preview'
 if(!boards.length)return 'standby'
 const open=boards.filter(b=>b.status==='open')
 if(open.length){
  const allTimed=open.every(b=>b.expiresAt!==null)
  if(allTimed&&open.every(b=>Date.parse(b.expiresAt!)-b.serverNow<=10000))return 'final-seconds'
  return 'answering'
 }
 return boards.every(b=>b.revealed)?'revealed':'closed'
}

export const CHECKPOINT_QUIPS:Record<CheckpointPhase,readonly Quip[]>={
 standby:[
  {mood:'amused',text:'The checkpoint is loading. The Department of Loading is taking full credit.'},
  {mood:'neutral',text:'Stand by, crawlers. My paperwork is ready. Your next question is pending.'},
  {mood:'suspicious',text:'No active checkpoint detected. Suspiciously peaceful.'},
  {mood:'dramatic',text:'The next challenge awaits official teacher authorization.'},
 ],
 preview:[
  {mood:'dramatic',text:'A new challenger approaches. It is a question. The budget was limited.'},
  {mood:'amused',text:'Please read the question. Staring dramatically at the ceiling is not a strategy.'},
  {mood:'suspicious',text:'The answer key is classified. Even my eyebrows have security clearance.'},
  {mood:'excited',text:'Checkpoint incoming! The Department of Questions has outdone itself.'},
  {mood:'malfunctioning',text:'Brain activation sequence initiated. Please do not reboot your brain.'},
  {mood:'amused',text:'A wild question appeared. Thinking is an extremely effective move.'},
 ],
 answering:[
  {mood:'dramatic',text:'The timer is running. Please deploy your own brain.'},
  {mood:'amused',text:'Read carefully. The answer is not hiding in the ceiling tiles.'},
  {mood:'suspicious',text:'Independent thinking detected. Glimmerdyne approves.'},
  {mood:'excited',text:'Crawlers, your mission is simple: think, choose, submit.'},
  {mood:'amused',text:'My processor is standing by. Your processor gets to do the work.'},
  {mood:'neutral',text:'The Department of Reasonable Decisions recommends reading every option.'},
 ],
 'final-seconds':[
  {mood:'dramatic',text:'Final seconds! The Department of Time refuses to negotiate.'},
  {mood:'shocked',text:'Time is disappearing. I have filed a complaint with the clock.'},
  {mood:'amused',text:'Submit when ready. The timer has declined my request for dramatic slow motion.'},
  {mood:'dramatic',text:'Countdown approaching zero. No emergency meeting of the clocks will be held.'},
 ],
 closed:[
  {mood:'suspicious',text:'Responses secured. The results are locked in a very official digital filing cabinet.'},
  {mood:'amused',text:'Time is up. The Department of Suspense is enjoying this moment.'},
  {mood:'dramatic',text:'Answers received. Awaiting authorization to open the vault.'},
  {mood:'neutral',text:'The checkpoint has ended. Stand by for the teacher’s debrief.'},
 ],
 revealed:[
  {mood:'excited',text:'Results are in! Imagine confetti. Glimmerdyne cut the confetti budget.'},
  {mood:'amused',text:'The real loot is understanding why. Corporate insists it cannot be traded.'},
  {mood:'dramatic',text:'Behold, the results! Now for the important part: the explanation.'},
  {mood:'excited',text:'Checkpoint complete. Every useful mistake is a clue for the next floor.'},
  {mood:'amused',text:'The Department of Learning has requested a dramatic pause for discussion.'},
  {mood:'neutral',text:'Debrief time. A good explanation is a legendary item in this dungeon.'},
 ],
}
export function checkpointQuip(phase:CheckpointPhase,seed:string):Quip{
 let hash=2166136261
 for(const c of seed)hash=Math.imul(hash^c.charCodeAt(0),16777619)
 const bank=CHECKPOINT_QUIPS[phase]
 return bank[(hash>>>0)%bank.length]
}
