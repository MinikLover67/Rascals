import { useEffect, useState } from 'react'
import { Mic, MicOff, PhoneOff, ScreenShare, Video, VideoOff, Volume2, VolumeX } from 'lucide-react'
import { getVoice } from '../lib/session'
import { toastError } from '../lib/feedback'
import { useApp } from '../store/app'
import { resolveLocale, translate } from '../lib/i18n'

function fmtElapsed(since: number, now: number): string {
  const s = Math.max(0, Math.floor((now - since) / 1000))
  const mm = Math.floor(s / 60)
  const ss = s % 60
  return `${mm}:${String(ss).padStart(2, '0')}`
}

// Persistent control bar while in a 1:1 call or a voice channel.
export default function VoiceBar() {
  const voice = useApp((s) => s.voice)
  const lang = useApp((s) => s.settings.language)
  const l = resolveLocale(lang)
  const [now, setNow] = useState(() => Date.now())
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (!voice.call && !voice.channel) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [voice.call, voice.channel])

  if (!voice.call && !voice.channel) return null
  const api = getVoice()
  const label = voice.call
    ? `${voice.call.peerName} - ${
        voice.call.state === 'ringing'
          ? voice.call.outgoing
            ? translate(l, 'call.ringing')
            : translate(l, 'call.incoming')
          : voice.call.state === 'connecting'
            ? translate(l, 'call.connecting')
            : fmtElapsed(voice.call.startedAt, now)
      }`
    : `${voice.channel?.title} - ${voice.participants.length} in voice`

  // Every control below no-ops when the session hasn't bound the voice API;
  // say so instead of letting the click vanish.
  const requireApi = (): NonNullable<typeof api> | null => {
    if (api) return api
    toastError(translate(l, 'call.failed'), translate(l, 'call.notReady'))
    return null
  }

  async function toggleShare() {
    setErr(null)
    const a = requireApi()
    if (!a) return
    if (voice.sharing) await a.stopShare().catch(() => {})
    else {
      const e = await a.startShare().catch((x: unknown) => (x instanceof Error ? x.message : 'Share failed.'))
      if (e) setErr(e)
    }
  }

  async function toggleCamera() {
    setErr(null)
    const a = requireApi()
    if (!a) return
    if (voice.camOn) await a.stopCamera().catch(() => {})
    else {
      const e = await a.startCamera().catch((x: unknown) => (x instanceof Error ? x.message : 'Camera failed.'))
      if (e) setErr(e)
    }
  }

  return (
    <div className="flex shrink-0 items-center gap-2 border-t border-rascal-line bg-rascal-panel px-4 py-2">
      <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rascal-green" />
      <span className="min-w-0 flex-1 truncate text-xs font-semibold">{label}</span>
      {err && <span className="max-w-48 truncate text-[11px] text-rascal-red" title={err}>{err}</span>}
      <button
        onClick={() => {
          const a = requireApi()
          if (!a) return
          void a.setMuted(!voice.muted)
        }}
        title={voice.muted ? 'Unmute' : 'Mute'}
        className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${voice.muted ? 'bg-rascal-el text-rascal-text' : 'bg-rascal-el hover:bg-rascal-el'}`}
      >
        {voice.muted ? <MicOff size={14} /> : <Mic size={14} />}
        <span className="hidden sm:inline">{voice.muted ? 'Unmute' : 'Mute'}</span>
      </button>
      <button
        onClick={() => {
          const a = requireApi()
          if (!a) return
          void a.setDeafened(!voice.deafened)
        }}
        title={voice.deafened ? 'Undeafen' : 'Deafen (silence everyone)'}
        className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${voice.deafened ? 'bg-rascal-el text-rascal-text' : 'bg-rascal-el hover:bg-rascal-el'}`}
      >
        {voice.deafened ? <VolumeX size={14} /> : <Volume2 size={14} />}
        <span className="hidden sm:inline">{voice.deafened ? 'Undeafen' : 'Deafen'}</span>
      </button>
      <button
        onClick={() => void toggleCamera()}
        title={voice.camOn ? 'Turn camera off' : 'Turn on your camera'}
        className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${voice.camOn ? 'bg-rascal-accent text-white' : 'bg-rascal-el hover:bg-rascal-el'}`}
      >
        {voice.camOn ? <VideoOff size={14} /> : <Video size={14} />}
        <span className="hidden sm:inline">{voice.camOn ? 'Cam on' : 'Camera'}</span>
      </button>
      <button
        onClick={() => void toggleShare()}
        title={voice.sharing ? 'Stop sharing' : 'Share your screen'}
        className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${voice.sharing ? 'bg-rascal-accent text-white' : 'bg-rascal-el hover:bg-rascal-el'}`}
      >
        <ScreenShare size={14} />
        <span className="hidden sm:inline">{voice.sharing ? 'Sharing...' : 'Share'}</span>
      </button>
      <button
        onClick={() => {
          const a = requireApi()
          if (!a) return
          if (voice.call) void a.hangup().catch(() => {})
          else void a.leaveChannel().catch(() => {})
        }}
        title={translate(l, 'call.leave')}
        data-testid="leave-call"
        className="flex items-center gap-1.5 rounded-md bg-[#FDECEA] px-3 py-1 text-xs font-semibold text-rascal-red transition-[background-color,transform] duration-150 hover:bg-rascal-el active:scale-[0.96]"
      >
        <PhoneOff size={14} />
        <span className="hidden sm:inline">{translate(l, 'call.leave')}</span>
      </button>
    </div>
  )
}
