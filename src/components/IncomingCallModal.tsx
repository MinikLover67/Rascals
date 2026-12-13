import { useState } from 'react'
import { Phone, PhoneOff } from 'lucide-react'
import { getVoice } from '../lib/session'
import { useApp } from '../store/app'
import { resolveLocale, translate } from '../lib/i18n'

// Full-screen-ish prompt for an incoming 1:1 call.
export default function IncomingCallModal() {
  const call = useApp((s) => s.voice.call)
  const lang = useApp((s) => s.settings.language)
  const l = resolveLocale(lang)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!call || call.outgoing || call.state !== 'ringing') return null

  async function accept() {
    setBusy(true)
    setErr(null)
    try {
      const vapi = getVoice()
      if (!vapi) {
        setErr(translate(l, 'call.notReady'))
        return
      }
      const e = await vapi.acceptCall()
      if (e) setErr(e)
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'Could not answer.')
    } finally {
      setBusy(false)
    }
  }

  function decline() {
    const vapi = getVoice()
    if (!vapi) {
      setErr(translate(l, 'call.notReady'))
      return
    }
    void vapi.declineCall().catch(() => {})
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="card-pop w-full max-w-sm rounded-2xl border border-rascal-line bg-rascal-panel p-6 text-center">
        <div className="mx-auto flex h-16 w-16 animate-pulse items-center justify-center rounded-full bg-rascal-accent text-2xl font-semibold text-white">
          {call.peerName.slice(0, 1).toUpperCase()}
        </div>
          <h2 className="mt-3 truncate px-2 text-lg font-semibold">{call.peerName}</h2>
        <p className="mt-1 text-sm text-rascal-dim">{translate(l, 'call.incoming')}</p>
        {err && <p className="mt-2 text-xs text-rascal-red">{err}</p>}
        <div className="mt-4 flex gap-2">
          <button
            onClick={() => decline()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rascal-el px-3 py-2 text-sm font-semibold hover:bg-rascal-el"
          >
            <PhoneOff size={16} />
            {translate(l, 'call.decline')}
          </button>
          <button
            onClick={() => void accept()}
            disabled={busy}
            data-testid="accept-call"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rascal-green px-3 py-2 text-sm font-semibold text-black transition-transform duration-150 active:scale-[0.97] disabled:opacity-40"
          >
            <Phone size={16} />
            {busy ? translate(l, 'call.joining') : translate(l, 'call.accept')}
          </button>
        </div>
      </div>
    </div>
  )
}
