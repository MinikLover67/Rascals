// Discord-style ping indicator: a small colored dot + "NN ms" that appears
// when you hover the connection. Green < 100 ms, amber < 250 ms, red above.
//
// Three placements share this chip (exactly where Discord puts latency):
// - rail profile (bottom-left of the app),
// - chat header status line,
// - each friend row in the list.
//
// The dot is always visible (so you can see connection health at a glance);
// the numeric value rides the hover tooltip + expands on hover.

import { useEffect, useState } from 'react'
import { fmtPing, pingQuality, PING_STALE_MS } from '../lib/ping'
import { PING_COLORS } from '../lib/pingColors'
import { useApp } from '../store/app'

/** Quality label used in tooltips (Discord wording). */
function qualityLabel(q: 'good' | 'ok' | 'bad' | 'none'): string {
  if (q === 'good') return 'excellent'
  if (q === 'ok') return 'average'
  if (q === 'bad') return 'poor'
  return 'no connection'
}

/** Inline chip: colored dot (always) + "NN ms" text (on hover via group).
 *  `compact` fits the 16px rail; default fits chat header + friend rows. */
export default function PingChip({
  friendId,
  compact,
  className = '',
}: {
  friendId: string
  compact?: boolean
  className?: string
}) {
  const sample = useApp((s) => s.peerPings[friendId])
  const online = useApp((s) => s.friends.some((f) => f.userId === friendId && f.online))
  // A ticking clock, not Date.now() during render — samples go stale without
  // a re-render, so the chip needs a timer to notice.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const stale = !sample || now - sample.ts > PING_STALE_MS
  const ms = stale ? null : (sample?.ms ?? null)
  const q = pingQuality(online ? ms : null)
  const color = PING_COLORS[q]
  const tip = online
    ? ms !== null
      ? `Ping ${fmtPing(ms)} — connection ${qualityLabel(q)}`
      : 'Connecting — measuring ping…'
    : 'Offline'
  return (
    <span
      data-testid={`ping-chip-${friendId.slice(0, 8)}`}
      title={tip}
      className={`group inline-flex items-center gap-1 ${className}`}
      aria-label={tip}
    >
      <span className={`inline-block shrink-0 rounded-full transition-colors ${compact ? 'h-1.5 w-1.5' : 'h-2 w-2'} ${color}`} />
      <span
        className={`font-mono text-[10px] text-rascal-dim opacity-0 transition-opacity duration-150 group-hover:opacity-100 ${
          compact ? 'hidden' : ''
        }`}
      >
        {ms !== null ? fmtPing(ms) : online ? '…' : ''}
      </span>
    </span>
  )
}
