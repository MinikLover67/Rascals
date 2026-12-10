import { describe, expect, it } from 'vitest'
import { analyzeSnapshot } from './report'

/** The Connection doctor rules — the same shape the MCP debug server uses. */
const snapshot = (over: Partial<Parameters<typeof analyzeSnapshot>[0]> = {}) => ({
  relays: [
    { url: 'wss://relay.one', state: 'connected' },
    { url: 'wss://relay.two', state: 'connected' },
  ],
  lobbyPeers: 0,
  dmRooms: 0,
  dmPeers: 0,
  groupRooms: 0,
  groupPeers: 0,
  serverRooms: 0,
  ...over,
})

const app = (over: Partial<Parameters<typeof analyzeSnapshot>[1]> = {}) => ({
  friendCount: 0,
  outgoingRequests: 0,
  incomingRequests: 0,
  turnConfigured: false,
  hideIp: false,
  oldestOutgoingMs: null,
  ...over,
})

const titles = (findings: { title: string }[]) => findings.map((f) => f.title)

describe('analyzeSnapshot', () => {
  it('says diagnostics are not ready when there are no relays yet', () => {
    const findings = analyzeSnapshot(snapshot({ relays: [] }), app())
    expect(findings).toHaveLength(1)
    expect(findings[0].severity).toBe('info')
    expect(findings[0].title).toContain('not ready')
  })

  it('reports an error when no relay is reachable', () => {
    const findings = analyzeSnapshot(
      snapshot({ relays: [{ url: 'wss://relay.one', state: 'failed' }] }),
      app(),
    )
    expect(titles(findings)).toContain('No signaling relays reachable (0/1)')
    expect(findings.find((f) => f.title.includes('No signaling'))?.severity).toBe('error')
  })

  it('warns when only one relay is reachable', () => {
    const findings = analyzeSnapshot(
      snapshot({
        relays: [
          { url: 'wss://relay.one', state: 'connected' },
          { url: 'wss://relay.two', state: 'failed' },
        ],
      }),
      app(),
    )
    expect(findings.find((f) => f.title.includes('Weak signaling'))?.severity).toBe('warn')
  })

  it('reports healthy signaling when relays are up', () => {
    const findings = analyzeSnapshot(snapshot(), app())
    expect(findings.some((f) => f.title.startsWith('Signaling healthy'))).toBe(true)
  })

  it('flags relay-only mode without a TURN server as an error', () => {
    const findings = analyzeSnapshot(snapshot(), app({ hideIp: true }))
    const finding = findings.find((f) => f.title.includes('Hide my IP'))
    expect(finding?.severity).toBe('error')
    expect(finding?.steps.length).toBeGreaterThan(0)
  })

  it('warns when relays are fine but nobody can be reached directly', () => {
    const findings = analyzeSnapshot(snapshot(), app({ friendCount: 2 }))
    const finding = findings.find((f) => f.title.includes('no peer anywhere'))
    expect(finding?.severity).toBe('warn')
  })

  it('does not warn about missing peers when there is nobody to talk to', () => {
    const findings = analyzeSnapshot(snapshot(), app({ friendCount: 0 }))
    expect(titles(findings).some((t) => t.includes('no peer anywhere'))).toBe(false)
  })

  it('mentions a long-pending friend request', () => {
    const findings = analyzeSnapshot(
      snapshot(),
      app({ outgoingRequests: 1, oldestOutgoingMs: 5 * 60 * 1000 }),
    )
    expect(titles(findings).some((t) => t.includes('pending for ~5 min'))).toBe(true)
  })

  it('confirms working transport when peers are connected', () => {
    const findings = analyzeSnapshot(snapshot({ dmPeers: 2 }), app())
    expect(findings.some((f) => f.title.startsWith('Peers connected'))).toBe(true)
  })
})
