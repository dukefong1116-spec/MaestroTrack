import { useEffect, useRef, useState } from 'react'
import { isNativeApp } from '@/lib/native'
import { openMic } from '@/lib/audio/mic'
import { pickRecorderFormat, recorderOptions } from '@/lib/audio/recorderFormat'
import { startNativeRecording, stopNativeRecording } from '@/lib/audio/nativeRecorder'

export interface VoiceClip { blob: Blob; seconds: number; url: string }

/**
 * A short spoken note: native recording in the app, MediaRecorder on the
 * web. The same paths the practice session uses, minus the take handling.
 */
export function useVoiceNote() {
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [clip, setClip] = useState<VoiceClip | null>(null)
  const [error, setError] = useState('')
  const rec = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const startedAt = useRef(0)

  useEffect(() => {
    if (!recording) return
    const id = setInterval(() => setSeconds(Math.round((Date.now() - startedAt.current) / 1000)), 250)
    return () => clearInterval(id)
  }, [recording])
  useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()) }, [])
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url) }, [clip])

  const keep = (blob: Blob, secs: number) => setClip({ blob, seconds: Math.max(1, secs), url: URL.createObjectURL(blob) })

  async function start() {
    setError('')
    setClip(null)
    try {
      if (isNativeApp) await startNativeRecording()
      else {
        stream.current = await openMic(stream.current)
        const r = new MediaRecorder(stream.current, recorderOptions(pickRecorderFormat()))
        const chunks: Blob[] = []
        r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
        r.onstop = () => {
          keep(new Blob(chunks, { type: r.mimeType || 'audio/webm' }), Math.round((Date.now() - startedAt.current) / 1000))
          stream.current?.getTracks().forEach((t) => t.stop())
          stream.current = null
        }
        r.start()
        rec.current = r
      }
      startedAt.current = Date.now()
      setSeconds(0)
      setRecording(true)
    } catch (e) {
      setError(e instanceof Error && e.message.includes('Settings') ? e.message : 'Microphone access is needed to record a voice note.')
    }
  }

  async function stop() {
    setRecording(false)
    if (isNativeApp) {
      try { const r = await stopNativeRecording(); keep(r.blob, r.seconds) } catch { setError('Could not save the voice note.') }
    } else {
      rec.current?.stop()
      rec.current = null
    }
  }

  return { recording, seconds, clip, error, start, stop, discard: () => setClip(null) }
}
