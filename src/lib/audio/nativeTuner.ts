import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

/**
 * The tuner in the iPhone app: the microphone and the pitch detection run
 * natively (FemataTunerPlugin, ios/App/App/NativeTabBar.swift, the same
 * algorithm as ./pitch.ts) on the app's one audio session. The web view's
 * microphone and Web Audio were a second session that iOS treats as
 * another app. Only the frequency comes back, ~20 times a second.
 */
const Tuner = registerPlugin<{
  start(): Promise<{ ok: boolean; denied?: boolean }>
  stop(): Promise<void>
  addListener(event: 'pitch', fn: (e: { f: number }) => void): Promise<PluginListenerHandle>
}>('FemataTuner')

let listener: PluginListenerHandle | null = null

/** Starts listening; `onPitch` gets the frequency in Hz, or null for no clear note. */
export async function startNativeTuner(onPitch: (f: number | null) => void): Promise<void> {
  await stopNativeTuner()
  listener = await Tuner.addListener('pitch', (e) => onPitch(e.f > 0 ? e.f : null))
  const r = await Tuner.start()
  if (!r.ok) {
    await stopNativeTuner()
    throw new Error(r.denied ? 'Microphone access is off for Femata in Settings.' : 'The tuner could not start.')
  }
}

export async function stopNativeTuner(): Promise<void> {
  const l = listener
  listener = null
  await l?.remove()
  await Tuner.stop().catch(() => {})
}
