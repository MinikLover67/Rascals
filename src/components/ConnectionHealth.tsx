import { useEffect, useRef, useState } from 'react'
import { useApp } from '../store/app'

/** Live signaling dot. Green when at least one relay is connected, red when
 *  none are, dim while unknown. Polls diagnostics; never throws. */
export function ConnDot() {
  const [connected, setConnected] = useState<number | null>(null)

  useEffect(() => {
    let live = true
    const poll = () => {
      void import('../lib/session').then(({ diagnostics }) => {
        if (!live) return
        try {
          const d = diagnostics()
          setConnected(d ? d.relays.filter((r) => r.state === 'connected').length : null)
        } catch {
          setConnected(null)
        }
      })
    }
    poll()
    const timer = window.setInterval(poll, 10_000)
    return () => {
      live = false
      window.clearInterval(timer)
    }
  }, [])

  const tone =
    connected === null
      ? 'text-rascal-muted'
      : connected > 0
        ? 'text-rascal-green'
        : 'text-rascal-red'
  const title =
    connected === null
      ? 'Connection status unknown'
      : connected > 0
        ? `Connected through ${connected} signaling relay${connected === 1 ? '' : 's'}`
        : 'No signaling connection. Invites and calls need one — see Settings, Connection.'

  return (
    <span className={tone} title={title} aria-label={title}>
      ●
    </span>
  )
}

/** Plain-language warning shown next to the invite code. Without this, a
 *  failed invite looks like an app bug instead of a network problem. */
export function ConnectionHealth() {
  const [weak, setWeak] = useState(false)
  const [isolated, setIsolated] = useState(false)
  const quietPolls = useRef(0)

  useEffect(() => {
    let live = true
    const poll = () => {
      void import('../lib/session').then(({ diagnostics }) => {
        if (!live) return
        try {
          const d = diagnostics()
          if (!d || d.relays.length === 0) {
            setWeak(false)
            setIsolated(false)
            return
          }
          const up = d.relays.filter((r) => r.state === 'connected').length
          setWeak(up <= 1)
          const peers = (d.lobbyPeers ?? 0) + (d.dmPeers ?? 0) + (d.groupPeers ?? 0)
          const state = useApp.getState()
          const hasPeople = state.friends.length > 0 || state.requests.length > 0
          quietPolls.current = up >= 2 && peers === 0 && hasPeople ? quietPolls.current + 1 : 0
          setIsolated(quietPolls.current >= 4)
        } catch {
          setWeak(false)
          setIsolated(false)
        }
      })
    }
    poll()
    const timer = window.setInterval(poll, 15_000)
    return () => {
      live = false
      window.clearInterval(timer)
    }
  }, [])

  if (!weak && !isolated) return null

  const sentence = weak
    ? 'Almost no signaling relays are reachable, so invites and messages may not arrive — check your network or VPN (Settings, Connection has details).'
    : 'Signaling works but no device answers — same-WiFi isolation or a firewall is likely; try another network, Tailscale, or a TURN server in Settings.'

  return (
    <div className="px-2 pb-2">
      <span
        data-testid="conn-health"
        role="status"
        title={sentence}
        aria-label={sentence}
        className="inline-flex max-w-full cursor-help items-center gap-1.5 rounded-full border border-rascal-amber/50 bg-rascal-amber/10 px-2 py-0.5 text-[11px] font-medium text-rascal-amber"
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rascal-amber" aria-hidden="true" />
        <span className="truncate">{weak ? 'Weak connection' : 'No route to peers'}</span>
      </span>
    </div>
  )
}
