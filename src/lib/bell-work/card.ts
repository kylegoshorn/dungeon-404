// What the student's Bell Work card shows. Pure, so every state is tested. The server decides what is accepted.
import type { BellClock } from './clock.ts'
export type BellTone = 'waiting' | 'open' | 'on-time' | 'late' | 'excused' | 'missing' | 'neutral'
export type BellCardState = { tone: BellTone; label: string; detail: string }
export type BellCardInput = { disposition: string; optional?: boolean; submittedAt?: string | null; status?: string; clock: BellClock['state'] }

export function bellCard({ disposition, optional, submittedAt, status, clock }: BellCardInput): BellCardState {
  if (submittedAt) {
    if (status === 'late') return { tone: 'late', label: 'Submitted late', detail: 'Your answer is saved. Late work earns no on-time XP.' }
    if (status === 'makeup submitted') return { tone: 'on-time', label: 'Makeup submitted', detail: 'Your makeup answer is saved.' }
    return { tone: 'on-time', label: 'Submitted on time', detail: 'Your answer is saved.' }
  }
  if (disposition === 'excused') return { tone: 'excused', label: 'Excused', detail: 'Nothing to submit. Your teacher excused this Bell Work.' }
  if (disposition !== 'required' && !optional) return { tone: 'neutral', label: 'Not required', detail: 'Nothing to submit for this Bell Work.' }
  if (clock === 'waiting') return { tone: 'waiting', label: 'Not open yet', detail: 'You can answer when the window opens.' }
  if (optional) return clock === 'closed' ? { tone: 'neutral', label: 'Closed', detail: 'This one was optional. It does not count as missing.' } : { tone: 'neutral', label: 'Optional', detail: 'Answer if you like. It never counts as missing.' }
  if (clock === 'open') return { tone: 'open', label: 'Not submitted yet', detail: 'Submit before the cutoff to be on time.' }
  if (clock === 'late') return { tone: 'open', label: 'Not submitted · late answers still accepted', detail: 'The on-time cutoff has passed. Your answer still counts.' }
  return { tone: 'missing', label: 'Missing · window closed', detail: 'Ask your teacher about a makeup.' }
}

export type BellButton = { state: 'empty' | 'ready' | 'sending' | 'done' | 'retry'; label: string; disabled: boolean }
/** Yellow (ready/retry) only when there is something new to send; blue (done) when the saved answer is what is typed. */
export function bellButton(o: { text: string; saved: string; submitted: boolean; busy: boolean; failed: boolean }): BellButton {
  if (o.busy) return { state: 'sending', label: 'Submitting…', disabled: true }
  if (o.submitted && o.text === o.saved) return { state: 'done', label: 'Submitted', disabled: true }
  if (!o.text.trim()) return { state: 'empty', label: 'Submit Bell Work', disabled: true }
  return o.failed ? { state: 'retry', label: 'Try again', disabled: false } : { state: 'ready', label: 'Submit Bell Work', disabled: false }
}
