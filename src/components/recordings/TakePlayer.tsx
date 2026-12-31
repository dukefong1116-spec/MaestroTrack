import { useEffect, useRef, useState } from 'react'
import { boost, wakeAudio } from '@/lib/audio/loudness'
import { motion } from 'framer-motion'
import { Pause, Pencil, Play, Send, Trash2 } from 'lucide-react'
import ConfirmSheet from '@/components/ui/ConfirmSheet'
import { isNativeApp } from '@/lib/native'
import { NativeAudio } from '@/lib/audio/nativePlayer'
import { enterKey } from '@/lib/utils/typing'

/**
 * A practice take.
 *
 * The native <audio controls> element was a dark gray slab dropped into a
 * soft lilac sheet — and with preload="none" it showed --:-- for a
 * duration the app already knows, having recorded it. This draws the
 * controls in the app's own language and trusts the stored length until
 * the file itself reports one.
 *
 * Only one take plays at a time: they are takes of the same passage, and
 * two at once is never what anyone wants.
 */

const CURRENT = { el: null as HTMLAudioElement | null }

/** Loudness peaks across a file, 0–1, for drawing a waveform. Null when it can't be decoded here. */
async function peaksOf(url: string, n: number): Promise<number[] | null> {
  try {
    const buf = await (await fetch(url)).arrayBuffer()
    const ctx = new OfflineAudioContext(1, 1, 44100)
    const audio = await ctx.decodeAudioData(buf)
    const data = audio.getChannelData(0)
    const step = Math.max(1, Math.floor(data.length / n))
    const out: number[] = []
    for (let i = 0; i < n; i++) {
      let peak = 0
      for (let j = i * step; j < Math.min(data.length, (i + 1) * step); j += 16) peak = Math.max(peak, Math.abs(data[j]))
      out.push(peak)
    }
    const top = Math.max(...out, 1e-4)
    return out.map((v) => v / top)
  } catch {
    return null
  }
}

function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export default function TakePlayer({
  src, load, label, storedDuration, onRename, onDelete, wave, onTime, onSend,
}: {
  /** The audio, where it is already at hand — a take just recorded. */
  src?: string
  /**
   * Or how to get its link, for a saved take. Fetched as soon as the row
   * appears, so everything is ready before the tap — an iPhone only lets a
   * tap start sound if it goes straight to play().
   */
  load?: () => Promise<string>
  label: string
  /** Length measured while recording — shown before the file is fetched. */
  storedDuration?: number
  /**
   * Given only where the take is the viewer's own. Not everywhere this
   * appears is: a teacher reads a student's takes in the review sheet,
   * and a preview of something not yet uploaded has no document behind
   * it to rename or delete.
   */
  onRename?: (title: string) => void
  onDelete?: () => void
  /** Draw the take's waveform instead of a plain bar (falls back to the bar if it can't be decoded). */
  wave?: boolean
  /** Told the playback position as it moves, e.g. to stamp a time into feedback. */
  onTime?: (seconds: number) => void
  /** Send this take to a friend (Friends). */
  onSend?: () => void
}) {
  // In the iPhone app the take plays natively (lib/audio/nativePlayer),
  // through an object shaped like the <audio> element used on the web.
  const [native] = useState(() => (isNativeApp ? new NativeAudio() : null))
  const ref = useRef<HTMLAudioElement | null>(native as unknown as HTMLAudioElement | null)
  const [resolved, setResolved] = useState<string | null>(null)
  const audioSrc = src ?? resolved ?? undefined
  useEffect(() => { if (native) native.src = audioSrc ?? '' }, [native, audioSrc])
  useEffect(() => () => native?.release(), [native])
  const [playing, setPlaying] = useState(false)
  const [elapsed, setElapsedState] = useState(0)
  const onTimeRef = useRef(onTime)
  onTimeRef.current = onTime
  const setElapsed = (t: number) => { setElapsedState(t); onTimeRef.current?.(t) }
  const [peaks, setPeaks] = useState<number[] | null>(null)
  useEffect(() => {
    if (!wave || !audioSrc) return
    let live = true
    void peaksOf(audioSrc, 72).then((p) => { if (live) setPeaks(p) })
    return () => { live = false }
  }, [wave, audioSrc])
  const [loaded, setLoaded] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  /** The file arrived but this browser cannot decode it. */
  const [undecodable, setUndecodable] = useState(false)

  /**
   * Renaming happens in place.
   *
   * A take used to be called "Take 1", "Take 2" — its position in the
   * list and nothing else, so a row told you nothing about what was on
   * it. Editing here rather than behind a menu, because the name you
   * want usually occurs to you while you are listening to it.
   */
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(label)

  /**
   * Deleting asks properly.
   *
   * A take is not recoverable — the document and the audio both go — and
   * the control sits a thumb's width from Play. This was a second tap on
   * the same spot, which is easy to do by accident and says nothing
   * about what is about to happen.
   */
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  function commitName() {
    setEditing(false)
    const next = draft.trim()
    if (next && next !== label) onRename?.(next)
    else setDraft(label)
  }

  /**
   * A saved take is downloaded to the device the moment its row appears,
   * and played from there.
   *
   * The loudness boost runs the audio through Web Audio. For a file on the
   * device that is fine everywhere — it is how a take just recorded plays,
   * on an iPhone too. For a stream from Firebase it forces a cross-origin
   * load that every iPhone browser (Chrome included — all are Safari
   * underneath) refuses: "a format this browser can't play", or a spinner
   * that never ends. Takes played fine until the boost was added, as a
   * plain stream; that is what happens if the download cannot be made —
   * quieter, but it plays. A stream is never routed through Web Audio.
   */
  const loadRef = useRef(load)
  loadRef.current = load
  useEffect(() => {
    if (src || !loadRef.current) return
    let live = true
    let made: string | null = null
    void (async () => {
      let url: string
      try { url = await loadRef.current!() } catch { if (live) setError(true); return }
      // The app downloads it natively, louder (lib/audio/nativePlayer).
      if (isNativeApp) { if (live) setResolved(url); return }
      try {
        const res = await fetch(url)
        if (!res.ok) throw new Error(`download ${res.status}`)
        made = URL.createObjectURL(await res.blob())
        if (live) setResolved(made)
        else URL.revokeObjectURL(made)
      } catch {
        if (live) setResolved(url)
      }
    })()
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [src])
  /** Still waiting on the link: shown as busy, and a tap does nothing yet. */
  const waiting = !audioSrc && !error

  const total = loaded ?? storedDuration ?? 0
  const pct = total > 0 ? Math.min(100, (elapsed / total) * 100) : 0

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onTime = () => setElapsed(el.currentTime)
    const onMeta = () => { if (Number.isFinite(el.duration)) setLoaded(el.duration) }
    const onEnd = () => { setPlaying(false); setElapsed(0); el.currentTime = 0 }
    const onErr = () => {
      // Why it failed decides what to offer. A take recorded in Chrome is
      // Opus in WebM, which Safari cannot decode however intact the file
      // is — so "unavailable" was telling someone their recording was
      // gone when it was sitting in the bucket, playable on any other
      // browser. MEDIA_ERR_SRC_NOT_SUPPORTED is that case; the rest are a
      // file that genuinely could not be fetched.
      setUndecodable(el.error?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED)
      setError(true)
      setPlaying(false)
      setBusy(false)
    }
    const onPlaying = () => setBusy(false)
    el.addEventListener('timeupdate', onTime)
    el.addEventListener('loadedmetadata', onMeta)
    el.addEventListener('ended', onEnd)
    el.addEventListener('error', onErr)
    el.addEventListener('playing', onPlaying)
    return () => {
      el.removeEventListener('timeupdate', onTime)
      el.removeEventListener('loadedmetadata', onMeta)
      el.removeEventListener('ended', onEnd)
      el.removeEventListener('error', onErr)
      el.removeEventListener('playing', onPlaying)
    }
  }, [])

  // Stop this one if another take takes over.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onPause = () => setPlaying(false)
    el.addEventListener('pause', onPause)
    return () => el.removeEventListener('pause', onPause)
  }, [])

  async function toggle() {
    const el = ref.current
    if (!el || error || !audioSrc) return
    if (playing) {
      el.pause()
      setPlaying(false)
      return
    }
    if (CURRENT.el && CURRENT.el !== el) CURRENT.el.pause()
    CURRENT.el = el
    // Before anything is awaited: Safari only resumes audio inside the tap.
    if (!native) wakeAudio()
    setBusy(true)
    try {
      // Louder, the way Voice Memos is (lib/audio/loudness) — but only a file
      // on the device: a stream through Web Audio is what iPhones refuse.
      // (The app's native player makes it louder itself.)
      if (!native && audioSrc.startsWith('blob:')) boost(el)
      await el.play()
      setPlaying(true)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  // Tap anywhere on the bar, or drag the knob along it.
  const dragging = useRef(false)
  function scrub(e: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current
    if (!el || total <= 0) return
    const box = e.currentTarget.getBoundingClientRect()
    const to = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * total
    el.currentTime = to
    setElapsed(to)
  }

  return (
    <>
    <div className="px-3.5 py-3" style={{ background: 'var(--clay-bg)', borderRadius: 'var(--clay-r-sm)' }}>
      {!native && <audio ref={ref} src={audioSrc} preload="none" />}

      <div className="flex items-center gap-3">
        <motion.button
          onClick={toggle}
          whileTap={{ scale: 0.92 }}
          disabled={error}
          aria-label={playing ? `Pause ${label}` : `Play ${label}`}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
          style={{
            background: 'var(--clay-accent)',
            color: 'var(--clay-on-accent)',
            boxShadow: 'var(--clay-accent-shadow)',
          }}
        >
          {busy || waiting ? (
            <motion.span
              className="block h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent"
              animate={{ rotate: 360 }}
              transition={{ duration: 0.7, repeat: Infinity, ease: 'linear' }}
            />
          ) : playing ? (
            <Pause size={15} fill="currentColor" />
          ) : (
            // Nudged right so the triangle reads as centered in the circle.
            <Play size={15} fill="currentColor" style={{ marginLeft: 2 }} />
          )}
        </motion.button>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            {editing ? (
              <input
                autoFocus
                value={draft}
                aria-label="Name this take"
                maxLength={80}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitName}
                onKeyDown={(e) => {
                  if (enterKey(e)) { e.preventDefault(); commitName() }
                  if (e.key === 'Escape') { setDraft(label); setEditing(false) }
                }}
                className="min-w-0 flex-1 bg-transparent text-[12.5px] font-semibold outline-none"
                style={{ color: 'var(--clay-ink)', borderBottom: '1px solid var(--clay-accent)' }}
              />
            ) : onRename ? (
              <button
                type="button"
                onClick={() => { setDraft(label); setEditing(true) }}
                className="flex min-w-0 items-center gap-1.5 text-left"
                title="Rename this take"
              >
                <span className="truncate text-[12.5px] font-semibold" style={{ color: 'var(--clay-ink)' }}>
                  {label}
                </span>
                <Pencil size={11} className="shrink-0" style={{ color: 'var(--clay-faint)' }} />
              </button>
            ) : (
              <span className="truncate text-[12.5px] font-semibold" style={{ color: 'var(--clay-ink)' }}>
                {label}
              </span>
            )}
            {error && (
              <span className="ml-auto shrink-0 text-[11px]" style={{ color: 'var(--clay-dim)' }}>
                {undecodable ? "can't play here" : 'unavailable'}
              </span>
            )}
            {onSend && (
              <button
                type="button"
                aria-label={`Send ${label} to a friend`}
                onClick={onSend}
                className="ml-auto shrink-0"
                style={{ color: 'var(--clay-faint)' }}
              >
                <Send size={13} />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                aria-label={`Delete ${label}`}
                onClick={() => setConfirmingDelete(true)}
                className="shrink-0"
                style={{ color: 'var(--clay-faint)' }}
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>

          {/* A take this browser cannot decode is not a lost take. Offer it
              for download rather than leaving a dead row: the file is
              fine, and it plays in Chrome, in Firefox, or in anything
              else on the device. */}
          {undecodable && (
            <p className="mt-1 text-[11px]" style={{ color: 'var(--clay-dim)' }}>
              Recorded in a format this browser can’t play.{' '}
              <a
                href={audioSrc}
                download
                className="font-semibold underline"
                style={{ color: 'var(--clay-accent)' }}
              >
                Download the take
              </a>
              {' '}— it opens in Chrome, or in any music player.
            </p>
          )}

          {/* A music-app bar: the played part, a knob to drag, and the time
              gone and the time left underneath. A generous hit area. */}
          <div
            className="relative mt-2.5 cursor-pointer touch-none py-2"
            onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); scrub(e) }}
            onPointerMove={(e) => { if (dragging.current) scrub(e) }}
            onPointerUp={() => { dragging.current = false }}
            onPointerCancel={() => { dragging.current = false }}
            role="slider" aria-label={`Position in ${label}`} aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(elapsed)}
          >
            {peaks ? (
              <div className="flex h-10 items-center gap-[2px]" aria-hidden>
                {peaks.map((v, i) => (
                  <span key={i} className="min-w-0 flex-1 rounded-full"
                    style={{ height: `${Math.max(8, v * 100)}%`, background: (i + 0.5) / peaks.length * 100 <= pct ? 'var(--clay-accent)' : 'var(--clay-bar-soft)' }} />
                ))}
              </div>
            ) : (
              <>
                <div className="h-[5px] rounded-full" style={{ background: 'var(--clay-bg-deep)' }}>
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--clay-ink)' }} />
                </div>
                <span className="pointer-events-none absolute top-1/2 h-[15px] w-[15px] -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{ left: `${pct}%`, background: 'var(--clay-ink)', boxShadow: '0 1px 4px rgba(0,0,0,.25)' }} />
              </>
            )}
          </div>
          <div className="flex justify-between text-[11px] tabular-nums" style={{ color: 'var(--clay-dim)' }}>
            <span>{clock(elapsed)}</span>
            <span>-{clock(Math.max(0, total - elapsed))}</span>
          </div>
        </div>
      </div>
    </div>

    <ConfirmSheet
      open={confirmingDelete}
      title="Delete this take?"
      body={`“${label}” will be gone for good — the recording and its audio both. This cannot be undone.`}
      onCancel={() => setConfirmingDelete(false)}
      onConfirm={() => { setConfirmingDelete(false); onDelete?.() }}
    />
    </>
  )
}
