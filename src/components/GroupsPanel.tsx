import { useState } from 'react'
import { Plus } from 'lucide-react'
import { groupChatKey, unreadCount, useApp } from '../store/app'
import NewGroupModal from './NewGroupModal'

/** Groups section of the home sidebar, in the prototype's channel rows. */
export default function GroupsPanel({ onNavigate, query = '' }: { onNavigate?: () => void; query?: string }) {
  const groups = useApp((s) => s.groups)
  const selectedGroup = useApp((s) => s.selectedGroup)
  const selectGroup = useApp((s) => s.selectGroup)
  const messages = useApp((s) => s.messages)
  const lastRead = useApp((s) => s.lastRead)
  const [creating, setCreating] = useState(false)

  const term = query.trim().toLowerCase()
  const list = Object.values(groups)
    .filter((g) => !term || g.name.toLowerCase().includes(term))
    .sort((a, b) => b.createdAt - a.createdAt)

  return (
    <div>
      <div className="group flex items-center justify-between px-2 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.05em] text-rascal-muted">
        Groups
        <button
          onClick={() => setCreating(true)}
          title="Start an encrypted group"
          aria-label="Create group"
          className="grid h-5 w-5 place-items-center rounded-md text-rascal-muted opacity-60 transition-opacity hover:bg-rascal-el hover:text-rascal-text focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100"
        >
          <Plus size={13} strokeWidth={2} />
        </button>
      </div>
      <div className="px-2">
        {list.map((g) => {
          const key = groupChatKey(g.id)
          const unread = unreadCount(messages[key], lastRead[key])
          const active = selectedGroup === g.id
          return (
            <button
              key={g.id}
              onClick={() => {
                selectGroup(g.id)
                onNavigate?.()
              }}
              className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors max-sm:min-h-11 ${
                active
                  ? 'bg-rascal-accent-soft font-medium text-rascal-accent-text'
                  : 'text-rascal-dim hover:bg-rascal-el hover:text-rascal-text'
              }`}
            >
              <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-rascal-el text-[9px] font-semibold text-rascal-dim">
                {g.name.slice(0, 2).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 truncate text-start">{g.name}</span>
              {unread > 0 ? (
                <span className="rounded-full bg-rascal-primary px-1.5 num text-[11px] font-semibold leading-[18px] text-rascal-text">
                  {unread > 99 ? '99+' : unread}
                </span>
              ) : (
                <span className="text-[11px] text-rascal-muted">{g.members.length}</span>
              )}
            </button>
          )
        })}
      </div>
      {creating && (
        <NewGroupModal
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false)
            selectGroup(id)
          }}
        />
      )}
    </div>
  )
}
