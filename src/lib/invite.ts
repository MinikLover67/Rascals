// Invite codes: `rascal1:<userId>:<displayName>` (room hash added in Phase 1).
// Friend adds work by pasting / scanning this code — no usernames, no server.

export function encodeInvite(userId: string, displayName: string): string {
  return `rascal1:${userId}:${encodeURIComponent(displayName)}`
}

import { shapeDisplayName } from './format'

export function decodeInvite(
  code: string,
): { userId: string; displayName: string } | null {
  // People paste the invite out of chat/notes/URLs — "hey add me
  // rascal1:abc:name" or "https://x/#rascal1:abc:name". Find the token
  // anywhere in the input instead of demanding an exact full match.
  const m = /rascal1:([^:\s]+):([^\s]+|.+?)(?=\s|$|[#?&>])/.exec(code.trim())
  if (!m) return null
  try {
    // Shape the claimed name: invite codes are peer-controlled input.
    const displayName = shapeDisplayName(decodeURIComponent(m[2]))
    if (!displayName) return null
    return { userId: m[1], displayName }
  } catch {
    return null
  }
}
