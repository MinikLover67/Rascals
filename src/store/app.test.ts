// Regression: mutual simultaneous friend-add race.
// A verified incoming knock (direction 'in') used to overwrite OUR pending
// 'out' request keyed by the same userId, stranding the hello handshake.
// The store guard + session-level mutual-add handling (session.ts) must keep
// the 'out' record until the handshake completes. See e2e-mutual-add.
import { beforeEach, describe, expect, it } from 'vitest'
import { useApp } from './app'

const OUT = {
  userId: 'peerA',
  displayName: 'Peer A',
  direction: 'out' as const,
  ts: 1,
}
const IN = {
  userId: 'peerA',
  displayName: 'Peer A',
  direction: 'in' as const,
  ts: 2,
}

describe('upsertRequest direction guard', () => {
  beforeEach(() => {
    useApp.setState({ requests: [], friends: [] })
  })

  it("keeps OUR 'out' request when their duplicate 'in' knock arrives", () => {
    const s = useApp.getState()
    s.upsertRequest(OUT)
    s.upsertRequest(IN)
    const reqs = useApp.getState().requests
    expect(reqs).toHaveLength(1)
    expect(reqs[0].direction).toBe('out')
  })

  it("still records a plain 'in' request from a stranger", () => {
    const s = useApp.getState()
    s.upsertRequest(IN)
    expect(useApp.getState().requests).toHaveLength(1)
    expect(useApp.getState().requests[0].direction).toBe('in')
  })

  it("a later 'out' upsert replaces an existing 'in' record", () => {
    const s = useApp.getState()
    s.upsertRequest(IN)
    s.upsertRequest(OUT)
    expect(useApp.getState().requests[0].direction).toBe('out')
  })

  it('removeRequest clears the record so the handshake can complete', () => {
    const s = useApp.getState()
    s.upsertRequest(OUT)
    s.upsertRequest(IN) // must be a no-op on the 'out' record
    s.removeRequest('peerA')
    expect(useApp.getState().requests).toHaveLength(0)
  })

  it('never records requests for existing friends', () => {
    useApp.setState({
      friends: [{ userId: 'peerA', displayName: 'Peer A', online: false, addedAt: 1 }],
    })
    useApp.getState().upsertRequest(IN)
    expect(useApp.getState().requests).toHaveLength(0)
  })
})

describe('pushToast repeat collapse', () => {
  beforeEach(() => {
    useApp.setState({ toasts: [] })
  })

  it('collapses repeat arrivals for one chat into a counted entry', () => {
    const s = useApp.getState()
    s.pushToast({ title: 'Aria', body: 'one', chatKey: 'peerA', kind: 'message' })
    s.pushToast({ title: 'Aria', body: 'two', chatKey: 'peerA', kind: 'message' })
    s.pushToast({ title: 'Aria', body: 'three', chatKey: 'peerA', kind: 'message' })
    const toasts = useApp.getState().toasts
    expect(toasts).toHaveLength(1)
    expect(toasts[0].count).toBe(3)
    expect(toasts[0].body).toBe('three')
  })

  it('keeps different chats as separate entries and caps the stack', () => {
    const s = useApp.getState()
    for (const id of ['a', 'b', 'c', 'd', 'e']) {
      s.pushToast({ title: id, body: id, chatKey: id, kind: 'message' })
    }
    expect(useApp.getState().toasts.length).toBeLessThanOrEqual(4)
  })

  it('still dedupes identical chat-less toasts within the window', () => {
    const s = useApp.getState()
    s.pushToast({ title: 'Saved', body: 'ok', chatKey: null, kind: 'success' })
    s.pushToast({ title: 'Saved', body: 'ok', chatKey: null, kind: 'success' })
    expect(useApp.getState().toasts).toHaveLength(1)
  })
})
