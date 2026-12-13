import { useState } from 'react'
import { Hash, MoreHorizontal, Plus } from 'lucide-react'
import { getServerChat } from '../lib/session'
import { groupChatKey, unreadCount, useApp } from '../store/app'
import ServerSettingsModal from './ServerSettingsModal'

export default function ServerChannels({
  serverId,
  onNavigate,
}: {
  serverId: string
  onNavigate?: () => void
}) {
  const server = useApp((s) => s.servers[serverId])
  const identity = useApp((s) => s.identity)
  const selectedGroup = useApp((s) => s.selectedGroup)
  const selectGroup = useApp((s) => s.selectGroup)
  const messages = useApp((s) => s.messages)
  const lastRead = useApp((s) => s.lastRead)
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

  if (!server || !identity) return null
  const myRole = server.members[identity.userId]
  const canManage = myRole === 'owner' || myRole === 'admin'

  async function addChannel() {
    const clean = newName.trim()
    if (!clean) return
    setBusy(true)
    setError(null)
    try {
      const err = await getServerChat()?.addChannel(serverId, clean)
      if (err) setError(err)
      else {
        setNewName('')
        setAdding(false)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add channel.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-[52px] shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-rascal-line bg-rascal-panel px-4">
        <div className="min-w-0 flex-1 truncate text-sm font-semibold">{server.name}</div>
        <button
          onClick={() => setSettingsOpen(true)}
          title="Server settings"
          aria-label="Server settings"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-rascal-muted transition-colors hover:bg-rascal-el hover:text-rascal-text"
        >
          <MoreHorizontal size={16} strokeWidth={1.75} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3 scroll-thin">
        <div className="flex items-center justify-between px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.05em] text-rascal-muted">
          Text
          {canManage && (
            <button
              onClick={() => setAdding(true)}
              aria-label="Add channel"
              title="Add channel"
              className="grid h-5 w-5 place-items-center rounded-md text-rascal-muted transition-colors hover:bg-rascal-el hover:text-rascal-text"
            >
              <Plus size={13} strokeWidth={2} />
            </button>
          )}
        </div>
        {server.channels.map((c) => {
          const key = groupChatKey(c.id)
          const unread = unreadCount(messages[key], lastRead[key])
          const active = selectedGroup === c.id
          return (
            <button
              type="button"
              key={c.id}
              onClick={() => {
                selectGroup(c.id)
                onNavigate?.()
              }}
              title={c.topic || c.name}
              className={`flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-start text-sm transition-colors ${
                active
                  ? 'bg-rascal-accent-soft font-medium text-rascal-accent-text'
                  : 'text-rascal-dim hover:bg-rascal-el hover:text-rascal-text'
              }`}
            >
              <Hash size={16} strokeWidth={1.75} className="shrink-0 opacity-70" />
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              {unread > 0 && (
                <span className="ms-auto flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-rascal-primary px-1.5 text-[11px] font-semibold text-rascal-text">
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </button>
          )
        })}
        {canManage &&
          (adding ? (
            <div className="mt-1.5 rounded-md border border-rascal-line p-2">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void addChannel()
                  if (e.key === 'Escape') setAdding(false)
                }}
                placeholder="channel-name"
                autoFocus
                className="w-full rounded-md border border-rascal-line bg-rascal-bg px-2 py-1 text-sm outline-none focus:border-rascal-primary"
              />
              {error && <p className="mt-1 text-[11px] text-rascal-red">{error}</p>}
              <div className="mt-1.5 flex gap-1.5">
                <button
                  onClick={() => void addChannel()}
                  disabled={busy || !newName.trim()}
                  className="flex-1 rounded-md bg-rascal-accent px-2 py-1 text-xs font-semibold text-white disabled:opacity-40"
                >
                  Add
                </button>
                <button
                  onClick={() => setAdding(false)}
                  className="flex-1 rounded-md bg-rascal-el px-2 py-1 text-xs text-rascal-dim hover:text-rascal-text"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : null)}
      </div>
      {settingsOpen && (
        <ServerSettingsModal serverId={serverId} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  )
}
