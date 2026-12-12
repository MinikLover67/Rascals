// Relay fallback mailbox for DM envelopes.
//
// Trystero (WebRTC) is the primary transport, but a peer can be perfectly
// "present" via signaling/Nostr while the data channel is wedged (ICE
// never completes — strict NAT, dead TURN, sleep/wake). Messages then sat
// queued forever even though both apps were online. The mailbox publishes
// the SAME sealed envelope as an ephemeral Nostr event; the receiver
// decrypts + ingests it through the normal path (decrypt failure = drop),
// and acks travel back the same way. Wired by session once the persistent
// Nostr channel exists; null when no session is running.
import type { MsgEnvelope } from './p2p'

export interface DmMailbox {
  publishDm: (env: MsgEnvelope) => Promise<void>
  publishAck: (toUserId: string, ackId: string) => Promise<void>
}

let impl: DmMailbox | null = null

export function setDmMailbox(m: DmMailbox | null): void {
  impl = m
}

export function getDmMailbox(): DmMailbox | null {
  return impl
}
