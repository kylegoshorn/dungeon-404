'use client'
// Synthesized sound effects (no audio files, no network). H.A.L.L. Monitor's voice lives in ./hall.ts and uses
// the browser's built-in, free speech synthesis. Both respect the student's mute, voice and volume preferences.
export type Prefs = {
  muted: boolean; quiet: boolean; voice: boolean; sfx: boolean; voiceVolume: number; sfxVolume: number; subtitles: boolean
  motion: 'auto' | 'reduce'; contrast: 'normal' | 'high'; text: 'normal' | 'large'
}
// Voice defaults to on, but browsers (and iPads in particular) keep it silent until the first tap on the page.
export const DEFAULT_PREFS: Prefs = { muted: false, quiet: false, voice: true, sfx: true, voiceVolume: 0.9, sfxVolume: 0.7, subtitles: true, motion: 'auto', contrast: 'normal', text: 'normal' }
const clamp01 = (n: unknown, d: number) => typeof n === 'number' && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : d
const KEY = 'd404-prefs-v1'

let classQuiet = true // fail silent until the authenticated class policy arrives
export function setClassQuiet(quiet:boolean) {
  classQuiet=quiet
  if(typeof window!=='undefined') {
    document.documentElement.dataset.classQuiet=String(quiet)
    applyPrefs(loadPrefs())
    window.dispatchEvent(new CustomEvent('d404-prefs',{detail:loadPrefs()}))
  }
}
export function loadPrefs(): Prefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS
  try {
    const p = { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } as Prefs
    return { ...p, quiet: classQuiet || p.quiet, voiceVolume: clamp01(p.voiceVolume, DEFAULT_PREFS.voiceVolume), sfxVolume: clamp01(p.sfxVolume, DEFAULT_PREFS.sfxVolume) }
  } catch { return {...DEFAULT_PREFS,quiet:classQuiet} }
}
export function savePrefs(p: Prefs) {
  if(classQuiet) {
    try { p={...p,quiet:Boolean(JSON.parse(localStorage.getItem(KEY)??'{}').quiet)} } catch { p={...p,quiet:false} }
  }
  localStorage.setItem(KEY, JSON.stringify(p))
  applyPrefs(loadPrefs())
  window.dispatchEvent(new CustomEvent('d404-prefs', { detail: loadPrefs() }))
}
export function applyPrefs(p: Prefs) {
  const el = document.documentElement
  el.dataset.motion = p.quiet ? 'reduce' : p.motion
  el.dataset.contrast = p.contrast
  el.dataset.text = p.text
}
export function reducedMotion() {
  const p = loadPrefs()
  return p.quiet || p.motion === 'reduce' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

let ctx: AudioContext | null = null
function audio() {
  ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}
/** Call from a tap/click/keypress: iPad Safari only lets audio start inside a user gesture. */
export function unlockAudio() {
  try {
    const c = audio()
    const b = c.createBuffer(1, 1, 22050), src = c.createBufferSource()
    src.buffer = b; src.connect(c.destination); src.start(0)
  } catch { /* audio unavailable */ }
}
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
export type Sfx = 'blip' | 'level' | 'open' | 'reveal' | 'achievement' | 'error' | 'select' | 'chime' | 'drumroll' | 'legendary' | 'fanfare' | 'sting'
export function play(kind: Sfx) {
  if (typeof window === 'undefined') return
  const p = loadPrefs()
  if (p.muted || p.quiet || !p.sfx || p.sfxVolume <= 0) return
  try {
    audio()
    const gain = p.sfxVolume / 0.7
    const seq: Record<Sfx, [number, number, number, OscillatorType?][]> = {
      blip: [[880, 0, 0.08], [1320, 0.07, 0.1]],
      select: [[660, 0, 0.06, 'triangle'], [990, 0.05, 0.08, 'triangle']],
      level: [[523, 0, 0.12], [659, 0.1, 0.12], [784, 0.2, 0.12], [1047, 0.3, 0.3]],
      open: [[220, 0, 0.12, 'sawtooth'], [247, 0.12, 0.12, 'sawtooth'], [262, 0.24, 0.12, 'sawtooth'], [294, 0.36, 0.2, 'sawtooth']],
      reveal: [[784, 0, 0.1, 'triangle'], [988, 0.08, 0.1, 'triangle'], [1319, 0.16, 0.35, 'triangle']],
      achievement: [[659, 0, 0.1], [880, 0.1, 0.1], [1175, 0.2, 0.1], [1568, 0.3, 0.35, 'triangle']],
      error: [[200, 0, 0.18, 'sawtooth'], [150, 0.15, 0.25, 'sawtooth']],
      chime: [[1047, 0, 0.18, 'sine'], [1319, 0.12, 0.18, 'sine'], [1568, 0.24, 0.35, 'sine']],
      drumroll: [...Array.from({ length: 14 }, (_, i) => [110 + (i % 2) * 8, i * 0.06, 0.05, 'triangle'] as [number, number, number, OscillatorType]), [523, 0.9, 0.12], [1047, 1.0, 0.35, 'triangle']],
      legendary: [[392, 0, 0.12], [523, 0.1, 0.12], [659, 0.2, 0.12], [784, 0.3, 0.12], [1047, 0.42, 0.18], [1319, 0.58, 0.18], [1568, 0.74, 0.5, 'triangle']],
      fanfare: [[523, 0, 0.14], [523, 0.15, 0.08], [523, 0.24, 0.08], [698, 0.34, 0.4], [880, 0.5, 0.45, 'triangle']],
      sting: [[330, 0, 0.12, 'sawtooth'], [440, 0.1, 0.12, 'sawtooth'], [660, 0.2, 0.3, 'triangle']],
    }
    for (const [f, s, d, t] of seq[kind]) tone(f, s, d, t ?? 'square', 0.06 * gain)
  } catch { /* audio unavailable */ }
}
