import { useEffect, useMemo, useState } from 'react'
import { MessageSquare, Star, UserPlus, X } from 'lucide-react'
import { decodeInvite, encodeInvite } from '../lib/invite'
import { qrSvg } from '../lib/qr'
import { toastError, toastInfo, toastSuccess } from '../lib/feedback'
import { acceptRequest, requestFriend, unfriend } from '../lib/session'
import { unreadCount, useApp, type ChatMessage } from '../store/app'
import { PeerAvatar, PeerName } from './Avatar'
import LogoMark from './LogoMark'
import PingChip from './PingChip'
import ProfileModal from './ProfileModal'
import ConfirmModal from './ConfirmModal'
import { resolveLocale, translate } from '../lib/i18n'

const ACTIVITY_CLASSES = ['bg-rascal-el', 'bg-rascal-primary/35', 'bg-rascal-primary/60', 'bg-rascal-primary/85', 'bg-rascal-accent']

/** Qoder Sessions-style activity card, computed from real local message timestamps. */
function ActivityCard({ messages }: { messages: Record<string, ChatMessage[]> }) {
  const lang = useApp((s) => s.settings.language)
  const appLocale = resolveLocale(lang)
  const { cells, total } = useMemo(() => {
    const counts = new Map<string, number>()
    for (const chat of Object.values(messages)) {
      for (const m of chat) {
        const d = new Date(m.ts)
        const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
    const totalCount = [...counts.values()].reduce((a, b) => a + b, 0)
    const max = Math.max(1, ...counts.values())
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const out: Array<{ label: string; count: number; bucket: number }> = []
    for (let i = 83; i >= 0; i--) {
      const d = new Date(today)
      d.setDate(today.getDate() - i)
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
      const count = counts.get(key) ?? 0
      const bucket = count === 0 ? 0 : count <= Math.max(1, max * 0.25) ? 1 : count <= max * 0.5 ? 2 : count <= max * 0.75 ? 3 : 4
      out.push({
        label: d.toLocaleDateString(appLocale || undefined, { month: 'short', day: 'numeric' }),
        count,
        bucket,
      })
    }
    return { cells: out, total: totalCount }
  }, [messages, appLocale])

  return (
    <div data-testid="activity-card" className="mt-4 w-full max-w-[560px] rounded-2xl border border-rascal-line bg-rascal-panel p-4 shadow-panel">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-[13px] font-semibold">Activity</h3>
        <span className="num text-[11px] text-rascal-muted">{total} message{total === 1 ? '' : 's'}</span>
      </div>
      <div className="flex flex-wrap gap-[3px]" aria-label={`Message activity, ${total} messages in the last 12 weeks`}>
        {cells.map((cell, i) => (
          <span
            key={i}
            data-testid="activity-cell"
            title={`${cell.label}: ${cell.count} message${cell.count === 1 ? '' : 's'}`}
            className={`h-2.5 w-2.5 rounded-[2px] ${ACTIVITY_CLASSES[cell.bucket]}`}
          />
        ))}
      </div>
      <p className="mt-3 text-[11px] text-rascal-muted">Last 12 weeks · counts update as messages arrive</p>
    </div>
  )
}

/** The Friends screen: tabs with counts and a real row per friend or request.
 *  Shown in the main pane when nothing else is selected. Everything here was
 *  reachable before the redesign; the prototype shape just gives it a home. */
export default function FriendsView() {
  const friends = useApp((s) => s.friends)
  const requests = useApp((s) => s.requests)
  const recent = useApp((s) => s.recent)
  const messages = useApp((s) => s.messages)
  const lastRead = useApp((s) => s.lastRead)
  const favorites = useApp((s) => s.favorites)
  const identity = useApp((s) => s.identity)
  const toggleFavorite = useApp((s) => s.toggleFavorite)
  const dropRecent = useApp((s) => s.dropRecent)
  const removeRequest = useApp((s) => s.removeRequest)
  const selectFriend = useApp((s) => s.selectFriend)

  const [tab, setTab] = useState<'online' | 'all' | 'pending'>('online')
  const [adding, setAdding] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [profileUid, setProfileUid] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [showQr, setShowQr] = useState(false)
  const [qr, setQr] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<{ userId: string; name: string } | null>(null)
  const lang = useApp((s) => s.settings.language)
  const l = resolveLocale(lang)

  // Sidebar "New chat" pill: open the add-friend input and focus it.
  useEffect(() => {
    const openAdd = () => {
      setAdding(true)
      window.setTimeout(() => {
        document.querySelector<HTMLInputElement>('[data-testid="friends-add-input"]')?.focus()
      }, 0)
    }
    window.addEventListener('rascals:new-chat', openAdd)
    return () => window.removeEventListener('rascals:new-chat', openAdd)
  }, [])

  // QR of your own invite code, rendered on demand (only while shown).
  useEffect(() => {
    if (!showQr || !identity) return
    let live = true
    void qrSvg(encodeInvite(identity.userId, identity.name))
      .then((svg) => {
        if (live) setQr(svg)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [showQr, identity])

  const online = useMemo(() => friends.filter((f) => f.online), [friends])
  const incoming = requests.filter((r) => r.direction === 'in')
  const outgoing = requests.filter((r) => r.direction === 'out')
  const list = useMemo(() => {
    const rank = (f: (typeof friends)[number]) =>
      (favorites[f.userId] !== undefined ? 2 : 0) + (f.online ? 1 : 0)
    return [...friends].sort((a, b) => Number(b.online) - Number(a.online) || rank(b) - rank(a))
  }, [friends, favorites])

  async function addFriend() {
    const parsed = decodeInvite(code.trim())
    if (!parsed) {
      setError(translate(l, 'friends.badInvite'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      await requestFriend(parsed.userId, parsed.displayName)
      toastSuccess('Request sent', `${parsed.displayName} will show up in Pending until they accept.`)
      setCode('')
      setAdding(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the request.')
    } finally {
      setBusy(false)
    }
  }

  async function copyInvite() {
    if (!identity) return
    try {
      await navigator.clipboard.writeText(encodeInvite(identity.userId, identity.name))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Clipboard unavailable. Your invite code is in the sidebar.')
    }
  }

  function remove(userId: string, name: string) {
    setConfirmRemove({ userId, name })
  }

  function doRemove() {
    if (!confirmRemove) return
    const { userId, name } = confirmRemove
    setConfirmRemove(null)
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
      .catch(() => toastError(translate(l, 'friends.removeFailed'), 'Try again in a moment.'))
  }

  const tabCls = (active: boolean) =>
    `flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
      active
        ? 'bg-rascal-accent-soft text-rascal-accent-text'
        : 'text-rascal-muted hover:bg-rascal-el hover:text-rascal-text'
    }`
  const countCls = 'rounded-full bg-rascal-el px-1.5 py-px text-[11px] text-rascal-muted'
  const actionCls =
    'grid h-8 w-8 shrink-0 place-items-center rounded-md text-rascal-muted transition-colors hover:bg-rascal-el hover:text-rascal-text'

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-rascal-chat">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b border-rascal-line bg-rascal-panel px-4">
        <h1 className="min-w-0 flex-1 truncate text-[15px] font-semibold">Friends</h1>
        <button
          onClick={() => setAdding((v) => !v)}
          aria-label={translate(l, 'friends.addFriend')}
          title={translate(l, 'friends.addFriend')}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-rascal-accent px-3 py-1.5 text-xs font-semibold text-white shadow-panel transition-[background-color,color,transform] duration-150 hover:bg-rascal-primary hover:text-rascal-text active:scale-[0.97]"
        >
          {adding ? <X size={14} strokeWidth={1.75} /> : <UserPlus size={14} strokeWidth={1.75} />}
          <span className="hidden sm:inline">{translate(l, 'friends.addFriend')}</span>
        </button>
      </header>

      {adding && (
        <div className="border-b border-rascal-line bg-rascal-panel px-4 py-3">
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void addFriend()}
              placeholder={translate(l, 'friends.pasteInvite')}
              data-testid="friends-add-input"
              className="min-w-0 flex-1 rounded-md border border-rascal-line bg-rascal-bg px-3 py-2 font-mono text-xs outline-none transition-colors focus:border-rascal-primary"
            />
            <button
              onClick={() => void addFriend()}
              disabled={busy || !code.trim()}
              data-testid="friends-add-button"
              className="shrink-0 rounded-md bg-rascal-accent px-3 py-2 text-xs font-semibold text-white transition-colors hover:brightness-110 disabled:opacity-40"
            >
              {busy ? 'Sending' : 'Send'}
            </button>
          </div>
          {error && <p className="mt-2 text-xs text-rascal-red">{error}</p>}
          {identity && (
            <div className="mt-3 rounded-lg border border-rascal-line bg-rascal-bg p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-rascal-muted">
                  {translate(l, 'friends.yourCode')}
                </span>
                <code
                  data-testid="my-invite-code"
                  className="min-w-0 flex-1 truncate font-mono text-[11px] text-rascal-text"
                  title={encodeInvite(identity.userId, identity.name)}
                >
                  {encodeInvite(identity.userId, identity.name)}
                </code>
                <button
                  onClick={() => void copyInvite()}
                  data-testid="add-panel-copy-code"
                  className="shrink-0 rounded-md border border-rascal-line bg-rascal-panel px-2.5 py-1 text-[11px] font-semibold text-rascal-text transition-colors hover:bg-rascal-el"
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  onClick={() => setShowQr((v) => !v)}
                  data-testid="add-panel-qr-toggle"
                  className="shrink-0 rounded-md border border-rascal-line bg-rascal-panel px-2.5 py-1 text-[11px] font-semibold text-rascal-text transition-colors hover:bg-rascal-el"
                >
                  {showQr ? 'Hide QR' : 'Show QR'}
                </button>
              </div>
              {showQr && (
                <div
                  className="card-pop mt-3 flex justify-center rounded-lg bg-white p-3"
                  data-testid="add-panel-qr"
                  aria-live="polite"
                >
                  {qr ? (
                    <div className="h-40 w-40 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
                  ) : (
                    <span className="p-6 text-[11px] text-rascal-muted">…</span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 scroll-thin">
        <div className="mb-2 flex flex-wrap gap-1 border-b border-rascal-line pb-3">
          <button className={tabCls(tab === 'online')} onClick={() => setTab('online')}>
            Online <span className={countCls}>{online.length}</span>
          </button>
          <button className={tabCls(tab === 'all')} onClick={() => setTab('all')}>
            All <span className={countCls}>{friends.length}</span>
          </button>
          <button className={tabCls(tab === 'pending')} onClick={() => setTab('pending')}>
            Pending <span className={countCls}>{incoming.length + outgoing.length}</span>
          </button>
        </div>

        {tab === 'pending' ? (
          <div className="flex flex-col">
            {incoming.length === 0 && outgoing.length === 0 && (
              <p className="py-12 text-center text-[13px] text-rascal-muted">No pending requests.</p>
            )}
            {incoming.map((r) => (
              <div key={r.userId} data-testid="request-in" className="group flex items-center gap-3 rounded-[10px] px-3 py-2.5 transition-colors hover:bg-rascal-panel max-sm:min-h-11">
                <PeerAvatar userId={r.userId} name={r.displayName} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium"><PeerName userId={r.userId} name={r.displayName} /></div>
                  <div className="text-xs text-rascal-muted">Incoming friend request</div>
                </div>
                <button onClick={() => void acceptRequest(r.userId, r.displayName).then(() => toastSuccess('Friend added', r.displayName)).catch(() => toastError('Could not add friend', 'Try again in a moment.'))} data-testid="accept-request" className="shrink-0 rounded-md bg-rascal-accent-soft px-3 py-1 text-xs font-semibold text-rascal-accent-text transition-colors hover:brightness-95">Accept</button>
                <button onClick={() => { removeRequest(r.userId); toastInfo('Request ignored', r.displayName) }} className="shrink-0 rounded-md bg-rascal-el px-3 py-1 text-xs font-semibold text-rascal-muted transition-colors hover:text-rascal-text">Ignore</button>
              </div>
            ))}
            {outgoing.map((r) => (
              <div key={r.userId} data-testid="request-out" className="group flex items-center gap-3 rounded-[10px] px-3 py-2.5 transition-colors hover:bg-rascal-panel max-sm:min-h-11">
                <PeerAvatar userId={r.userId} name={r.displayName} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium"><PeerName userId={r.userId} name={r.displayName} /></div>
                  <div className="text-xs text-rascal-amber">Waiting for them. Retries automatically.</div>
                </div>
                <button onClick={() => void requestFriend(r.userId, r.displayName).then(() => toastSuccess('Request sent', `${r.displayName} will show up in Pending until they accept.`)).catch(() => toastError('Could not send the request.', 'Try again in a moment.'))} className="shrink-0 rounded-md bg-rascal-el px-3 py-1 text-xs font-semibold text-rascal-muted transition-colors hover:text-rascal-text">Knock again</button>
              </div>
            ))}
          </div>
        ) : list.length === 0 ? (
          <div className="flex min-h-full flex-col items-center justify-center py-12">
            <div data-testid="friends-prompt-card" className="w-full max-w-[560px] rounded-2xl border border-rascal-line bg-rascal-panel p-6 shadow-panel">
              <LogoMark size={56} className="mx-auto" />
              <h2 className="mt-4 text-center text-lg font-semibold tracking-tight">Start a conversation</h2>
              <p className="mt-1 text-center text-[13px] leading-relaxed text-rascal-muted">
                {tab === 'online' ? 'No one is online right now.' : 'Paste a friend’s invite code. No account, no phone number, no server in between.'}
              </p>
              {friends.length === 0 && (
                <>
                  <div className="mt-5 flex items-center gap-2 rounded-[16px] border border-rascal-line bg-rascal-bg py-1.5 ps-4 pe-1.5 shadow-panel transition-[border-color,box-shadow] duration-200 focus-within:border-rascal-primary focus-within:shadow-[0_0_0_3px_var(--color-rascal-accent-soft)]">
                    <UserPlus size={16} strokeWidth={1.75} className="shrink-0 text-rascal-muted" aria-hidden="true" />
                    <label className="sr-only" htmlFor="rascals-prompt-code">Friend invite code</label>
                    <input
                      id="rascals-prompt-code"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && void addFriend()}
                      placeholder={translate(l, 'friends.pasteInvite')}
                      data-testid="friends-prompt-input"
                      autoComplete="off"
                      spellCheck={false}
                      type="text"
                      className="min-w-0 flex-1 bg-transparent py-1.5 font-mono text-xs text-rascal-text outline-none placeholder:text-rascal-muted"
                    />
                    <button
                      onClick={() => void addFriend()}
                      disabled={busy || !code.trim()}
                      data-testid="friends-prompt-button"
                      className="shrink-0 rounded-lg bg-rascal-accent px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rascal-primary hover:text-rascal-text disabled:opacity-40"
                    >
                      {busy ? 'Sending' : 'Send'}
                    </button>
                  </div>
                  {!adding && error && <p className="mt-2 text-xs text-rascal-red">{error}</p>}
                  <div className="mt-4 text-center">
                    <button onClick={() => void copyInvite()} data-testid="empty-show-code" className="rounded-lg border border-rascal-line bg-rascal-panel px-4 py-2 text-xs font-semibold text-rascal-text transition-colors hover:bg-rascal-el">
                      {copied ? 'Copied' : 'Copy my invite code'}
                    </button>
                  </div>
                </>
              )}
            </div>
            <ActivityCard messages={messages} />
          </div>
        ) : (
          <div className="flex flex-col">
            {list.map((f) => {
              const unread = unreadCount(messages[f.userId], lastRead[f.userId])
              const fav = favorites[f.userId] !== undefined
              return (
                <div key={f.userId} data-testid="friend-row" className="group flex items-center gap-3 rounded-[10px] px-3 py-2.5 transition-colors hover:bg-rascal-panel max-sm:min-h-11">
                  <button onClick={() => setProfileUid(f.userId)} aria-label={`View ${f.displayName} profile`} title="View profile" className="relative shrink-0 rounded-full transition-shadow duration-150 hover:shadow-[0_0_0_2px_var(--color-rascal-primary)] focus-visible:shadow-[0_0_0_2px_var(--color-rascal-primary)]">
                    <PeerAvatar userId={f.userId} name={f.displayName} size={32} />
                    <span className={`absolute -bottom-0.5 -end-0.5 h-2.5 w-2.5 rounded-full border-2 border-rascal-chat ${f.online ? 'bg-rascal-primary' : 'bg-rascal-muted'}`} />
                  </button>
                  <div className="min-w-0 flex-1" onClick={() => selectFriend(f.userId)}>
                    <div className="flex cursor-pointer items-center gap-2 truncate text-sm font-medium">
                      <PeerName userId={f.userId} name={f.displayName} />
                      {f.online && <PingChip friendId={f.userId} />}
                    </div>
                    <div className="text-xs text-rascal-muted">{f.online ? 'Online' : 'Offline'}</div>
                  </div>
                  {unread > 0 && <span className="rounded-full bg-rascal-primary px-1.5 num text-[11px] font-semibold leading-[18px] text-rascal-text">{unread > 99 ? '99+' : unread}</span>}
                  <button onClick={() => toggleFavorite(f.userId)} aria-label={fav ? 'Unfavorite' : 'Favorite'} title={fav ? 'Unfavorite' : 'Favorite (pin to top)'} className={`grid h-8 w-8 shrink-0 place-items-center rounded-md opacity-100 transition-opacity hover:bg-rascal-el group-focus-within:opacity-100 group-hover:opacity-100 sm:opacity-60 ${fav ? 'text-rascal-amber sm:opacity-100' : 'text-rascal-muted'}`}>
                    <Star size={15} fill={fav ? 'currentColor' : 'none'} strokeWidth={1.75} />
                  </button>
                  <button onClick={() => remove(f.userId, f.displayName)} aria-label={translate(l, 'friends.remove')} title={translate(l, 'friends.remove')} data-testid="remove-friend" className={`${actionCls} opacity-100 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 sm:opacity-60 hover:!bg-rascal-red/10 hover:!text-rascal-red`}>
                    <X size={16} strokeWidth={1.75} />
                  </button>
                  <button onClick={() => selectFriend(f.userId)} aria-label={`Message ${f.displayName}`} className={actionCls}>
                    <MessageSquare size={16} strokeWidth={1.75} />
                  </button>
                </div>
              )
            })}
          </div>
        )}

        {tab !== 'pending' && recent.length > 0 && (
          <div className="mt-6 border-t border-rascal-line pt-4">
            <p className="mb-2 text-xs text-rascal-muted">Recently removed</p>
            {recent.map((r) => (
              <div key={r.userId} data-testid="recent-row" className="flex items-center gap-3 rounded-[10px] px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-rascal-dim">{r.displayName}</div>
                </div>
                <button onClick={() => void requestFriend(r.userId, r.displayName).catch(() => {})} data-testid="readd-friend" className="flex shrink-0 items-center gap-1 rounded-md bg-rascal-accent-soft px-2 py-1 text-[11px] font-semibold text-rascal-accent-text">
                  <UserPlus size={12} strokeWidth={1.75} /> Re-add
                </button>
                <button onClick={() => dropRecent(r.userId)} aria-label="Forget" title="Forget" className={actionCls}>
                  <X size={14} strokeWidth={1.75} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {confirmRemove && (
        <ConfirmModal
          title={translate(l, 'friends.remove')}
          body={translate(l, 'friends.removeConfirm', {
            name: [...confirmRemove.name].length > 30 ? `${[...confirmRemove.name].slice(0, 30).join('')}…` : confirmRemove.name,
          })}
          confirmLabel={translate(l, 'common.remove')}
          danger
          onConfirm={doRemove}
          onClose={() => setConfirmRemove(null)}
        />
      )}

      {profileUid && (
        <ProfileModal
          userId={profileUid}
          onClose={() => setProfileUid(null)}
          onCustomize={profileUid === identity?.userId ? () => setProfileUid(null) : undefined}
        />
      )}
    </div>
  )
}
