import { useEffect, useState } from 'react'
import { loadPeerBlob } from '../lib/profile'
import { usePeerProfile } from './usePeerProfile'
import StyledName from './StyledName'

function initials(name: string): string {
  const clean = name.trim().replace(/\s+/g, ' ')
  if (!clean) return 'R'
  const words = clean.split(' ').filter(Boolean)
  if (words.length > 1) return `${words[0][0]}${words[1][0]}`.toUpperCase()
  return [...clean.replace(/[^A-Za-z0-9]/g, '')].slice(0, 2).join('').toUpperCase() || clean.slice(0, 1).toUpperCase()
}

// Avatar fallback matching FRONTEND-RASCALS.html `.av`: surface-dim initials
// for others, primary-dark initials for yourself.
export default function Avatar({
  url,
  name,
  size = 40,
  mine = false,
}: {
  url?: string | null
  name: string
  size?: number
  mine?: boolean
}) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold ${
        mine ? 'bg-rascal-accent text-white' : 'bg-rascal-el text-rascal-dim'
      }`}
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.375)) }}
      aria-hidden="true"
    >
      {url ? <img src={url} alt="" width={size} height={size} className="h-full w-full object-cover" /> : initials(name)}
    </span>
  )
}

/** Peer avatar from cache (falls back to initial). Pair with StyledName. */
export function PeerAvatar({ userId, name, size = 40 }: { userId: string; name: string; size?: number }) {
  const [state, setState] = useState<{ uid: string; url: string | null }>({ uid: userId, url: null })
  if (state.uid !== userId) setState({ uid: userId, url: null })
  useEffect(() => {
    if (state.url) return
    let live = true
    void loadPeerBlob(state.uid, 'avatar')
      .then(async (b) => {
        if (!live || !b) return
        setState({ uid: state.uid, url: URL.createObjectURL(b) })
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [state])
  return <Avatar url={state.url} name={name} size={size} />
}

/** Peer display name with their cached style (falls back to plain). */
export function PeerName({ userId, name, className }: { userId: string; name: string; className?: string }) {
  const peer = usePeerProfile(userId)
  return <StyledName name={name} styleId={peer?.nameStyle} className={className} />
}
