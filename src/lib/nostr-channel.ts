// Persistent Nostr channel for presence + friend requests — independent of
// Trystero's peer discovery. Trystero's `send(data)` only reaches *locally
// discovered* peers, so when cross-network discovery fails (announce events
// don't cross), no hello/knock ever lands and both sides show each other
// offline. This channel publishes signed replaceable events (NIP-33,
// kind 30000) tagged `#r:<recipientUserId>` to a few durable relays. The
// recipient subscribes with no `since` and fetches the latest stored event
// on connect, plus live updates — so a hello arrives even if the peer's
// app was closed when it was sent, as long as both share one relay.
//
// Trust is unchanged: every payload carries the existing ed25519 `sig`
// verified by verifyHello(). The secp256k1 nostr key here only satisfies
// relays' event-signature requirement; it carries no identity weight.

import { schnorr, utils as secpUtils, hashes as secpHashes } from '@noble/secp256k1'
import { sha256 } from '@noble/hashes/sha2.js'
import { verifyHello } from './crypto'
import type { MsgEnvelope } from './p2p'
import { SIGNAL_RELAYS } from './relays'

secpHashes.sha256 = sha256

const KIND = 30000 // NIP-33 parameterized replaceable — relay stores only the latest per (pubkey, d-tag)
// DM fallback uses the same kind with per-message d-tags (rascal-dm:<id>):
// probed live — relays drop ephemeral kinds (21001) but store+forward 30000,
// which also gives offline delivery on subscribe.
// Same proven relay set Trystero signaling uses (relays.ts) — verified
// writable for kind-30000 events, and both sides subscribe to all of them,
// so a mailbox event needs only ONE of the 11 to land. (Was 3 relays;
// widening removes single-relay failure modes for networks where one of
// the three is blocked/slow.)
const RELAYS = SIGNAL_RELAYS
const KEY_STORAGE = 'rascals.nostr-key.v1'

const hex = (b: Uint8Array): string =>
  Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
const hexToBytes = (s: string): Uint8Array => {
  const out = new Uint8Array(s.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16)
  return out
}

interface NostrEvent {
  id: string
  pubkey: string
  created_at: number
  kind: number
  tags: string[][]
  content: string
  sig: string
}

export interface HelloPayload {
  v: number
  to: string
  userId: string
  name: string
  ts: number
  fv?: number
  sig: string
}

export interface NostrChannelCallbacks {
  onHello: (userId: string, displayName: string, ts?: number) => void
  onFriendRequest: (userId: string, displayName: string) => void
  onDmEnvelope?: (env: MsgEnvelope) => void
  onDmAck?: (ackId: string, fromUserId: string) => void
}

function getNostrKey(): { priv: string } {
  let priv = ''
  try {
    priv = localStorage.getItem(KEY_STORAGE) ?? ''
  } catch {
    // storage unavailable — generate an ephemeral one for this session
  }
  const isValid = (hexPriv: string): boolean => {
    if (!/^[0-9a-f]{64}$/i.test(hexPriv)) return false
    try {
      return secpUtils.isValidSecretKey(hexToBytes(hexPriv))
    } catch {
      return false
    }
  }
  if (!isValid(priv)) {
    // randomSecretKey() returns a 32-byte Uint8Array in noble v3 — hex-encode
    // it so we can persist + reuse the same nostr key across sessions.
    priv = hex(secpUtils.randomSecretKey() as Uint8Array)
    try {
      localStorage.setItem(KEY_STORAGE, priv)
    } catch {
      // best effort
    }
  }
  return { priv }
}

function canonical(evt: Omit<NostrEvent, 'id' | 'sig'>): string {
  return JSON.stringify([0, evt.pubkey, evt.created_at, evt.kind, evt.tags, evt.content])
}

async function signEvent(
  priv: string,
  kind: number,
  content: string,
  tags: string[][],
): Promise<NostrEvent> {
  const privBytes = hexToBytes(priv)
  const pubkey = hex(schnorr.getPublicKey(privBytes))
  const partial = { pubkey, created_at: Math.floor(Date.now() / 1000), kind, tags, content }
  const id = hex(await sha256(new TextEncoder().encode(canonical(partial))))
  const sig = hex(await schnorr.sign(hexToBytes(id), privBytes))
  return { ...partial, id, sig }
}

type Listener = (evt: NostrEvent) => void

// Minimal relay pool: one WebSocket per relay, auto-reconnect, fan-out EVENTs
// to all active subscriptions. Kept tiny on purpose — Trystero still owns the
// bulk transport; this only carries presence + friend-request beacons.
class RelayPool {
  private sockets = new Map<string, WebSocket>()
  private subs = new Map<string, { filter: object; listener: Listener }>()
  private subId = 0
  /** EVENT frames waiting for an open socket. publish() used to send only
   *  to sockets open at that instant and silently drop the rest — a frame
   *  published during a reconnect (or before first connect) vanished while
   *  the caller believed it sent. Queue + flush-on-open closes that hole;
   *  the chat layer's unacked-retry covers relays that reject outright. */
  private pending: string[] = []

  async connect(): Promise<void> {
    await Promise.allSettled(RELAYS.map((url) => this.open(url)))
  }

  private open(url: string): void {
    let ws: WebSocket
    try {
      ws = new WebSocket(url)
    } catch {
      return
    }
    this.sockets.set(url, ws)
    ws.onopen = () => {
      // (re)send all active subscriptions on (re)connect
      for (const [id, sub] of this.subs) {
        this.sendRaw(ws, JSON.stringify(['REQ', id, sub.filter]))
      }
      this.flushPending()
    }
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data)
        if (msg[0] === 'EVENT' && msg[2] && this.subs.has(msg[1])) {
          this.subs.get(msg[1])!.listener(msg[2] as NostrEvent)
        }
        // OK / NOTICE / EOSE frames are intentionally ignored: presence is
        // fire-and-forget, and the next heartbeat re-publishes anyway.
      } catch {
        // ignore malformed frames
      }
    }
    ws.onclose = () => {
      this.sockets.delete(url)
      window.setTimeout(() => this.open(url), 5000) // backoff reconnect
    }
    ws.onerror = () => {
      try {
        ws.close()
      } catch {
        // already closing
      }
    }
  }

  private sendRaw(ws: WebSocket, data: string): void {
    if (ws.readyState === WebSocket.OPEN) ws.send(data)
  }

  subscribe(filter: object, listener: Listener): () => void {
    const id = `sub${this.subId++}`
    this.subs.set(id, { filter, listener })
    for (const ws of this.sockets.values()) this.sendRaw(ws, JSON.stringify(['REQ', id, filter]))
    return () => {
      this.subs.delete(id)
      for (const ws of this.sockets.values()) this.sendRaw(ws, JSON.stringify(['CLOSE', id]))
    }
  }

  publish(evt: NostrEvent): void {
    this.pending.push(JSON.stringify(['EVENT', evt]))
    // Bound the queue: presence beacons re-publish anyway, and the chat
    // layer re-publishes unacked envelopes — drop-oldest is safe.
    if (this.pending.length > 300) this.pending = this.pending.slice(-300)
    this.flushPending()
  }

  /** Send every queued frame to each currently-open socket (same event id
   *  on many relays is harmless — receivers dedupe by id), then clear.
   *  No-op while every socket is down: frames stay queued for next open. */
  private flushPending(): void {
    if (this.pending.length === 0) return
    let delivered = false
    for (const ws of this.sockets.values()) {
      if (ws.readyState !== WebSocket.OPEN) continue
      for (const frame of this.pending) {
        try {
          ws.send(frame)
        } catch {
          // socket died mid-flush — other sockets this pass, or the chat
          // layer's unacked-retry, still deliver the frame
        }
      }
      delivered = true
    }
    if (delivered) this.pending = []
  }

  /** Per-relay socket states for diagnostics (same shape as Trystero's). */
  relayStates(): Array<{ url: string; state: string }> {
    return RELAYS.map((url) => {
      const rs = this.sockets.get(url)?.readyState
      return {
        url,
        state: rs === 1 ? 'connected' : rs === 0 ? 'connecting' : rs === 2 ? 'closing' : 'closed',
      }
    })
  }

  /** EVENT frames still waiting for an open socket (0 = all handed off). */
  pendingCount(): number {
    return this.pending.length
  }

  close(): void {
    for (const ws of this.sockets.values()) {
      try {
        ws.close()
      } catch {
        // already closed
      }
    }
    this.sockets.clear()
    this.subs.clear()
    this.pending = []
  }
}

export class NostrChannel {
  private pool = new RelayPool()
  private priv: string
  private myUserId: string
  private cb: NostrChannelCallbacks
  private seen = new Set<string>()
  private unsub: (() => void) | null = null

  constructor(myUserId: string, cb: NostrChannelCallbacks) {
    const k = getNostrKey()
    this.priv = k.priv
    this.myUserId = myUserId
    this.cb = cb
  }

  async start(): Promise<void> {
    await this.pool.connect()
    // Subscribe to events addressed to me (tagged #r = myUserId). No `since`:
    // relays return the latest stored replaceable event per sender plus live
    // updates, so a hello sent while we were offline is fetched on connect.
    this.unsub = this.pool.subscribe(
      { kinds: [KIND], ['#r']: [this.myUserId] },
      (evt) => this.handle(evt),
    )
  }

  /** Publish a sealed DM envelope via relays (DM channel fallback).
   *  Per-message d-tag: each message is its own replaceable slot, so
   *  relays store it until the recipient's next subscribe (offline-safe). */
  async publishDm(env: MsgEnvelope): Promise<void> {
    // No 'e' tag: relays validate it as a 64-hex event id and reject
    // events whose e-tag is a UUID (verified live against nos.lol).
    const evt = await signEvent(this.priv, KIND, JSON.stringify({ v: 1, env }), [
      ['d', `rascal-dm:${env.id}`],
      ['r', env.to],
    ])
    this.pool.publish(evt)
  }

  /** Publish a delivery ack via relays (DM channel fallback). */
  async publishDmAck(toUserId: string, ackId: string): Promise<void> {
    const evt = await signEvent(
      this.priv,
      KIND,
      JSON.stringify({ v: 1, to: toUserId, from: this.myUserId, ackId }),
      [
        ['d', `rascal-ack:${ackId}`],
        ['r', toUserId],
      ],
    )
    this.pool.publish(evt)
  }

  private async handle(evt: NostrEvent): Promise<void> {
    if (this.seen.has(evt.id)) return
    this.seen.add(evt.id)
    // cap the dedupe set so it can't grow forever
    if (this.seen.size > 500) this.seen = new Set([...this.seen].slice(-250))
    const dTag = evt.tags.find((t) => t[0] === 'd')?.[1] ?? ''
    const ageSec = Math.floor(Date.now() / 1000) - evt.created_at
    // DM/ack fallback events: stored per message, so a wider freshness
    // window applies (offline delivery on subscribe). Envelopes are
    // authenticated downstream by pairwise decryption; ack spoofing can
    // only fake a delivery tick.
    if (dTag.startsWith('rascal-dm:') || dTag.startsWith('rascal-ack:')) {
      if (ageSec > 7 * 86400 || ageSec < -600) return
      let p: { v?: number; env?: MsgEnvelope; to?: string; from?: string; ackId?: string }
      try {
        p = JSON.parse(evt.content)
      } catch {
        return
      }
      if (!p || p.v !== 1) return
      if (dTag.startsWith('rascal-dm:')) {
        const env = p.env
        if (!env || env.v !== 1 || env.to !== this.myUserId || env.from === this.myUserId) return
        this.cb.onDmEnvelope?.(env)
      } else {
        if (p.to !== this.myUserId || typeof p.ackId !== 'string' || !p.ackId) return
        if (typeof p.from !== 'string' || p.from === this.myUserId) return
        this.cb.onDmAck?.(p.ackId, p.from)
      }
      return
    }
    // Freshness gate: relays return the last STORED replaceable event per
    // sender on (re)subscribe — without this, a peer offline for hours would
    // replay their old beacon and light up as online. Live beacons arrive
    // every ~30 s. Bound is 5 min (matching the signed-ts gate below), not
    // 2 min: a sender whose clock runs a few minutes behind (dual-boot RTC
    // drift is endemic) must not have EVERY beacon dropped as a replay.
    // A replayed beacon ≤5 min old can ghost "online" for at most one
    // stale-sweep window (75 s for current peers) — bounded and harmless.
    if (ageSec > 300 || ageSec < -600) return // stale replay / clock far ahead
    let payload: HelloPayload
    try {
      payload = JSON.parse(evt.content)
    } catch {
      return
    }
    if (!payload || payload.v !== 1 || payload.to !== this.myUserId) return
    if (payload.userId === this.myUserId) return
    // Signed ts: reject payloads older than 5 min (generous clock-skew budget
    // for the sender) — the signature covers ts, so this cannot be forged.
    if (typeof payload.ts === 'number' && Date.now() - payload.ts > 300000) return
    const ok = await verifyHello(payload.userId, payload.name, payload.ts, payload.sig)
    if (!ok) return
    const d = evt.tags.find((t) => t[0] === 'd')?.[1] ?? ''
    if (d.startsWith('rascal-pres:')) {
      this.cb.onHello(payload.userId, payload.name, payload.ts)
    } else if (d.startsWith('rascal-freq:')) {
      this.cb.onFriendRequest(payload.userId, payload.name)
    }
  }

  /** Publish (or refresh) a presence beacon to a friend's channel. */
  async publishPresence(targetUserId: string, payload: HelloPayload): Promise<void> {
    const evt = await signEvent(this.priv, KIND, JSON.stringify(payload), [
      ['d', `rascal-pres:${targetUserId}`],
      ['r', targetUserId],
    ])
    this.pool.publish(evt)
  }

  /** Publish (or refresh) a friend-request beacon to a target's channel. */
  async publishFriendRequest(targetUserId: string, payload: HelloPayload): Promise<void> {
    const evt = await signEvent(this.priv, KIND, JSON.stringify(payload), [
      ['d', `rascal-freq:${targetUserId}`],
      ['r', targetUserId],
    ])
    this.pool.publish(evt)
  }

  /** Overwrite the friend-request beacon with an empty tombstone. */
  async removeFriendRequest(targetUserId: string): Promise<void> {
    const evt = await signEvent(this.priv, KIND, JSON.stringify({ removed: true }), [
      ['d', `rascal-freq:${targetUserId}`],
      ['r', targetUserId],
    ])
    this.pool.publish(evt)
  }

  /** Mailbox-pool relay states for diagnostics — proves the fallback
   *  transport's sockets independently of Trystero's signaling sockets. */
  relayStates(): Array<{ url: string; state: string }> {
    return this.pool.relayStates()
  }

  /** Frames queued awaiting an open relay socket (diagnostics). */
  pendingCount(): number {
    return this.pool.pendingCount()
  }

  stop(): void {
    this.unsub?.()
    this.pool.close()
  }
}
