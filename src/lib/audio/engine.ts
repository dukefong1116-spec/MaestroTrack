/**
 * The app's single audio context.
 *
 * There used to be three — one for the reward chime, one inside the
 * Metronome, one built per tuner session — each created and resumed by
 * different code following different rules. On Chrome that is merely
 * untidy. On Safari it is broken by construction:
 *
 *  - Safari caps a page at around four concurrent AudioContexts, and
 *    `new AudioContext()` *throws* at the ceiling rather than returning
 *    anything you can check.
 *  - Safari only honours `resume()` when it runs synchronously inside a
 *    user gesture. Chrome resumes on "sticky activation" long after the
 *    click, which is why this bug was invisible in testing: Chrome
 *    silently repairs the exact mistake Safari punishes.
 *
 * So: one context, owned here, unlocked by *every* gesture rather than
 * the first one, and never allowed to throw into a caller.
 */

import { registerPlugin } from '@capacitor/core'
import { isNativeApp } from '@/lib/native'

type Listener = () => void

let ctx: AudioContext | null = null
let installed = false
const listeners = new Set<Listener>()

function Ctor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ??
    null
  )
}

function notify() {
  for (const l of listeners) {
    try { l() } catch { /* a listener must never break audio */ }
  }
}

/** Subscribe to state changes (used by the diagnostic panel). */
export function onAudioChange(fn: Listener): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/**
 * Create the context if needed and resume it. Safe to call anywhere, but
 * only *effective* inside a user gesture on Safari — so call it from every
 * gesture rather than trying to predict which one matters.
 */
export function unlock(): AudioContext | null {
  const C = Ctor()
  // The iPhone app plays everything natively (see nativeSound below).
  if (!C || recordingNatively || isNativeApp) return null

  if (!ctx || ctx.state === 'closed') {
    try {
      ctx = new C()
    } catch {
      // At Safari's ceiling, or audio unavailable. Never throw: callers are
      // click handlers, and an exception here kills the button, not just
      // the sound.
      ctx = null
      notify()
      return null
    }
  }

  // Not only 'suspended': on an iPhone the context goes 'interrupted' when
  // something else takes the audio session (the app's native recorder, a
  // call, Siri), and nothing resumed that, so the metronome went silent
  // for good the moment a recording started.
  if (ctx.state !== 'running') {
    ctx.resume().then(notify).catch(() => {})
  }
  notify()
  return ctx
}

/**
 * The iPhone app, going to the background (locked, or another app).
 *
 * The web view pauses its own audio there, and because the app keeps
 * running (it may be recording), iOS then lists that paused audio in Now
 * Playing as "localhost". Nothing resumed it on the way back, so the
 * metronome and tuner were dead, and pressing play in Now Playing woke a
 * context built for an audio setup that had changed underneath it (the
 * recorder's), which came out as glitching noise. So the context is
 * closed instead, and media paused: nothing is left for Now Playing, and
 * the next tap builds a fresh context for whatever the setup is then.
 */
function putAway(): void {
  try { document.querySelectorAll('audio, video').forEach((m) => (m as HTMLMediaElement).pause()) } catch { /* none */ }
  const c = ctx
  ctx = null
  c?.close().catch(() => {})
  notify()
}

/**
 * The context, but only if it can actually make sound right now.
 *
 * Returning a suspended context is how sound went missing without a single
 * error: oscillators scheduled on a suspended clock simply never play.
 * Callers get null instead, so a failure is detectable.
 */
export function ready(): AudioContext | null {
  if (ctx && ctx.state === 'running') return ctx
  if (isNativeApp) return nativeSound()
  return null
}

/**
 * Sound effects in the iPhone app.
 *
 * A live AudioContext there is a second audio session, which iOS treats
 * as another app: it interrupted recordings and left a card in Now
 * Playing. So the app has none. The effects are still composed by the
 * same code, on an OfflineAudioContext, which only renders and never
 * touches the phone's audio; everything scheduled in one turn of the event
 * loop is rendered together, trimmed, and played by FemataSoundPlugin on
 * the app's own session.
 */
const NativeSound = registerPlugin<{ play(o: { wav: string }): Promise<void> }>('FemataSound')
let pending: OfflineAudioContext | null = null
const SOUND_RATE = 44_100
const SOUND_SECONDS = 6

function nativeSound(): AudioContext | null {
  if (recordingNatively || typeof OfflineAudioContext === 'undefined') return null
  if (!pending) {
    const mine = new OfflineAudioContext(1, SOUND_RATE * SOUND_SECONDS, SOUND_RATE)
    pending = mine
    setTimeout(() => {
      if (pending === mine) pending = null
      void mine.startRendering().then((buf) => {
        const wav = toWav(buf.getChannelData(0), SOUND_RATE)
        if (wav) void NativeSound.play({ wav }).catch(() => {})
      }).catch(() => {})
    }, 0)
  }
  return pending as unknown as AudioContext
}

/** 16-bit mono WAV, base64, with the silence at the end cut off; null if all silent. */
function toWav(data: Float32Array, rate: number): string | null {
  let end = data.length
  while (end > 0 && Math.abs(data[end - 1]) < 1e-4) end--
  if (end === 0) return null
  end = Math.min(data.length, end + Math.round(rate * 0.02))
  const bytes = new Uint8Array(44 + end * 2)
  const v = new DataView(bytes.buffer)
  const str = (o: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + end * 2, true); str(8, 'WAVE'); str(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, end * 2, true)
  for (let i = 0; i < end; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 0x7fff, true)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

/**
 * While the iPhone app records natively there is no web audio at all. The
 * web view's audio is a separate session that iOS treats as another app,
 * and every time it started during a take (a tap, a sound) iOS interrupted
 * the recorder and the take ended there. Set by src/lib/audio/nativeRecorder.ts.
 */
let recordingNatively = false
export function setRecordingNatively(on: boolean): void {
  recordingNatively = on
  if (on) putAway()
}

/** The context whatever its state — for the tuner, which can wait. */
export function peek(): AudioContext | null {
  return ctx
}

export interface AudioState {
  exists: boolean
  state: AudioContextState | 'none'
  sampleRate: number | null
  /** True when a sound played right now would be heard. */
  canPlay: boolean
}

export function audioState(): AudioState {
  return {
    exists: !!ctx,
    state: ctx?.state ?? 'none',
    sampleRate: ctx?.sampleRate ?? null,
    canPlay: ctx?.state === 'running',
  }
}

/**
 * Keep the context alive for the life of the page.
 *
 * Every pointer and key event unlocks, rather than only the first: Safari
 * suspends audio when a tab is backgrounded, when the system sleeps, and
 * at its own discretion. Arming once and detaching — which is what this
 * used to do — means the first suspension is permanent and the app goes
 * quiet with nothing to show for it.
 */
export function installAudioUnlock(): void {
  if (installed || typeof document === 'undefined') return
  installed = true

  // (A no-op in the iPhone app, where unlock() never opens one.)
  const onGesture = () => { if (ctx?.state !== 'running') unlock() }

  // Capture phase, so a handler calling stopPropagation cannot starve us.
  document.addEventListener('pointerdown', onGesture, true)
  document.addEventListener('keydown', onGesture, true)
  document.addEventListener('touchstart', onGesture, true)

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (isNativeApp) putAway(); return }
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') {
      ctx.resume().then(notify).catch(() => {})
    }
  })
}
