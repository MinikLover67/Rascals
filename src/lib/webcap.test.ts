import { describe, expect, it } from 'vitest'
import { P2PUnavailableError, hasWebRTC, requireWebRTC } from './webcap'

// Node has no WebRTC global, so the default state here is "missing"; stubbing
// the global covers the "available" branch.
describe('webcap', () => {
  it('reports missing WebRTC when RTCPeerConnection is absent', () => {
    expect(hasWebRTC()).toBe(false)
    expect(() => requireWebRTC()).toThrow(P2PUnavailableError)
  })

  it('reports WebRTC when RTCPeerConnection exists', () => {
    globalThis.RTCPeerConnection = class {} as unknown as typeof RTCPeerConnection
    try {
      expect(hasWebRTC()).toBe(true)
      expect(() => requireWebRTC()).not.toThrow()
    } finally {
      delete (globalThis as Record<string, unknown>).RTCPeerConnection
    }
  })

  it('error message points Linux users at the browser build', () => {
    try {
      requireWebRTC()
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(P2PUnavailableError)
      expect((e as Error).message).toMatch(/rascals-web\.html/)
      expect((e as Error).name).toBe('P2PUnavailableError')
    }
  })
})
