import { Capacitor, registerPlugin } from '@capacitor/core'

/**
 * Recording in the iPhone app, natively (FemataRecorderPlugin in
 * ios/App/App/NativeTabBar.swift). The web view's recorder stops the
 * moment the phone locks, and asks for the microphone as "localhost"; the
 * native one keeps going with the screen off (the app's audio background
 * mode) and asks as Femata. The website keeps its MediaRecorder.
 */
const Rec = registerPlugin<{
  start(): Promise<{ ok: boolean; denied?: boolean }>
  stop(): Promise<{ path: string; seconds: number }>
}>('FemataRecorder')

/**
 * The web view also sets the phone's audio session (for the metronome,
 * clips, the tuner). Left to itself it chose 'playback' (the metronome
 * asks for it), which turns the microphone off under the recorder. While
 * recording it is told the truth: playing and recording.
 */
type WebSession = { type: string }
const webSession = (): WebSession | undefined => (navigator as Navigator & { audioSession?: WebSession }).audioSession
let before: string | null = null

export async function startNativeRecording(): Promise<void> {
  const s = webSession()
  try { if (s && s.type !== 'play-and-record') { before = s.type; s.type = 'play-and-record' } } catch { /* not supported */ }
  const r = await Rec.start()
  if (!r.ok) {
    restore()
    throw new Error(r.denied ? 'Microphone access is off for Femata in Settings.' : 'Could not start recording.')
  }
}

function restore() {
  const s = webSession()
  try { if (s && before !== null) s.type = before } catch { /* fine */ }
  before = null
}

/** Stops, and hands back the take as a file (AAC in an .m4a / mp4 box). */
export async function stopNativeRecording(): Promise<{ blob: Blob; seconds: number }> {
  const { path, seconds } = await Rec.stop().finally(restore)
  const raw = await (await fetch(Capacitor.convertFileSrc(path))).blob()
  return { blob: new Blob([raw], { type: 'audio/mp4' }), seconds: Math.max(1, Math.round(seconds)) }
}
