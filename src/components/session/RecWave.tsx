import { useEffect, useRef, useState } from 'react'
import { peek } from '@/lib/audio/engine'

const BARS = 30

/**
 * A live sound wave while recording: the last few seconds of loudness as
 * thin bars, newest on the right. Read from the recording's own mic
 * stream; in the iPhone app (where the phone records, not the page)
 * there is no stream to read, so the bars just breathe.
 */
export default function RecWave({ stream }: { stream: MediaStream | null }) {
  const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0.08))
  const last = useRef(0.2)

  useEffect(() => {
    const ctx = stream ? peek() : null
    let analyser: AnalyserNode | null = null
    let src: MediaStreamAudioSourceNode | null = null
    if (ctx && stream) {
      try {
        src = ctx.createMediaStreamSource(stream)
        analyser = ctx.createAnalyser()
        analyser.fftSize = 1024
        src.connect(analyser)
      } catch { analyser = null }
    }
    const buf = new Float32Array(1024)
    const id = setInterval(() => {
      let level: number
      if (analyser) {
        analyser.getFloatTimeDomainData(buf)
        let sum = 0
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
        level = Math.min(1, Math.sqrt(Math.sqrt(sum / buf.length)) * 1.6)
      } else {
        last.current = Math.min(0.9, Math.max(0.15, last.current + (Math.random() - 0.5) * 0.35))
        level = last.current
      }
      setLevels((l) => [...l.slice(1), Math.max(0.08, level)])
    }, 110)
    return () => {
      clearInterval(id)
      try { src?.disconnect() } catch { /* already gone */ }
    }
  }, [stream])

  return (
    <div className="mt-1.5 flex h-[26px] items-center gap-[2px]" aria-hidden>
      {levels.map((h, i) => (
        <span key={i} className="flex-1 rounded-[2px]"
          style={{ height: `${Math.round(h * 100)}%`, background: 'var(--clay-danger)', opacity: 0.35 + (0.65 * i) / (BARS - 1) }} />
      ))}
    </div>
  )
}
