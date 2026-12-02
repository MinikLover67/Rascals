// Peer ping (RTT) measurement, Discord-style: hover any friend or open chat
// and see the connection latency in milliseconds.
//
// How it works — zero extra traffic in the common case:
// - Trystero exposes the raw RTCPeerConnection per peer via room.getPeers().
//   The ICE agent already measures round-trip time continuously (STUN
//   consent checks); getStats() hands us the nominated candidate-pair's
//   currentRoundTripTime. Reading it costs nothing on the wire.
// - Some paths report no currentRoundTripTime (e.g. relayed candidates on
//   some TURN servers, or older engine builds). Fallback: trystero's own
//   room.ping(peerId), a data-channel ping/pong round trip — 1 tiny message,
//   only while that peer's RTT is missing.
//
// Numbers are smoothed with an exponential moving average (Discord does the
// same) so one jittery sample doesn't flip the color. Everything is best
// effort: any error just leaves the last value in place.

export interface PingSample {
  /** Smoothed round-trip time in ms (null = no live connection). */
  ms: number | null
  /** When this sample was taken (Date.now()). */
  ts: number
}

/** EMA weight for a new sample (0.3 = ~30% new, 70% history, Discord-ish). */
export const PING_EMA_ALPHA = 0.3

/** A sample older than this is stale (shown as "…" until the next beat). */
export const PING_STALE_MS = 45000

/** How often the session sampler runs. */
export const PING_INTERVAL_MS = 10000

/** Smooth one new raw sample into the previous smoothed value.
 *  Non-finite inputs never poison the EMA: a bad sample keeps the previous
 *  value (or yields 0 when there is nothing to keep). */
export function smoothPing(prev: number | null, raw: number): number {
  if (!Number.isFinite(raw)) {
    if (prev !== null && Number.isFinite(prev)) return Math.round(prev)
    return 0
  }
  if (prev === null || !Number.isFinite(prev)) return Math.round(raw)
  return Math.round(prev * (1 - PING_EMA_ALPHA) + raw * PING_EMA_ALPHA)
}

/** Pull the RTT in ms out of an RTCStatsReport (or any iterable of entries).
 *  Returns null when the report has no nominated, succeeded candidate-pair
 *  carrying a currentRoundTripTime. Accepts the two iteration shapes seen
 *  in the wild: stat objects (real RTCStatsReport) and [key, value] tuples
 *  (plain Maps in tests/polyfills). */
export function rttFromStats(
  report: Iterable<unknown> | null | undefined,
): number | null {
  if (!report) return null
  let selected: Record<string, unknown> | null = null
  for (const raw of report) {
    // Real RTCStatsReport iterates as the stat objects themselves; a plain
    // Map (tests, polyfills) iterates as [key, value] — normalize both.
    const entry = (Array.isArray(raw) ? raw[1] : raw) as Record<string, unknown> | null
    if (!entry || typeof entry !== 'object') continue
    if (entry['type'] !== 'candidate-pair') continue
    if (entry['state'] !== 'succeeded') continue
    // `nominated` can be absent on some engines; `selected` (w3c) or
    // googReadable (legacy) mark the active pair too.
    const nominated =
      entry['nominated'] === true ||
      entry['selected'] === true ||
      entry['googReadable'] === true
    if (!nominated) continue
    // Prefer the pair with the highest priority figure if several match.
    if (
      !selected ||
      (typeof entry['priority'] === 'number' &&
        typeof selected['priority'] === 'number' &&
        (entry['priority'] as number) > (selected['priority'] as number))
    ) {
      selected = entry
    }
  }
  if (!selected) return null
  const rtt = selected['currentRoundTripTime']
  if (typeof rtt !== 'number' || !Number.isFinite(rtt) || rtt < 0) return null
  return rtt * 1000
}

/** Discord's three-tier quality color for a ping value. */
export function pingQuality(ms: number | null): 'good' | 'ok' | 'bad' | 'none' {
  if (ms === null || !Number.isFinite(ms)) return 'none'
  if (ms < 100) return 'good'
  if (ms < 250) return 'ok'
  return 'bad'
}

/** Format for tooltips and chips: "42 ms" / "—" when unknown. */
export function fmtPing(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—'
  return `${Math.round(ms)} ms`
}
