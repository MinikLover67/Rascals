import { useState } from 'react'
import { Check, Copy, MoreHorizontal, Plus, Search, Settings, UserMinus, Users } from 'lucide-react'
import { encodeInvite } from '../lib/invite'
import { requestFriend, unfriend } from '../lib/session'
import { toastError } from '../lib/feedback'
import { resolveLocale, translate } from '../lib/i18n'
import ConfirmModal from './ConfirmModal'
import { useApp, unreadCount } from '../store/app'
import Avatar, { PeerAvatar, PeerName } from './Avatar'
import { ConnectionHealth } from './ConnectionHealth'
import GroupsPanel from './GroupsPanel'
import { useStoredImage } from './useStoredImage'
import CustomizeModal from './CustomizeModal'
import ProfileModal from './ProfileModal'
import SettingsModal from './SettingsModal'

/** Home sidebar in the prototype's shape: brand, Browse entry, the DM list,
 *  an invite row and the user panel. Friend requests and the full friends
 *  list live in the main Friends view (FriendsView.tsx). */
export default function FriendsPanel({ onNavigate, mobile = false }: { onNavigate?: () => void; mobile?: boolean }) {
  const identity = useApp((s) => s.identity)
  const friends = useApp((s) => s.friends)
  const selectedFriend = useApp((s) => s.selectedFriend)
  const selectedGroup = useApp((s) => s.selectedGroup)
  const selectFriend = useApp((s) => s.selectFriend)
  const selectGroup = useApp((s) => s.selectGroup)
  const selectServer = useApp((s) => s.selectServer)
  const messages = useApp((s) => s.messages)
  const lastRead = useApp((s) => s.lastRead)
  const profile = useApp((s) => s.profile)
  const hideConnectionInfo = useApp((s) => s.settings.hideConnectionInfo)
  const avatarUrl = useStoredImage('avatar', profile.avatar?.id ?? null)

  const [showCode, setShowCode] = useState(false)
  const [query, setQuery] = useState('')
  const [copied, setCopied] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [customizing, setCustomizing] = useState(false)
  const [peerProfileUid, setPeerProfileUid] = useState<string | null>(null)
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<{ userId: string; name: string } | null>(null)
  const lang = useApp((s) => s.settings.language)
  const l = resolveLocale(lang)

  if (!identity) return null
  const myCode = encodeInvite(identity.userId, identity.name)
  const ordered = [...friends].sort((a, b) => Number(b.online) - Number(a.online))
  const visibleFriends = ordered.filter((f) => !query.trim() || f.displayName.toLowerCase().includes(query.trim().toLowerCase()))

  function newChat() {
    selectServer(null)
    selectGroup(null)
    selectFriend(null)
    onNavigate?.()
    // FriendsView (the listener) may mount only after navigation on mobile.
    window.setTimeout(() => window.dispatchEvent(new CustomEvent('rascals:new-chat')), 0)
  }

  function doRemove() {
    if (!confirmRemove) return
    const { userId, name } = confirmRemove
    setConfirmRemove(null)
    setMenuFor(null)
    void unfriend(userId)
      .then(() => {
        useApp.getState().pushToast({
          title: translate(l, 'friends.removed'),
          body: translate(l, 'friends.removedBody'),
          chatKey: null,
          kind: 'info',
          actionLabel: translate(l, 'common.undo'),
          onAction: () => {
            void requestFriend(userId, name).catch(() => {})
          },
        })
      })
      .catch(() => toastError('Could not remove friend', 'Try again in a moment.'))
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(myCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard unavailable — the code stays selectable on screen.
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3 scroll-thin">
        <div className="px-2 pb-2">
          <button
            type="button"
            data-testid="new-chat-button"
            onClick={newChat}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-rascal-accent text-[13px] font-semibold text-white shadow-panel transition-colors hover:bg-rascal-primary hover:text-rascal-text"
          >
            <Plus size={16} strokeWidth={2} />
            New chat
          </button>
          <div className="relative mt-2">
            <Search size={16} strokeWidth={1.75} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-rascal-muted" aria-hidden="true" />
            <label className="sr-only" htmlFor="rascals-sidebar-search">Search conversations</label>
            <input
              id="rascals-sidebar-search"
              name="sidebarSearch"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              data-testid="sidebar-search"
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-lg border border-rascal-line bg-rascal-panel/80 py-1.5 ps-8 pe-3 text-[13px] outline-none transition-colors placeholder:text-rascal-muted focus:border-rascal-primary"
            />
          </div>
        </div>
        {!mobile && (
          <>
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.05em] text-rascal-muted">
              Browse
            </div>
            <button
              onClick={() => {
                selectFriend(null)
                onNavigate?.()
              }}
              className={`flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-sm transition-colors ${
                selectedFriend === null && !selectedGroup
                  ? 'bg-rascal-accent-soft font-medium text-rascal-accent-text'
                  : 'text-rascal-dim hover:bg-rascal-el hover:text-rascal-text'
              }`}
            >
              <Users size={16} strokeWidth={1.75} className="shrink-0 opacity-70" />
              Friends
            </button>
          </>
        )}

        <div className="px-2 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.05em] text-rascal-muted">
          Direct messages
        </div>
        {visibleFriends.length === 0 && (
          <p className="px-2 py-1.5 text-xs leading-relaxed text-rascal-muted">
            {query.trim() ? 'No matches.' : 'No friends yet. Add one from the Friends view.'}
          </p>
        )}
        {visibleFriends.map((f) => {
          const unread = unreadCount(messages[f.userId], lastRead[f.userId])
          const active = selectedFriend === f.userId
          return (
            <div
              key={f.userId}
              data-testid="dm-row"
              className={`group relative flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors max-sm:min-h-14 ${
                active
                  ? 'bg-rascal-accent-soft font-medium text-rascal-accent-text'
                  : 'text-rascal-dim hover:bg-rascal-el hover:text-rascal-text'
              }`}
            >
              <button
                type="button"
                onClick={() => setPeerProfileUid(f.userId)}
                aria-label={`View ${f.displayName} profile`}
                title={translate(l, 'friends.viewProfile')}
                className="relative shrink-0 rounded-full transition-shadow hover:shadow-[0_0_0_2px_var(--color-rascal-primary)]"
              >
                <PeerAvatar userId={f.userId} name={f.displayName} size={22} />
                <span
                  className={`absolute -bottom-px -end-px h-2 w-2 rounded-full border-[1.5px] border-rascal-panel ${
                    f.online ? 'bg-rascal-primary' : 'bg-rascal-muted'
                  }`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  selectFriend(f.userId)
                  onNavigate?.()
                }}
                className="min-w-0 flex-1 truncate text-start"
              >
                <PeerName userId={f.userId} name={f.displayName} />
              </button>
              {unread > 0 && (
                <span className="rounded-full bg-rascal-primary px-1.5 num text-[11px] font-semibold leading-[18px] text-rascal-text">
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
              <button
                type="button"
                onClick={() => setMenuFor(menuFor === f.userId ? null : f.userId)}
                aria-label={`More actions for ${f.displayName}`}
                title="More actions"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-rascal-muted transition-[background-color,color,opacity] hover:bg-rascal-panel hover:text-rascal-text opacity-60 group-hover:opacity-100 focus-visible:opacity-100 max-sm:opacity-100"
              >
                <MoreHorizontal size={15} />
              </button>
              {menuFor === f.userId && (
                <div className="card-pop absolute end-2 top-full z-30 mt-1 w-48 rounded-xl border border-rascal-line bg-rascal-panel p-1 shadow-panel" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[13px] text-rascal-text transition-colors hover:bg-rascal-el"
                    onClick={() => {
                      setMenuFor(null)
                      setPeerProfileUid(f.userId)
                    }}
                  >
                    <Users size={14} className="text-rascal-muted" />
                    {translate(l, 'friends.viewProfile')}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="dm-remove-friend"
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[13px] text-rascal-red transition-colors hover:bg-rascal-red/10"
                    onClick={() => {
                      setMenuFor(null)
                      setConfirmRemove({ userId: f.userId, name: f.displayName })
                    }}
                  >
                    <UserMinus size={14} />
                    {translate(l, 'common.remove')} {f.displayName}
                  </button>
                </div>
              )}
            </div>
          )
        })}

        <GroupsPanel onNavigate={onNavigate} query={query} />
      </div>

      {!mobile && !hideConnectionInfo && (
        <div className="shrink-0 border-t border-rascal-line pb-2 pt-2">
          <ConnectionHealth />
        </div>
      )}

      <div className={`${mobile ? 'hidden' : 'flex'} shrink-0 items-center gap-2 border-t border-rascal-line p-3`}>
        <button
          onClick={() => setShowCode((v) => !v)}
          data-testid="show-code"
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-start text-[12px] text-rascal-muted transition-colors hover:text-rascal-text"
        >
          <span data-testid="invite-code" className="min-w-0 flex-1 truncate font-mono">{showCode ? myCode : 'Invite code'}</span>
        </button>
        <button
          onClick={() => void copyCode()}
          data-testid="invite-copy"
          aria-label={copied ? 'Copied' : 'Copy invite code'}
          title={copied ? 'Copied' : 'Copy invite code'}
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-md transition-colors ${copied ? 'text-rascal-accent-text' : 'text-rascal-muted hover:bg-rascal-el hover:text-rascal-text'}`}
        >
          {copied ? <Check size={16} strokeWidth={2} /> : <Copy size={16} strokeWidth={1.75} />}
        </button>
      </div>

      <div className={`${mobile ? 'hidden' : 'flex'} shrink-0 items-center gap-2.5 border-t border-rascal-line bg-rascal-panel px-3 py-2.5`}>
        <button
          onClick={() => setProfileOpen(true)}
          data-testid="rail-profile"
          aria-label="My profile"
          className="relative shrink-0 rounded-full"
        >
          <Avatar url={avatarUrl} name={identity.name} size={32} mine />
          <span className="status-dot online" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold">{identity.name}</div>
          <div className="truncate text-[11px] text-rascal-muted">Online</div>
        </div>
        <button
          onClick={() => setSettingsOpen(true)}
          title="Settings (connection, devices, updates)"
          aria-label="Settings"
          className="grid h-8 w-8 place-items-center rounded-md text-rascal-muted transition-colors hover:bg-rascal-el hover:text-rascal-text"
        >
          <Settings size={16} strokeWidth={1.75} />
        </button>
      </div>

      {confirmRemove && (
        <ConfirmModal
          title={translate(l, 'friends.remove')}
          body={translate(l, 'friends.removeConfirm', { name: confirmRemove.name })}
          confirmLabel={translate(l, 'common.remove')}
          danger
          onConfirm={doRemove}
          onClose={() => setConfirmRemove(null)}
        />
      )}
      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      {profileOpen && (
        <ProfileModal
          userId={identity.userId}
          onClose={() => setProfileOpen(false)}
          onCustomize={() => {
            setProfileOpen(false)
            setCustomizing(true)
          }}
        />
      )}
      {peerProfileUid && <ProfileModal userId={peerProfileUid} onClose={() => setPeerProfileUid(null)} />}
      {customizing && <CustomizeModal onClose={() => setCustomizing(false)} />}
    </div>
  )
}
