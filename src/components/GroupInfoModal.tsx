import { useState } from 'react'
import { getGroupChat } from '../lib/session'
import { useApp } from '../store/app'
import { shortUid } from '../lib/format'
import { PeerAvatar } from './Avatar'
import ProfileModal from './ProfileModal'

export default function GroupInfoModal({
  groupId,
  myId,
  managedBy,
  onClose,
}: {
  groupId: string
  myId: string
  /** When set, membership is managed by this server — hide add/remove/leave. */
  managedBy?: string
  onClose: () => void
}) {
  const group = useApp((s) => s.groups[groupId])
  const friends = useApp((s) => s.friends)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [profileUid, setProfileUid] = useState<string | null>(null)

  if (!group) return null
  const nameOf = (uid: string): string =>
    uid === myId ? 'You' : (friends.find((f) => f.userId === uid)?.displayName ?? shortUid(uid))
  const isAdmin = group.creator === myId
  const candidates = friends.filter((f) => !group.members.includes(f.userId))

  async function add(uid: string) {
    setBusy(true)
    setError(null)
    try {
      const err = await getGroupChat()?.addMember(groupId, uid)
      if (err) setError(err)
      else setAdding(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(uid: string) {
    if (!window.confirm(`Remove ${nameOf(uid)} from ${group.name}? They lose access to new messages.`))
      return
    setError(null)
    try {
      const err = await getGroupChat()?.removeMember(groupId, uid)
      if (err) setError(err)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove.')
    }
  }

  async function leave() {
    if (!window.confirm(`Leave ${group.name}?`)) return
    await getGroupChat()?.leaveGroup(groupId).catch(() => {})
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        className="card-pop w-full max-w-md rounded-2xl border border-rascal-line bg-rascal-panel p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">{group.name}</h2>
          <button onClick={onClose} className="rounded px-2 py-1 text-rascal-dim hover:text-rascal-text">
            Close
          </button>
        </div>
        <div className="mt-1 text-xs text-rascal-dim">
          {group.members.length} member{group.members.length === 1 ? '' : 's'} - end-to-end encrypted
          {managedBy && <span> - managed by {managedBy}</span>}
        </div>
        <div className="mt-3 max-h-56 space-y-1 overflow-y-auto scroll-thin">
          {group.members.map((uid) => (
            <div key={uid} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-rascal-el">
              <button
                type="button"
                onClick={() => setProfileUid(uid)}
                aria-label={`View ${nameOf(uid)} profile`}
                title="View profile"
                className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-start"
              >
                <PeerAvatar userId={uid} name={nameOf(uid)} size={28} />
                <span className="truncate text-sm">
                {nameOf(uid)}
                {uid === group.creator && (
                  <span className="ms-2 rounded bg-rascal-accent/25 px-1.5 py-0.5 text-[11px] text-rascal-accent-text">
                    admin
                  </span>
                )}
                </span>
              </button>
              {isAdmin && !managedBy && uid !== myId && (
                <button
                  onClick={() => void remove(uid)}
                  className="rounded px-1.5 text-xs text-rascal-dim hover:text-rascal-red"
                >
                  remove
                </button>
              )}
            </div>
          ))}
        </div>
        {isAdmin && !managedBy && (
          <div className="mt-3 border-t border-rascal-line pt-3">
            {!adding ? (
              <button
                onClick={() => setAdding(true)}
                disabled={candidates.length === 0}
                className="w-full rounded-md border border-dashed border-rascal-line px-3 py-1.5 text-sm text-rascal-dim hover:border-rascal-accent hover:text-rascal-text disabled:opacity-40"
              >
                {candidates.length === 0 ? 'All friends already here' : 'Add a friend'}
              </button>
            ) : (
              <div className="space-y-1">
                {candidates.map((f) => (
                  <div key={f.userId} className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-rascal-el">
                    <span className="flex-1 truncate text-sm">{f.displayName}</span>
                    <button
                      onClick={() => void add(f.userId)}
                      disabled={busy}
                      className="rounded-md bg-rascal-accent px-2 py-0.5 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      Add
                    </button>
                  </div>
                ))}
                <button onClick={() => setAdding(false)} className="text-xs text-rascal-dim hover:text-rascal-text">
                  cancel
                </button>
              </div>
            )}
          </div>
        )}
        {error && <p className="mt-3 text-xs text-rascal-red">{error}</p>}
        {profileUid && <ProfileModal userId={profileUid} onClose={() => setProfileUid(null)} />}
        {!managedBy && (
          <button
            onClick={() => void leave()}
            className="mt-4 w-full rounded-md bg-rascal-el px-3 py-2 text-sm text-rascal-red hover:bg-rascal-el"
          >
            Leave group
          </button>
        )}
      </div>
    </div>
  )
}
