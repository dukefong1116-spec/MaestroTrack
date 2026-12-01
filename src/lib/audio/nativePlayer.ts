import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

/**
 * A take played natively in the iPhone app (FemataPlayerPlugin), louder
 * the same way ./loudness.ts makes it on the web. Shaped like the bits of
 * an <audio> element that TakePlayer uses (src, currentTime, duration,
 * play, pause, error, and its events), so the player's UI is unchanged.
 * An <audio> element in the app's web view is a second audio session,
 * which iOS treats as another app.
 */
type State = { id: string; time?: number; playing?: boolean; ended?: boolean }
const Player = registerPlugin<{
  load(o: { id: string; url?: string; data?: string; ext?: string }): Promise<{ duration: number }>
  play(o: { id: string }): Promise<void>
  pause(o: { id: string }): Promise<void>
  seek(o: { id: string; time: number }): Promise<void>
  unload(o: { id: string }): Promise<void>
  addListener(event: 'state', fn: (e: State) => void): Promise<PluginListenerHandle>
}>('FemataPlayer')

const live = new Map<string, NativeAudio>()
let listening: Promise<PluginListenerHandle> | null = null
let seq = 0

function base64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

function extFor(type: string): string {
  if (type.includes('mp4') || type.includes('m4a') || type.includes('aac')) return 'm4a'
  if (type.includes('mpeg') || type.includes('mp3')) return 'mp3'
  if (type.includes('wav')) return 'wav'
  if (type.includes('webm')) return 'webm'
  if (type.includes('ogg')) return 'ogg'
  return 'm4a'
}

export class NativeAudio extends EventTarget {
  readonly id = `take-${++seq}-${Date.now()}`
  error: { code: number } | null = null
  duration = NaN
  paused = true
  private _src = ''
  private time = 0
  private loading: Promise<void> | null = null
  private loaded = false

  get src(): string { return this._src }
  set src(v: string) {
    if (v === this._src) return
    this.release()
    this._src = v
    this.error = null
  }

  get currentTime(): number { return this.time }
  set currentTime(v: number) {
    this.time = v
    if (this.loaded) void Player.seek({ id: this.id, time: v }).catch(() => {})
  }

  private emit(type: string) { this.dispatchEvent(new Event(type)) }

  private load(): Promise<void> {
    if (!this.loading) {
      this.loading = (async () => {
        if (!listening) listening = Player.addListener('state', (e) => live.get(e.id)?.update(e))
        await listening
        live.set(this.id, this)
        const src = this._src
        try {
          let r: { duration: number }
          if (src.startsWith('blob:') || src.startsWith('data:')) {
            const blob = await (await fetch(src)).blob()
            r = await Player.load({ id: this.id, data: base64(await blob.arrayBuffer()), ext: extFor(blob.type) })
          } else {
            r = await Player.load({ id: this.id, url: src })
          }
          this.loaded = true
          this.duration = r.duration
          this.emit('loadedmetadata')
        } catch (e) {
          // 4 is MEDIA_ERR_SRC_NOT_SUPPORTED: a file this phone cannot decode.
          this.error = { code: String((e as { code?: string })?.code ?? e).includes('undecodable') ? 4 : 2 }
          this.emit('error')
          this.loading = null
          throw e
        }
      })()
    }
    return this.loading
  }

  async play(): Promise<void> {
    if (!this._src) throw new Error('no source')
    await this.load()
    if (this.time > 0) await Player.seek({ id: this.id, time: this.time })
    await Player.play({ id: this.id })
    this.paused = false
    this.emit('play')
    this.emit('playing')
  }

  pause(): void {
    if (this.loaded) void Player.pause({ id: this.id }).catch(() => {})
    if (!this.paused) { this.paused = true; this.emit('pause') }
  }

  update(e: State) {
    if (typeof e.time === 'number') { this.time = e.time; this.emit('timeupdate') }
    if (e.ended) { this.paused = true; this.time = 0; this.emit('ended') }
    else if (e.playing === false && !this.paused) { this.paused = true; this.emit('pause') }
  }

  /** Lets go of the native player and its files. */
  release(): void {
    if (this.loading || this.loaded) void Player.unload({ id: this.id }).catch(() => {})
    live.delete(this.id)
    this.loading = null
    this.loaded = false
    this.paused = true
    this.time = 0
    this.duration = NaN
  }
}
