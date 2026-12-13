import { useEffect, useRef, useState } from 'react'
import { Check, Download, Pause, Play, RotateCcw, X } from 'lucide-react'
import { blobUrl } from '../lib/idb'
import { chatFor, isGroupChat } from '../lib/chatapi'
import { fmtBytes, fmtDuration } from '../lib/format'
import { resolveLocale, translate } from '../lib/i18n'
import { useApp, type ChatMessage } from '../store/app'
import { DotsLoader } from './Loaders'
import Waveform from './Waveform'

// Save affordance with a done state: the anchor download gives the browser
// no completion event, so the button itself flips to "Saved" on click.
function SaveLink({ url, filename, mine = false }: { url: string; filename: string; mine?: boolean }) {
  const [saved, setSaved] = useState(false)
  if (saved) {
    return (
      <span
        className={`flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold ${mine ? 'bg-white/20 text-white' : 'bg-rascal-primary/25 text-rascal-accent-text'}`}
        title={`Saved ${filename} — check your Downloads folder`}
      >
        <Check size={12} />
        Saved
      </span>
    )
  }
  return (
    <a
      href={url}
      download={filename}
      onClick={(e) => {
        e.stopPropagation()
        setSaved(true)
      }}
      className={`flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors ${mine ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-rascal-el text-rascal-text hover:bg-rascal-line'}`}
    >
      <Download size={12} />
      Save
    </a>
  )
}

function seedFromId(id: string): number {
  let seed = 7
  for (let i = 0; i < id.length; i++) seed = (seed * 31 + id.charCodeAt(i)) >>> 0
  return seed
}

/** Voice-note player (21st ds-spec voice-note inspired): dot/bar waveform
 *  you can scrub, play/pause, and 1x/1.5x/2x speed. Works on the real blob. */
function VoiceNotePlayer({ url, fileId, duration, mine }: { url: string; fileId: string; duration?: number; mine: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [metaDur, setMetaDur] = useState(duration ?? 0)
  const [rate, setRate] = useState(1)

  const total = metaDur || duration || 0
  const progress = total > 0 ? Math.min(1, current / total) : 0

  function toggle() {
    const audio = audioRef.current
    if (!audio) return
    if (playing) {
      audio.pause()
      setPlaying(false)
    } else {
      audio.playbackRate = rate
      void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
    }
  }

  function seek(ratio: number) {
    const audio = audioRef.current
    if (!audio || total <= 0) return
    audio.currentTime = ratio * total
    setCurrent(ratio * total)
  }

  function cycleRate() {
    const rates = [1, 1.5, 2]
    const next = rates[(rates.indexOf(rate) + 1) % rates.length]
    setRate(next)
    if (audioRef.current) audioRef.current.playbackRate = next
  }

  return (
    <div className="flex min-w-0 items-center gap-2" data-testid="voice-note">
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onLoadedMetadata={(e) => {
          setMetaDur(e.currentTarget.duration || duration || 0)
          e.currentTarget.playbackRate = rate
        }}
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        onEnded={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="hidden"
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        title={playing ? 'Pause' : 'Play'}
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors ${mine ? 'bg-white text-rascal-accent' : 'bg-rascal-accent text-white hover:bg-rascal-primary hover:text-rascal-text'}`}
      >
        {playing ? <Pause size={14} /> : <Play size={14} className="translate-x-px" />}
      </button>
      <Waveform seed={seedFromId(fileId)} progress={progress} tone={mine ? 'light' : 'dark'} onSeek={seek} label="Seek voice message" />
      <span className={`num shrink-0 text-[11px] ${mine ? 'text-white/80' : 'text-rascal-muted'}`}>
        {fmtDuration(current)} / {fmtDuration(total)}
      </span>
      <button
        type="button"
        onClick={cycleRate}
        aria-label={`Playback speed ${rate}x`}
        title="Playback speed"
        className={`num shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${mine ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-rascal-el text-rascal-dim hover:text-rascal-text'}`}
      >
        {rate}x
      </button>
    </div>
  )
}

export default function AttachmentCard({
  chatKey,
  m,
}: {
  chatKey: string
  m: ChatMessage
}) {
  const fileId = m.file?.id ?? ''
  const transfer = useApp((s) => s.files[fileId])
  const [url, setUrl] = useState<string | null>(null)
  const [zoom, setZoom] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  // Escape closes the zoomed image — standard dialog behaviour; without it
  // the only way out was clicking the backdrop.
  useEffect(() => {
    if (!zoom) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoom(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [zoom])

  const ready = transfer?.ready ?? false
  const total = Math.max(1, transfer?.total ?? 1)
  const received = transfer?.received ?? 0
  const pct = Math.min(100, Math.round((received / total) * 100))
  const mine = m.mine

  const lang = useApp((s) => s.settings.language)
  const l = resolveLocale(lang)

  // Loads the blob URL from IndexedDB: genuine external-system sync.
  // Senders hold their own bytes from the start; receivers only once the
  // transfer assembled (ready).
  useEffect(() => {
    let live = true
    if (fileId && (ready || m.mine)) {
      void blobUrl(fileId).then((u) => {
        // eslint-disable-next-line react/set-state-in-effect
        if (live) setUrl(u)
      })
    } else {
      // eslint-disable-next-line react/set-state-in-effect
      setUrl(null)
    }
    return () => {
      live = false
    }
  }, [ready, fileId, m.mine])

  const file = m.file
  if (!file) return null
  const fid = file.id
  const isImage = file.mime.startsWith('image/')
  const isVoice = file.voice === true
  const ext = file.name.includes('.')
    ? file.name.slice(file.name.lastIndexOf('.') + 1, file.name.lastIndexOf('.') + 4).toUpperCase()
    : 'FILE'

  async function retry() {
    setErr(null)
    try {
      if (mine) {
        const err = await chatFor(chatKey).resendFile(chatKey, fid)
        if (err) setErr(err)
      } else {
        await chatFor(chatKey).requestFile(chatKey, fid, 0)
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Request failed')
    }
  }

  const senderDoneSending = mine && !ready && received >= total
  const senderQueued = mine && !ready && received === 0 && m.status === 'queued'

  const cardTone = mine
    ? 'border-white/25 bg-white/10 text-white'
    : 'border-rascal-line bg-rascal-el/60 text-rascal-text'
  const subTone = mine ? 'text-white/70' : 'text-rascal-muted'

  return (
    <div className="mb-1.5" data-testid="attachment" data-filename={file.name}>
      {isImage && (url || file.thumb) && (
        <div data-testid="file-card" className={`overflow-hidden rounded-[10px] border ${mine ? 'border-white/25' : 'border-rascal-line'}`}>
          <button onClick={() => url && setZoom(true)} className="block w-full cursor-zoom-in" aria-label={`View ${file.name}`}>
            <img
              src={url ?? file.thumb}
              alt={file.name}
              width={512}
              height={512}
              className={`max-h-64 w-full object-cover ${url ? '' : 'opacity-70 blur-[1px]'}`}
            />
          </button>
          <div className={`flex items-center gap-2 px-2.5 py-2 ${mine ? 'bg-white/10 text-white' : 'bg-rascal-panel text-rascal-text'}`}>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold">{file.name}</span>
              <span className={`block text-[11px] ${subTone}`}>{fmtBytes(file.size)}</span>
            </span>
            {url && <SaveLink url={url} filename={file.name} mine={mine} />}
          </div>
        </div>
      )}
      {isImage && !url && !mine && received >= total && (
        <div className="mt-1.5">
          <button onClick={retry} className={`flex items-center gap-1.5 text-[11px] underline underline-offset-2 ${mine ? 'text-white/80' : 'text-rascal-muted'}`}>
            <RotateCcw size={12} /> reload full image
          </button>
        </div>
      )}
      {isVoice && url && (
        <div>
          <VoiceNotePlayer url={url} fileId={fid} duration={file.duration} mine={mine} />
          <div className="mt-1.5 flex items-center gap-2">
            <span className={`truncate text-[11px] ${subTone}`}>{file.name}</span>
            <SaveLink url={url} filename={file.name} mine={mine} />
          </div>
        </div>
      )}
      {!isImage && !isVoice && (
        <div data-testid="file-card" className={`flex items-center gap-2.5 rounded-[10px] border px-2.5 py-2 ${cardTone}`}>
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ${mine ? 'bg-white/15 text-white' : 'bg-rascal-panel text-rascal-dim'}`}>
            {ext}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold">{file.name}</div>
            <div className={`flex items-center gap-1.5 text-[11px] ${subTone}`}>
              <span>{fmtBytes(file.size)}</span>
              {!ready && <DotsLoader />}
              {!ready && (
                <span>
                  {senderQueued
                    ? translate(l, 'files.queued')
                    : senderDoneSending
                      ? translate(l, 'files.waitingForPeer')
                      : mine
                        ? translate(l, 'files.sending')
                        : translate(l, 'files.receiving')}
                </span>
              )}
            </div>
          </div>
          {ready && url && <SaveLink url={url} filename={file.name} mine={mine} />}
          {!ready && mine && !isGroupChat(chatKey) && received < total && (
            <button
              onClick={() => chatFor(chatKey).cancelFileSend(chatKey, fid)}
              aria-label={`${translate(l, 'files.stop')} ${file.name}`}
              title={translate(l, 'files.stop')}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-white/80 transition-colors hover:bg-white/15"
            >
              <X size={14} />
            </button>
          )}
          {!ready && mine && !isGroupChat(chatKey) && received >= total && (
            <button
              onClick={retry}
              aria-label={translate(l, 'common.retry')}
              title={translate(l, 'common.retry')}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-white/80 transition-colors hover:bg-white/15"
            >
              <RotateCcw size={14} />
            </button>
          )}
          {!ready && !mine && (
            <button
              onClick={retry}
              aria-label={`Retry ${file.name}`}
              title="Retry download"
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-md transition-colors ${mine ? 'text-white/80 hover:bg-white/15' : 'text-rascal-muted hover:bg-rascal-el hover:text-rascal-text'}`}
            >
              <RotateCcw size={14} />
            </button>
          )}
        </div>
      )}
      {!ready && (
        <div className="mt-1.5">
          <div className={`h-1 overflow-hidden rounded-full ${mine ? 'bg-white/25' : 'bg-rascal-el'}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={mine ? 'Sending progress' : 'Receiving progress'}>
            <div className={`h-full rounded-full transition-[width] duration-200 ${mine ? 'bg-white' : 'bg-rascal-accent'}`} style={{ width: `${pct}%` }} />
          </div>
          <div className={`mt-1 flex items-center gap-2 text-[11px] ${subTone}`}>
            <span className="num">
              {senderDoneSending
                ? translate(l, 'files.waitingForPeer')
                : mine
                  ? translate(l, 'files.percentUploaded', { pct })
                  : translate(l, 'files.percentDownloaded', { pct })}
            </span>
            <button onClick={retry} className="underline underline-offset-2">
              {translate(l, 'common.retry')}
            </button>
          </div>
        </div>
      )}
      {ready && !url && !isImage && (
        <button onClick={retry} className={`mt-1 flex items-center gap-1.5 text-[11px] underline underline-offset-2 ${mine ? 'text-white/80' : 'text-rascal-muted'}`}>
          <RotateCcw size={12} /> reload file
        </button>
      )}
      {err && <div className={`mt-1 text-[11px] ${mine ? 'text-white' : 'text-rascal-red'}`}>{err}</div>}
      {zoom && url && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Zoomed view of ${file.name}`}
          onClick={() => setZoom(false)}
        >
          <img
            src={url}
            alt={file.name}
            width={1024}
            height={1024}
            className="card-pop max-h-full max-w-full rounded-md object-contain"
          />
        </div>
      )}
    </div>
  )
}
