'use client'
// H.A.L.L. Monitor's on-air engine: one show at a time, in priority order, spoken with the browser's
// built-in (free) speech synthesis, captioned line by line. A single module-level instance is shared by
// every component on the page, so nothing can talk over anything else.
import { enqueue as queueRules, estimateMs, mustHear, MOOD_VOICE, type Line, type Segment } from '@/lib/hall/script'
import { scopeFor } from '@/lib/hall/scope'
import { loadPrefs, play, reducedMotion, unlockAudio } from './sfx'

export type HallState = {
  current: Segment | null; line: number; caption: string; revealed: boolean; speaking: boolean
  waiting: number; needsTap: boolean; history: Segment[]
}
// Shared-device privacy: history and played-memory are stored per crawler AND per season, under a hashed
// scope id (no raw user ids in key names). Nothing is read or written until setIdentity() names the crawler.
// The v1 keys (one shared bucket for every crawler on the device) are deleted on install.
const LEGACY_KEYS = ['d404-hall-played-v1', 'd404-hall-history-v1']
const LEASE_KEY = 'd404-hall-lease-v1' // holds only a random tab id and a time: no announcement content
const HISTORY_MAX = 20, PLAYED_TTL = 2 * 864e5
let scope: string | null = null
const playedKey = () => `d404-hall-played-v2:${scope}`
const historyKey = () => `d404-hall-history-v2:${scope}`
// Last visit time only (no content). Kept on sign-out so a returning crawler can still be welcomed back.
const visitKey = () => `d404-hall-visit-v2:${scope}`
const holds = new Set<string>()
let holdWake: (() => void) | null = null
let interruptedByHold = false

let state: HallState = { current: null, line: -1, caption: '', revealed: true, speaking: false, waiting: 0, needsTap: false, history: [] }
let queue: Segment[] = []
let running = false, unlocked = false, installed = false
let abort: AbortController | null = null
let wake: AbortController | null = null
const listeners = new Set<() => void>()
const nudgers = new Set<() => void>()
const tab = Math.random().toString(36).slice(2)

function set(patch: Partial<HallState>) { state = { ...state, ...patch, waiting: queue.length }; listeners.forEach(l => l()) }
export function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } }
export function getState() { return state }
const SERVER_STATE = state
export function getServerState() { return SERVER_STATE }

// ---------------------------------------------------------------- persistence (this device only)
function readPlayed(): Record<string, number> {
  if (!scope) return {}
  try {
    const all = JSON.parse(localStorage.getItem(playedKey()) ?? '{}') as Record<string, number>
    const now = Date.now()
    return Object.fromEntries(Object.entries(all).filter(([, t]) => now - t < PLAYED_TTL))
  } catch { return {} }
}
export function markPlayed(key: string) {
  if (!scope) return
  const all = readPlayed()
  for (const k of key.split('+')) all[k] = Date.now()
  try { localStorage.setItem(playedKey(), JSON.stringify(all)) } catch { /* storage full or blocked */ }
}
function readHistory(): Segment[] {
  if (!scope) return []
  try { return (JSON.parse(localStorage.getItem(historyKey()) ?? '[]') as Segment[]).slice(0, HISTORY_MAX) } catch { return [] }
}
function pushHistory(s: Segment) {
  if (!scope) return
  const h = [s, ...readHistory().filter(x => x.key !== s.key)].slice(0, HISTORY_MAX)
  try { localStorage.setItem(historyKey(), JSON.stringify(h)) } catch { /* ignore */ }
  set({ history: h })
}
export function hasPlayed(key: string) { return key in readPlayed() }

// ---------------------------------------------------------------- one voice across tabs
function leaseHeldElsewhere() {
  try {
    const l = JSON.parse(localStorage.getItem(LEASE_KEY) ?? 'null') as { tab: string; until: number } | null
    return Boolean(l && l.tab !== tab && l.until > Date.now())
  } catch { return false }
}
function takeLease(ms: number) { try { localStorage.setItem(LEASE_KEY, JSON.stringify({ tab, until: Date.now() + ms })) } catch { /* ignore */ } }
function dropLease() {
  try { if ((JSON.parse(localStorage.getItem(LEASE_KEY) ?? 'null') as { tab: string } | null)?.tab === tab) localStorage.removeItem(LEASE_KEY) } catch { /* ignore */ }
}

// ---------------------------------------------------------------- speech
const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null)
let voice: SpeechSynthesisVoice | null = null
function pickVoice() {
  const s = synth(); if (!s) return
  const en = s.getVoices().filter(v => /^en(-|_|$)/i.test(v.lang))
  const prefer = [/Daniel/i, /Google UK English Male/i, /Aaron/i, /Alex/i, /Google US English/i, /Samantha/i]
  voice = prefer.map(r => en.find(v => r.test(v.name))).find(Boolean) ?? en.find(v => v.localService) ?? en[0] ?? null
}
export function voiceSupported() { return Boolean(synth()) }
function voiceWanted() { const p = loadPrefs(); return !p.muted && !p.quiet && p.voice && p.voiceVolume > 0 && Boolean(synth()) }
function canSpeakNow() { return voiceWanted() && unlocked && !document.hidden && !leaseHeldElsewhere() }

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>(res => {
    if (signal.aborted || ms <= 0) return res()
    const t = setTimeout(res, ms)
    signal.addEventListener('abort', () => { clearTimeout(t); res() }, { once: true })
  })
}
function speakLine(l: Line, signal: AbortSignal) {
  const s = synth()
  return new Promise<void>(res => {
    if (!s || signal.aborted) return res()
    const p = loadPrefs(), m = MOOD_VOICE[l.mood]
    const u = new SpeechSynthesisUtterance(l.say)
    if (voice) u.voice = voice
    u.lang = voice?.lang ?? 'en-US'; u.volume = p.voiceVolume; u.rate = m.rate; u.pitch = m.pitch
    const limit = estimateMs(l.say, m.rate) * 1.6 + 1500
    takeLease(limit + 1000)
    let done = false
    const finish = () => { if (done) return; done = true; clearTimeout(watchdog); res() }
    // Some browsers (older Safari, Chrome on long text) never fire `end`: the watchdog keeps the show moving.
    const watchdog = setTimeout(() => { s.cancel(); finish() }, limit)
    u.onend = finish; u.onerror = finish
    signal.addEventListener('abort', () => { s.cancel(); finish() }, { once: true })
    s.speak(u)
  })
}

// ---------------------------------------------------------------- the show
async function run(seg: Segment) {
  abort = new AbortController()
  interruptedByHold = false
  const { signal } = abort
  const myScope = scope
  const quiet = loadPrefs().quiet
  set({ current: seg, line: -1, caption: '', revealed: quiet || !seg.suspense, speaking: false, needsTap: voiceWanted() && !unlocked })
  if (!quiet) play(seg.sfx === 'drumroll' && reducedMotion() ? 'achievement' : seg.sfx)
  await sleep(quiet ? 0 : seg.sfx === 'drumroll' ? 1100 : seg.sfx === 'legendary' ? 900 : 350, signal)
  let voiced = false
  if (canSpeakNow()) synth()!.cancel()
  for (let i = 0; i < seg.lines.length && !signal.aborted; i++) {
    const l = seg.lines[i]
    const speaking = canSpeakNow()
    voiced ||= speaking
    set({ line: i, caption: l.text, speaking, revealed: state.revealed || Boolean(l.reveal), needsTap: voiceWanted() && !unlocked })
    if (l.reveal && seg.kind === 'achievement' && !quiet) play('reveal')
    if (speaking) await speakLine(l, signal)
    else {
      // Silent (voice off, or waiting for the first tap). If the first tap arrives now, say this line out loud.
      wake = new AbortController()
      const both = AbortSignal.any ? AbortSignal.any([signal, wake.signal]) : signal
      await sleep(voiced ? 0 : Math.min(5200, Math.max(1500, l.text.length * 48)), both)
      const woke = wake.signal.aborted && !signal.aborted
      wake = null
      if (woke && canSpeakNow()) { i--; continue }
    }
    await sleep(l.pauseAfter ?? 120, signal)
  }
  dropLease()
  // Paused for a timed Live Checkpoint: put it back at the front, unheard, and play it afterwards.
  if (interruptedByHold && myScope === scope) { queue.unshift(seg); set({ current: null, speaking: false, caption: '', line: -1 }); return }
  // The crawler changed (sign-out / account switch) while this played: never file it under the new crawler.
  if (myScope !== scope) return
  set({ revealed: true, speaking: false, caption: '', line: seg.lines.length })
  pushHistory(seg)
  markPlayed(seg.key)
  await sleep(signal.aborted ? 0 : seg.tier === 'toast' ? 1600 : 2600, signal)
}
async function pump() {
  if (running) return
  running = true
  try {
    while (queue.length) {
      if (holds.size) { await new Promise<void>(res => { holdWake = res }); continue }
      const next = queue.shift()!
      await run(next)
    }
  } finally {
    running = false; abort = null
    set({ current: null, line: -1, caption: '', speaking: false, needsTap: false })
  }
}

// ---------------------------------------------------------------- public controls
/** Add segments to the show. Already-played and already-waiting moments are dropped (see enqueue rules). */
export function archiveQuiet(segments: Segment[]) {
  for(const seg of [...(state.current?[state.current]:[]),...queue,...segments]) { markPlayed(seg.key); pushHistory(seg) }
  queue=[]
  abort?.abort()
  hush()
  set({current:null,speaking:false})
}
export function enqueue(segments: Segment[]) {
  if (!segments.length) return
  const played = new Set(Object.keys(readPlayed()))
  if (state.current) played.add(state.current.key)
  queue = queueRules(queue, segments, played)
  set({})
  void pump()
}
/** Play something again right now (from history or the System Feed). Called from a click, so it also unlocks audio. */
export function replay(seg: Segment) {
  unlock()
  queue = [{ ...seg, key: `replay:${seg.key}:${Date.now()}` }, ...queue.filter(s => !s.key.startsWith('replay:'))]
  abort?.abort()
  set({})
  void pump()
}
/**
 * Name the signed-in crawler (and season) whose history this device shows. A different crawler clears the
 * queue, stops speech and drops anything on screen before the new crawler's own history is loaded.
 */
export function setIdentity(userId: string, seasonId: string | null) {
  const next = scopeFor(userId, seasonId)
  if (next === scope) return
  clearLive()
  scope = next
  set({ history: readHistory() })
}
/** Sign-out on a shared device: forget this crawler's announcements here and stop everything. */
export function signOut() {
  if (scope) { try { localStorage.removeItem(playedKey()); localStorage.removeItem(historyKey()) } catch { /* ignore */ } }
  clearLive()
  scope = null
  set({ history: [] })
}
function clearLive() {
  queue = []
  abort?.abort()
  hush()
  dropLease()
  set({ current: null, line: -1, caption: '', speaking: false, needsTap: false, revealed: true })
}
/**
 * Hold narration (e.g. while a timed Live Checkpoint is open). Anything playing stops and waits at the front
 * of the queue; queued announcements resume when every hold is released.
 */
export function hold(reason: string, on: boolean) {
  if (on) {
    if (holds.has(reason)) return
    holds.add(reason)
    if (state.current) { interruptedByHold = true; abort?.abort() }
    hush()
  } else if (holds.delete(reason) && !holds.size) {
    const w = holdWake; holdWake = null; w?.()
  }
  set({})
}
export function isHeld() { return holds.size > 0 }
/** Whole days since this crawler last opened the dungeon on this device (0 on a first visit), then records now. */
export function daysAwayAndTouch(now = Date.now()) {
  if (!scope) return 0
  try {
    const last = Number(localStorage.getItem(visitKey()))
    localStorage.setItem(visitKey(), String(now))
    return Number.isFinite(last) && last > 0 ? Math.floor((now - last) / 864e5) : 0
  } catch { return 0 }
}

/** Skip the current announcement. */
export function skip() { abort?.abort() }
/** Skip this one and everything waiting, except Bell Work receipts. Skipped moments stay in the replay list and the System Feed. */
export function skipAll() {
  for (const seg of queue.filter(s => !mustHear(s))) { markPlayed(seg.key); pushHistory(seg) }
  queue = queue.filter(mustHear)
  set({})
  abort?.abort()
}
/** Stop talking immediately (used when the voice is turned off or muted). The text stays on screen. */
export function hush() { synth()?.cancel() }
/** Ask the announcer to check the feed now (after opening loot or choosing a race/class). */
export function nudge() { nudgers.forEach(n => n()) }
export function onNudge(n: () => void) { nudgers.add(n); return () => { nudgers.delete(n) } }

/** Must run inside a user gesture at least once: iPad Safari blocks speech and audio until then. */
export function unlock() {
  unlockAudio()
  const s = synth()
  if (!s || unlocked) { set({ needsTap: false }); return }
  try {
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    s.speak(u)
    if (s.paused) s.resume()
  } catch { /* ignore */ }
  unlocked = true
  set({ needsTap: false })
  wake?.abort()
}
export function isUnlocked() { return unlocked }

/** Wire gesture unlock, voice loading and preference changes. Safe to call more than once. */
export function install() {
  if (installed || typeof window === 'undefined') return
  installed = true
  try { LEGACY_KEYS.forEach(k => localStorage.removeItem(k)) } catch { /* ignore */ }
  set({ history: readHistory() })
  const gesture = () => { unlock(); ['pointerdown', 'keydown', 'touchend'].forEach(e => window.removeEventListener(e, gesture, true)) }
  ;['pointerdown', 'keydown', 'touchend'].forEach(e => window.addEventListener(e, gesture, true))
  const s = synth()
  if (s) { pickVoice(); s.addEventListener?.('voiceschanged', pickVoice) }
  window.addEventListener('d404-prefs', () => { if (!voiceWanted()) hush() })
  window.addEventListener('pagehide', () => { hush(); dropLease() })
}
