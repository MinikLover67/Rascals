import { useEffect, useRef, useState } from 'react'
import { Mic, Send, X } from 'lucide-react'
import { chatFor } from '../lib/chatapi'
import { fmtDuration } from '../lib/format'
import { resolveLocale, translate } from '../lib/i18n'
import { useApp } from '../store/app'
import Waveform from './Waveform'
import { RingLoader } from './Loaders'

const MAX_SECONDS = 300
const LEVEL_BARS = 28

function pickMime(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
  for (const c of candidates) {
    try {
      if (window.MediaRecorder?.isTypeSupported(c)) return c
    } catch {
      // ignore
    }
  }
  return ''
}

export default function VoiceButton({ chatKey }: { chatKey: string }) {
  const lang = useApp((s) => s.settings.language)
  const l = resolveLocale(lang)
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [levels, setLevels] = useState<number[]>([])
  const recRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const ctxRef = useRef<AudioContext | null>(null)
  const rafRef = useRef<number | null>(null)
  const historyRef = useRef<number[]>([])

  useEffect(
    () => () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      streamRef.current?.getTracks().forEach((t) => t.stop())
      void ctxRef.current?.close().catch(() => {})
    },
    [],
  )

  function startMeter(stream: MediaStream) {
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return
      const ctx = new Ctx()
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 512
      source.connect(analyser)
      ctxRef.current = ctx
      const data = new Uint8Array(analyser.fftSize)
      const tick = () => {
        analyser.getByteTimeDomainData(data)
        let sum = 0
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128
          sum += v * v
        }
        const level = Math.min(1, Math.sqrt(sum / data.length) * 3.2)
        historyRef.current = [...historyRef.current.slice(-(LEVEL_BARS - 1)), level]
        setLevels([...historyRef.current])
        rafRef.current = requestAnimationFrame(tick)
      }
      rafRef.current = requestAnimationFrame(tick)
    } catch {
      // Meter is decorative feedback; recording still works without it.
    }
  }

  async function start() {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mime = pickMime()
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
      chunksRef.current = []
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      rec.start(250)
      recRef.current = rec
      setSeconds(0)
      historyRef.current = []
      setLevels([])
      setRecording(true)
      startMeter(stream)
      timerRef.current = window.setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= MAX_SECONDS) {
            void stop(true)
            return s
          }
          return s + 1
        })
      }, 1000)
    } catch {
      setError('Microphone unavailable.')
    }
  }

  function cleanup() {
    if (timerRef.current) window.clearInterval(timerRef.current)
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    streamRef.current?.getTracks().forEach((t) => t.stop())
    void ctxRef.current?.close().catch(() => {})
    ctxRef.current = null
    streamRef.current = null
    recRef.current = null
    setRecording(false)
    setLevels([])
  }

  async function stop(send: boolean) {
    const rec = recRef.current
    if (!rec) {
      cleanup()
      return
    }
    const done = new Promise<Blob>((resolve) => {
      rec.onstop = () => {
        resolve(new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' }))
      }
    })
    rec.stop()
    const blob = await done
    const elapsed = seconds
    cleanup()
    if (!send) return
    if (blob.size === 0) {
      setError('Recording was empty.')
      return
    }
    setBusy(true)
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      const err = await chatFor(chatKey).sendFile(chatKey, blob, `voice-${stamp}.webm`, {
        voice: true,
        duration: elapsed,
      })
      if (err) setError(err)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send voice message.')
    } finally {
      setBusy(false)
    }
  }

  function cancel() {
    void stop(false)
  }

  if (!recording) {
    return (
      <div className="flex flex-col items-center">
        <button
          onClick={() => void start()}
          disabled={busy}
          title={translate(l, 'composer.recordVoice')}
          aria-label={translate(l, 'composer.recordVoice')}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-rascal-muted transition-[background-color,color,transform] duration-150 hover:bg-rascal-el hover:text-rascal-text active:scale-95 disabled:opacity-40"
        >
          {busy ? <RingLoader /> : <Mic size={18} strokeWidth={1.75} />}
        </button>
        {error && <span className="mt-1 text-[11px] text-rascal-red">{error}</span>}
      </div>
    )
  }

  return (
    <div data-testid="voice-recording" className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5">
      <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-rascal-accent" aria-hidden="true" />
      <span className="num shrink-0 font-mono text-sm">{fmtDuration(seconds)}</span>
      <Waveform liveLevels={levels} label="Recording level" />
      <button
        onClick={() => void stop(true)}
        disabled={busy}
        aria-label={translate(l, 'composer.sendVoiceNote')}
        title={translate(l, 'composer.sendVoiceNote')}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-rascal-accent text-white transition-colors hover:bg-rascal-primary hover:text-rascal-text disabled:opacity-40"
      >
        <Send size={14} strokeWidth={2.5} />
      </button>
      <button
        onClick={cancel}
        aria-label={translate(l, 'composer.discardRecording')}
        title={translate(l, 'composer.discardRecording')}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-rascal-muted transition-colors hover:bg-rascal-el hover:text-rascal-text"
      >
        <X size={16} strokeWidth={1.75} />
      </button>
    </div>
  )
}
