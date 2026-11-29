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

export async function startNativeRecording(): Promise<void> {
  const r = await Rec.start()
  if (!r.ok) throw new Error(r.denied ? 'Microphone access is off for Femata in Settings.' : 'Could not start recording.')
}

/** Stops, and hands back the take as a file (AAC in an .m4a / mp4 box). */
export async function stopNativeRecording(): Promise<{ blob: Blob; seconds: number }> {
  const { path, seconds } = await Rec.stop()
  const raw = await (await fetch(Capacitor.convertFileSrc(path))).blob()
  return { blob: new Blob([raw], { type: 'audio/mp4' }), seconds: Math.max(1, Math.round(seconds)) }
}
