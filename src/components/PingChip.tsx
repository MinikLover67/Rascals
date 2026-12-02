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

import { fmtPing, pingQuality, PING_STALE_MS } from '../lib/ping'
import { useApp } from '../store/app'

export const PING_COLORS: Record<string, string> = {
  good: 'bg-rascal-green',
  ok: 'bg-rascal-amber',
  bad: 'bg-rascal-red',
  none: 'bg-rascal-dim/40',
}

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
  const stale = !sample || Date.now() - sample.ts > PING_STALE_MS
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
