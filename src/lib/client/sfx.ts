'use client'
// Synthesized sound effects (no audio files, no network) and optional voice announcements via the
// browser's built-in speech synthesis. Both respect the student's mute/voice preferences.
export type Prefs = { muted: boolean; voice: boolean; motion: 'auto' | 'reduce'; contrast: 'normal' | 'high'; text: 'normal' | 'large' }
export const DEFAULT_PREFS: Prefs = { muted: false, voice: false, motion: 'auto', contrast: 'normal', text: 'normal' }
const KEY = 'd404-prefs-v1'

export function loadPrefs(): Prefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS
  try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return DEFAULT_PREFS }
}
export function savePrefs(p: Prefs) {
  localStorage.setItem(KEY, JSON.stringify(p))
  applyPrefs(p)
  window.dispatchEvent(new CustomEvent('d404-prefs', { detail: p }))
}
export function applyPrefs(p: Prefs) {
  const el = document.documentElement
  el.dataset.motion = p.motion
  el.dataset.contrast = p.contrast
  el.dataset.text = p.text
}
export function reducedMotion() {
  const p = loadPrefs()
  return p.motion === 'reduce' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'square', vol = 0.06) {
  if (!ctx) return
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type; o.frequency.value = freq
  g.gain.setValueAtTime(0, ctx.currentTime + start)
  g.gain.linearRampToValueAtTime(vol, ctx.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur)
  o.connect(g).connect(ctx.destination)
  o.start(ctx.currentTime + start); o.stop(ctx.currentTime + start + dur + 0.05)
}
export type Sfx = 'blip' | 'level' | 'open' | 'reveal' | 'achievement' | 'error' | 'select'
export function play(kind: Sfx) {
  if (typeof window === 'undefined' || loadPrefs().muted) return
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    if (ctx.state === 'suspended') void ctx.resume()
    const seq: Record<Sfx, [number, number, number, OscillatorType?][]> = {
      blip: [[880, 0, 0.08], [1320, 0.07, 0.1]],
      select: [[660, 0, 0.06, 'triangle'], [990, 0.05, 0.08, 'triangle']],
      level: [[523, 0, 0.12], [659, 0.1, 0.12], [784, 0.2, 0.12], [1047, 0.3, 0.3]],
      open: [[220, 0, 0.12, 'sawtooth'], [247, 0.12, 0.12, 'sawtooth'], [262, 0.24, 0.12, 'sawtooth'], [294, 0.36, 0.2, 'sawtooth']],
      reveal: [[784, 0, 0.1, 'triangle'], [988, 0.08, 0.1, 'triangle'], [1319, 0.16, 0.35, 'triangle']],
      achievement: [[659, 0, 0.1], [880, 0.1, 0.1], [1175, 0.2, 0.1], [1568, 0.3, 0.35, 'triangle']],
      error: [[200, 0, 0.18, 'sawtooth'], [150, 0.15, 0.25, 'sawtooth']],
    }
    for (const [f, s, d, t] of seq[kind]) tone(f, s, d, t ?? 'square')
  } catch { /* audio unavailable */ }
}
export function speak(text: string) {
  const p = loadPrefs()
  if (typeof window === 'undefined' || p.muted || !p.voice || !('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(text.slice(0, 220))
  u.rate = 1.05; u.pitch = 0.75
  window.speechSynthesis.cancel(); window.speechSynthesis.speak(u)
}
