import { describe, expect, it } from 'vitest'
import { fmtPing, pingQuality, rttFromStats, smoothPing } from './ping'

// rttFromStats is pure over the stats-report shape (RTCStatsReport is just an
// iterable of entries), so Chromium-style reports are pinned without a real
// peer connection.

/** Chromium-shaped candidate-pair report builder. */
function report(...pairs: Array<Record<string, unknown>>): Map<string, Record<string, unknown>> {
  const m = new Map<string, Record<string, unknown>>()
  pairs.forEach((p, i) => m.set(`CP${i}`, p))
  return m
}

describe('rttFromStats', () => {
  it('reads the nominated, succeeded pair', () => {
    const r = report(
      { type: 'candidate-pair', state: 'succeeded', nominated: false, currentRoundTripTime: 0.999 },
      { type: 'candidate-pair', state: 'succeeded', nominated: true, currentRoundTripTime: 0.042 },
      { type: 'local-candidate', address: '192.168.1.5' },
    )
    expect(rttFromStats(r)).toBe(42)
  })

  it('prefers the highest-priority pair when several are nominated', () => {
    const r = report(
      { type: 'candidate-pair', state: 'succeeded', nominated: true, priority: 10, currentRoundTripTime: 0.2 },
      { type: 'candidate-pair', state: 'succeeded', nominated: true, priority: 99, currentRoundTripTime: 0.05 },
    )
    expect(rttFromStats(r)).toBe(50)
  })

  it('accepts the w3c `selected` flag when nominated is absent', () => {
    const r = report({ type: 'candidate-pair', state: 'succeeded', selected: true, currentRoundTripTime: 0.1 })
    expect(rttFromStats(r)).toBe(100)
  })

  it('returns null for failed, non-nominated or RTT-less pairs', () => {
    expect(rttFromStats(report({ type: 'candidate-pair', state: 'failed', nominated: true, currentRoundTripTime: 0.1 }))).toBeNull()
    expect(rttFromStats(report({ type: 'candidate-pair', state: 'succeeded', nominated: false, currentRoundTripTime: 0.1 }))).toBeNull()
    expect(rttFromStats(report({ type: 'candidate-pair', state: 'succeeded', nominated: true }))).toBeNull()
    expect(rttFromStats(report({ type: 'candidate-pair', state: 'succeeded', nominated: true, currentRoundTripTime: 'fast' as unknown as number }))).toBeNull()
  })

  it('tolerates empty and missing reports', () => {
    expect(rttFromStats(new Map())).toBeNull()
    expect(rttFromStats(null)).toBeNull()
    expect(rttFromStats(undefined)).toBeNull()
  })
})

describe('smoothPing', () => {
  it('seeds with the first raw sample', () => {
    expect(smoothPing(null, 137.4)).toBe(137)
  })

  it('blends new samples into the history (EMA)', () => {
    // alpha 0.3: 100 -> 130 (0.7*100 + 0.3*200 = 130)
    expect(smoothPing(100, 200)).toBe(130)
    // and back down: 130 -> 0.7*130 + 0.3*60 = 109
    expect(smoothPing(130, 60)).toBe(109)
  })

  it('never returns non-finite values', () => {
    expect(Number.isFinite(smoothPing(50, Number.NaN))).toBe(true)
  })
})

describe('pingQuality', () => {
  it('colors like Discord: green under 100, amber under 250, red above', () => {
    expect(pingQuality(12)).toBe('good')
    expect(pingQuality(99.9)).toBe('good')
    expect(pingQuality(100)).toBe('ok')
    expect(pingQuality(249)).toBe('ok')
    expect(pingQuality(250)).toBe('bad')
    expect(pingQuality(900)).toBe('bad')
  })

  it('greys out unknown pings', () => {
    expect(pingQuality(null)).toBe('none')
    expect(pingQuality(Number.NaN)).toBe('none')
  })
})

describe('fmtPing', () => {
  it('renders whole milliseconds', () => {
    expect(fmtPing(41.6)).toBe('42 ms')
    expect(fmtPing(0)).toBe('0 ms')
  })

  it('renders unknown as a dash', () => {
    expect(fmtPing(null)).toBe('—')
  })
})
