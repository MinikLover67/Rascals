import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent as ReactClipboardEvent } from 'react'
import { Check, ChevronLeft, Copy, Lock, Paperclip, Pencil, Phone, Pin, PinOff, Reply, Search, Send, Settings, SmilePlus, Trash2, Users, X } from 'lucide-react'
import AttachmentCard from './AttachmentCard'
import ProfileModal from './ProfileModal'
import Avatar, { PeerAvatar } from './Avatar'
import GifPicker from './GifPicker'
import GroupInfoModal from './GroupInfoModal'
import SettingsModal from './SettingsModal'
import VoiceButton from './VoiceButton'
import VoiceParticipants from './VoiceParticipants'
import YouTubeCard from './YouTubeCard'
import { QUICK_REACTIONS } from '../lib/emoji'
import { toastError } from '../lib/feedback'
import { chatFor, isGroupChat } from '../lib/chatapi'
import { playSound } from '../lib/sound'
import { getVoice } from '../lib/session'
import { renderMarkdown } from '../lib/md'
import { extractYouTubeId } from '../lib/youtube'
import { markReadNow, useApp, EMPTY_MESSAGES, EMPTY_PINS, type ChatMessage } from '../store/app'
import { shortUid, fmtBytes, fmtDayLocale, fmtTimeLocale } from '../lib/format'
import { MAX_FILE_BYTES } from '../lib/chat'
import { onDropFiles } from '../lib/dropfiles'
import { collectPastedFiles, dedupeImageDupes } from '../lib/clipboard'
import { onMessageLinkClick } from '../lib/links'
import { resolveLocale, translate } from '../lib/i18n'
import { ensureNotifyPermission } from '../lib/notify'
import ConfirmModal from './ConfirmModal'

function fmtTime(ts: number, locale: string): string {
  return fmtTimeLocale(ts, locale)
}

function fmtDay(ts: number, locale: string): string {
  return fmtDayLocale(ts, locale)
}

/** Scroll a message into view (reply quotes jump to the original). */
function jumpToMsg(id: string): void {
  try {
    document.getElementById(`msg-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  } catch {
    // element gone (filtered view) — nothing to jump to
  }
}

// Grouping window: consecutive same-author messages within 5 minutes share
// one block (name + time shown once), Discord-style.
const GROUP_WINDOW_MS = 5 * 60 * 1000

function CheckSvg({ double }: { double?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
      {double && <polyline points="15 6 9 12" opacity="0.4" />}
    </svg>
  )
}

function Ticks({ m }: { m: ChatMessage }) {
  if (!m.mine) return null
  if (m.status === 'queued')
    return <span className="inline-block h-2 w-2 rounded-full border border-current opacity-60" title="queued - will send when they are online" />
  if (m.status === 'sent')
    return (
      <span className="ms-1.5 inline-flex align-[-2px] text-white/70" title="sent">
        <CheckSvg />
      </span>
    )
  return (
    <span className="ms-1.5 inline-flex align-[-2px] text-white" title="delivered">
      <CheckSvg double />
    </span>
  )
}

function ReactionChips({
  chatKey,
  msgId,
  myId,
}: {
  chatKey: string
  msgId: string
  myId: string
}) {
  const entry = useApp((s) => s.reactions[chatKey]?.[msgId])
  const groups = useMemo(() => {
    const map = new Map<string, string[]>()
    if (!entry) return map
    for (const [uid, emoji] of Object.entries(entry)) {
      if (!emoji) continue
      const arr = map.get(emoji) ?? []
      arr.push(uid)
      map.set(emoji, arr)
    }
    return map
  }, [entry])
  if (groups.size === 0) return null
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {[...groups.entries()].map(([emoji, uids]) => {
        const mine = uids.includes(myId)
        return (
          <button
            key={emoji}
            onClick={() => {
              void chatFor(chatKey).sendReaction(chatKey, msgId, emoji).catch(() => {})
            }}
            title={mine ? 'remove your reaction' : 'toggle your reaction'}
            className={`rounded-full border px-1.5 py-0.5 text-xs leading-5 ${
              mine ? 'border-rascal-accent bg-rascal-accent/25' : 'border-rascal-line bg-black/20'
            }`}
          >
            {emoji} {uids.length}
          </button>
        )
      })}
    </div>
  )
}

function Bubble({
  m,
  chatKey,
  myId,
  myName,
  senderName,
  senderOnline,
  replyTarget,
  replyName,
  pinned,
  onReply,
  onEdit,
  onDelete,
  onProfile,
}: {
  m: ChatMessage
  chatKey: string
  myId: string
  myName: string
  senderName: string
  senderOnline: boolean
  replyTarget: ChatMessage | undefined
  replyName?: string
  pinned: boolean
  onReply: (m: ChatMessage) => void
  onEdit: (m: ChatMessage) => void
  onDelete: (m: ChatMessage) => void
  onProfile: (uid: string) => void
}) {
  const [picking, setPicking] = useState(false)
  const lang = useApp((s) => s.settings.language)
  const appLocale = resolveLocale(lang)
  const [copied, setCopied] = useState(false)
  const [codeCopied, setCodeCopied] = useState(false)
  const copyTimer = useRef<number | null>(null)
  function handleContentClick(e: React.MouseEvent<HTMLDivElement>) {
    const copyBtn = (e.target as HTMLElement).closest<HTMLElement>('[data-copy-code]')
    if (copyBtn) {
      e.preventDefault()
      e.stopPropagation()
      try {
        void navigator.clipboard?.writeText(decodeURIComponent(copyBtn.getAttribute('data-copy-code') ?? ''))
      } catch { /* clipboard unavailable — code stays selectable */ }
      setCodeCopied(true)
      window.setTimeout(() => setCodeCopied(false), 3000)
      return
    }
    onMessageLinkClick(e)
  }
  const ytId = m.deleted || m.file ? null : extractYouTubeId(m.body)

  async function copyMessage() {
    const text = m.body || m.file?.name || ''
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // Clipboard API blocked: legacy execCommand fallback.
      try {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      } catch {
        return
      }
    }
    setCopied(true)
    if (copyTimer.current) window.clearTimeout(copyTimer.current)
    copyTimer.current = window.setTimeout(() => setCopied(false), 1500)
  }

  if (m.sys) {
    return (
      <div className="flex justify-center">
        <div className="flex items-center gap-3 rounded-[10px] border border-rascal-primary bg-rascal-panel px-4 py-3 text-[13px] text-rascal-text">
          <span>{m.body}</span>
          <span className="text-[11px] text-rascal-muted">{fmtTime(m.ts, appLocale)}</span>
        </div>
      </div>
    )
  }
  if (m.deleted) {
    return (
      <div className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
        <div className="rounded-[14px] border border-rascal-line bg-rascal-panel px-[14px] py-[10px] text-[13px] text-rascal-muted">
          {translate(appLocale, 'msgs.deleted')}
        </div>
      </div>
    )
  }
  return (
    <div id={`msg-${m.id}`} className={`msg-in group flex max-w-[68%] gap-3 scroll-mt-4 ${m.mine ? 'ms-auto flex-row-reverse' : ''}`}>
      <button
        type="button"
        onClick={() => onProfile(m.mine ? myId : (m.sender ?? m.friendId))}
        aria-label={`View ${senderName} profile`}
        title="View profile"
        className="relative shrink-0 self-start rounded-full transition-shadow duration-150 hover:shadow-[0_0_0_2px_var(--color-rascal-primary)] focus-visible:shadow-[0_0_0_2px_var(--color-rascal-primary)]"
      >
        {m.mine ? (
          <Avatar name={myName} size={32} mine />
        ) : (
          <PeerAvatar userId={m.sender ?? m.friendId} name={senderName} size={32} />
        )}
        <span className={`status-dot ${senderOnline ? 'online' : 'offline'}`} aria-hidden="true" />
      </button>
      <div className={`flex min-w-0 flex-col gap-1 ${m.mine ? 'items-end' : ''}`}>
        <div className={`flex items-baseline gap-2 px-0.5 ${m.mine ? 'flex-row-reverse' : ''}`}>
          <button
            type="button"
            onClick={() => onProfile(m.mine ? myId : (m.sender ?? m.friendId))}
            aria-label={`View ${senderName} profile`}
            title={senderName}
            className="truncate text-start text-[13px] font-semibold"
          >
            {senderName}
          </button>
          <span className="shrink-0 text-[11px] text-rascal-muted" data-volatile="timestamp">
            {fmtTime(m.ts, appLocale)}{m.editedAt ? ` ${translate(appLocale, 'msgs.edited')}` : ''}
          </span>
        </div>
        <div
          className={`msg-body w-fit max-w-full border px-[14px] py-[10px] text-sm leading-[1.5] ${
            m.mine
              ? 'msg-mine rounded-[14px] rounded-ee-[6px] border-rascal-accent bg-rascal-accent text-white shadow-panel'
              : 'rounded-[14px] rounded-es-[6px] border-rascal-line bg-rascal-panel text-rascal-text shadow-panel'
          }`}
        >
          {replyTarget && !replyTarget.deleted && (
            <div
              onClick={() => jumpToMsg(replyTarget.id)}
              title="Jump to original message"
              className={`mb-1.5 cursor-pointer border-s-2 ps-2 text-[12.5px] leading-[1.43] ${
                m.mine ? 'border-white/50 text-white/85' : 'border-rascal-primary text-rascal-dim'
              }`}
            >
              {replyName && (
                <b className={`block text-[11.5px] font-semibold ${m.mine ? 'text-white' : 'text-rascal-accent-text'}`}>{replyName}</b>
              )}
              <span className="block truncate">{(replyTarget.body || replyTarget.file?.name || 'attachment').slice(0, 120)}</span>
            </div>
          )}
          {m.file && <AttachmentCard chatKey={chatKey} m={m} />}
          {m.body && (
            <div
              dir="auto"
              className="inline text-sm leading-[1.5] break-words"
              dangerouslySetInnerHTML={{ __html: codeCopied ? renderMarkdown(m.body).replace(">Copy</button>", ">Copied</button>") : renderMarkdown(m.body) }}
              onClickCapture={handleContentClick}
            />
          )}
          <Ticks m={m} />
          {ytId && <YouTubeCard videoId={ytId} />}
        </div>
        <ReactionChips chatKey={chatKey} msgId={m.id} myId={myId} />
        {picking && (
          <div className="mt-1.5 flex flex-wrap gap-1 rounded-md bg-rascal-el p-1.5">
            {QUICK_REACTIONS.map((e) => (
              <button
                key={e}
                onClick={() => {
                  setPicking(false)
                  void chatFor(chatKey).sendReaction(chatKey, m.id, e).catch(() => {})
                }}
                title={`React with ${e}`}
                aria-label={`React with ${e}`}
                className="rounded-md px-1.5 py-0.5 text-lg hover:bg-rascal-panel"
              >
                {e}
              </button>
            ))}
          </div>
        )}
        {!m.sys && (
          <span className="pointer-events-none flex gap-1 opacity-0 transition-opacity duration-200 ease-smooth group-hover:pointer-events-auto group-hover:opacity-100 group-hover:delay-100">
            <button onClick={() => onReply(m)} title={translate(appLocale, 'common.reply')} aria-label={translate(appLocale, 'common.reply')} className="grid h-7 w-7 place-items-center rounded-md text-rascal-muted transition-colors duration-150 hover:bg-rascal-el hover:text-rascal-text focus-visible:outline-2 focus-visible:outline-rascal-primary"><Reply size={14} /></button>
            <button onClick={() => setPicking((v) => !v)} title={translate(appLocale, 'common.react')} aria-label={translate(appLocale, 'common.react')} className="grid h-7 w-7 place-items-center rounded-md text-rascal-muted transition-colors duration-150 hover:bg-rascal-el hover:text-rascal-text focus-visible:outline-2 focus-visible:outline-rascal-primary"><SmilePlus size={14} /></button>
            <button onClick={() => void copyMessage()} title={translate(appLocale, 'common.copyMessage')} aria-label={translate(appLocale, 'common.copyMessage')} className="grid h-7 w-7 place-items-center rounded-md text-rascal-muted transition-colors duration-150 hover:bg-rascal-el hover:text-rascal-text focus-visible:outline-2 focus-visible:outline-rascal-primary">{copied ? <Check size={14} /> : <Copy size={14} />}</button>
            <button onClick={() => void chatFor(chatKey).sendPin(chatKey, m.id, !pinned).catch(() => {})} title={pinned ? translate(appLocale, 'common.unpin') : translate(appLocale, 'common.pin')} aria-label={pinned ? translate(appLocale, 'common.unpin') : translate(appLocale, 'common.pin')} className="grid h-7 w-7 place-items-center rounded-md text-rascal-muted transition-colors duration-150 hover:bg-rascal-el hover:text-rascal-text focus-visible:outline-2 focus-visible:outline-rascal-primary">{pinned ? <PinOff size={14} /> : <Pin size={14} />}</button>
            {m.mine && !m.file && !m.sys && <button onClick={() => onEdit(m)} title={translate(appLocale, 'common.edit')} aria-label={translate(appLocale, 'common.edit')} className="grid h-7 w-7 place-items-center rounded-md text-rascal-muted transition-colors duration-150 hover:bg-rascal-el hover:text-rascal-text focus-visible:outline-2 focus-visible:outline-rascal-primary"><Pencil size={14} /></button>}
            {m.mine && !m.sys && <button onClick={() => onDelete(m)} title={translate(appLocale, 'common.delete')} aria-label={translate(appLocale, 'common.delete')} className="grid h-7 w-7 place-items-center rounded-md text-rascal-muted transition-colors duration-150 hover:bg-rascal-el hover:text-rascal-text focus-visible:outline-2 focus-visible:outline-rascal-primary"><Trash2 size={14} /></button>}
          </span>
        )}
      </div>
    </div>
  )
}

function PinsStrip({ chatKey, byId }: { chatKey: string; byId: Map<string, ChatMessage> }) {
  const pins = useApp((s) => s.pins[chatKey] ?? EMPTY_PINS)
  const [open, setOpen] = useState(false)
  if (pins.length === 0) return null
  const alive = pins.filter((id) => {
    const m = byId.get(id)
    return m && !m.deleted
  })

  function jump(id: string) {
    document.getElementById(`msg-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <div className="border-b border-rascal-line bg-rascal-panel/60 px-4 py-1.5">
      <button onClick={() => setOpen((v) => !v)} className="text-xs text-rascal-amber hover:text-rascal-text">
        Pinned messages ({alive.length}) {open ? '-' : '+'}
      </button>
      {open && (
        <div className="mt-1.5 space-y-1 pb-1">
          {alive.map((id) => {
            const m = byId.get(id)
            if (!m) return null
            return (
              <div key={id} className="flex items-center gap-2 text-xs">
                <button onClick={() => jump(id)} className="flex-1 truncate text-start text-rascal-text hover:underline">
                  {(m.body || m.file?.name || 'attachment').slice(0, 100)}
                </button>
                <button
                  onClick={() => {
                    void chatFor(chatKey).sendPin(chatKey, id, false).catch(() => {})
                  }}
                  className="text-rascal-dim hover:text-rascal-text"
                >
                  unpin
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function ManagedGroupInfo({
  groupId,
  myId,
  onClose,
}: {
  groupId: string
  myId: string
  onClose: () => void
}) {
  const group = useApp((s) => s.groups[groupId])
  const serverName = useApp((s) =>
    group?.serverId ? (s.servers[group.serverId]?.name ?? 'server') : undefined,
  )
  return <GroupInfoModal groupId={groupId} myId={myId} managedBy={serverName} onClose={onClose} />
}

function VoiceHeaderButton({ chatKey, isGroup, title }: { chatKey: string; isGroup: boolean; title: string }) {
  const voice = useApp((s) => s.voice)
  const lang = useApp((s) => s.settings.language)
  const l = resolveLocale(lang)
  // startCall awaits the mic permission prompt, which can take seconds —
  // without this guard a second click starts a second room and the two
  // offers leave both sides wedged in `connecting`.
  const [starting, setStarting] = useState(false)

  if (!isGroup) {
    const inCallWith = voice.call && voice.call.peerId === chatKey
    const busy = starting || !!inCallWith
    return (
      <button
        onClick={() => {
          if (busy) return
          const vapi = getVoice()
          if (!vapi) {
            toastError(translate(l, 'call.failed'), translate(l, 'call.notReady'))
            return
          }
          setStarting(true)
          void ensureNotifyPermission(true)
          void vapi
            .startCall(chatKey)
            .then((e) => {
              if (e) toastError(translate(l, 'call.failed'), e)
            })
            .finally(() => setStarting(false))
        }}
        disabled={busy}
        data-testid="call-button"
        aria-label={busy ? translate(l, 'call.inCall') : translate(l, 'call.start')}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-rascal-muted transition-colors hover:bg-rascal-el hover:text-rascal-text disabled:opacity-50"
        title={busy ? translate(l, 'call.inCall') : translate(l, 'call.start')}
      >
        <Phone size={16} strokeWidth={1.75} />
      </button>
    )
  }

  const joined = voice.channel?.chatKey === chatKey
  return (
    <>
      <button
        onClick={() => {
          const vapi = getVoice()
          if (!vapi) {
            toastError(translate(l, 'call.failed'), translate(l, 'call.notReady'))
            return
          }
          void ensureNotifyPermission(true)
          if (joined) void vapi.leaveChannel().catch(() => {})
          else {
            void vapi.joinChannel(chatKey, title).then((e) => {
              if (e) toastError(translate(l, 'call.failed'), e)
            })
          }
        }}
        aria-label={joined ? 'Leave voice channel' : 'Join voice channel'}
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-md transition-colors hover:bg-rascal-el hover:text-rascal-text ${joined ? 'text-rascal-accent-text' : 'text-rascal-muted'}`}
        title={joined ? 'Leave voice channel' : 'Join voice channel'}
      >
        <Phone size={16} strokeWidth={1.75} />
      </button>
    </>
  )
}

function VoiceStrip({ chatKey }: { chatKey: string }) {
  const voice = useApp((s) => s.voice)
  const active =
    (voice.channel && voice.channel.chatKey === chatKey) ||
    (voice.call && voice.call.peerId === chatKey)
  if (!active) return null
  return <VoiceParticipants />
}

/** Staged-file card (21st uiable attachment-vertical inspired): thumbnail or
 *  type tile, filename, size + staged state, remove action. */
function PendingFileCard({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [thumb] = useState<string | null>(() =>
    file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
  )
  useEffect(() => {
    return () => {
      if (thumb) URL.revokeObjectURL(thumb)
    }
  }, [thumb])
  const ext = file.name.includes('.')
    ? file.name.slice(file.name.lastIndexOf('.') + 1, file.name.lastIndexOf('.') + 4).toUpperCase()
    : 'FILE'
  return (
    <div data-testid="pending-file" data-filename={file.name} className="flex items-center gap-2.5 rounded-[10px] border border-rascal-accent/40 bg-rascal-panel px-2.5 py-2">
      {thumb ? (
        <img src={thumb} alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-md object-cover" />
      ) : (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rascal-el text-[11px] font-bold text-rascal-dim">{ext}</span>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-semibold" title={file.name}>{file.name}</div>
        <div className="text-[11px] text-rascal-muted">{fmtBytes(file.size)} · staged</div>
      </div>
      <button
        onClick={onRemove}
        title="Remove"
        aria-label={`Remove ${file.name}`}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-rascal-muted transition-colors hover:bg-rascal-el hover:text-rascal-text"
      >
        <X size={14} />
      </button>
    </div>
  )
}
function ChatPanelInner({ chatKey }: { chatKey: string }) {
  const identity = useApp((s) => s.identity)
  const lang = useApp((s) => s.settings.language)
  const l = resolveLocale(lang)
  const selectFriend = useApp((s) => s.selectFriend)
  const selectGroup = useApp((s) => s.selectGroup)
  const friends = useApp((s) => s.friends)
  const group = useApp((s) =>
    isGroupChat(chatKey) ? s.groups[chatKey.slice(2)] : undefined,
  )
  const groupOnline = useApp((s) =>
    isGroupChat(chatKey) ? (s.groupOnline[chatKey.slice(2)] === true) : false,
  )
  const friend = useApp((s) => (isGroupChat(chatKey) ? undefined : s.friends.find((f) => f.userId === chatKey)))
  const messages = useApp((s) => s.messages[chatKey] ?? EMPTY_MESSAGES)
  const pins = useApp((s) => s.pins[chatKey] ?? EMPTY_PINS)
  const typingTs = useApp((s) => s.typing[chatKey] ?? 0)
  const typingName = useApp((s) => s.typingName[chatKey] ?? '')
  const draft = useApp((s) => s.drafts[chatKey] ?? '')
  const setDraft = useApp((s) => s.setDraft)
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages])
  const pinnedSet = useMemo(() => new Set(pins), [pins])
  const nameOf = useMemo(() => {
    const map = new Map<string, string>()
    for (const f of friends) map.set(f.userId, f.displayName)
    return (uid: string): string => {
      if (uid === identity?.userId) return 'You'
      return map.get(uid) ?? shortUid(uid)
    }
  }, [friends, identity])

  const [replyTo, setReplyTo] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [gifOpen, setGifOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [fileErr, setFileErr] = useState<string | null>(null)
  const [profileUid, setProfileUid] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const typingTimer = useRef<number | null>(null)
  const typingOn = useRef(false)
  const api = useMemo(() => chatFor(chatKey), [chatKey])
  const q = query.trim().toLowerCase()
  const visible = useMemo(
    () =>
      q
        ? messages.filter(
            (m) =>
              !m.deleted &&
              (m.body.toLowerCase().includes(q) || (m.file?.name ?? '').toLowerCase().includes(q)),
          )
        : messages,
    [q, messages],
  )
  // Day dividers precomputed without mutating render-local state.
  const dated = useMemo(() => {
    const days = visible.map((m) => fmtDay(m.ts, l))
    return visible.map((m, i) => ({ m, day: days[i], showDay: i === 0 || days[i] !== days[i - 1] }))
  }, [visible, l])

  // Message grouping (Discord-style): consecutive messages from the same
  // author within the window share one block — name and time show once.
  // Sys/deleted messages and day dividers always break groups.
  const groups = useMemo(() => {
    const authorKey = (m: ChatMessage): string => (m.mine ? 'me' : (m.sender ?? 'them'))
    const out: Array<typeof dated> = []
    for (const d of dated) {
      const cur = out[out.length - 1]
      const prev = cur?.[cur.length - 1]
      const sameAuthor =
        prev !== undefined &&
        !prev.m.sys &&
        !d.m.sys &&
        !prev.m.deleted &&
        !d.m.deleted &&
        authorKey(prev.m) === authorKey(d.m) &&
        Math.abs(d.m.ts - prev.m.ts) <= GROUP_WINDOW_MS
      if (cur && sameAuthor && !d.showDay) cur.push(d)
      else out.push([d])
    }
    return out
  }, [dated])

  // Mark read whenever the open chat changes (store sync on navigation).
  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect
    markReadNow(chatKey)
  }, [chatKey, messages.length])

  // Reset per-chat UI state when switching chats: handled by remount (see below).

  // Auto-scroll to bottom on new messages (if already near bottom).
  const stick = useRef(true)
  const [stuck, setStuck] = useState(true)
  const lastSeenTs = useRef(messages[messages.length - 1]?.ts ?? 0)
  const [newCount, setNewCount] = useState(0)
  const everScrolled = useRef(false)
  /** Glide to the bottom; the first settle after a chat switch jumps
   *  instantly (gliding from the top would look broken), and the preference
   *  for reduced motion wins over the animation. */
  function scrollFeed(el: HTMLElement, force: boolean) {
    const smooth =
      everScrolled.current &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ top: el.scrollHeight, behavior: force || smooth ? 'smooth' : 'auto' })
    // Settled — the next auto-scroll (a new message arriving) may glide.
    everScrolled.current = true
  }
  function scrollToBottom() {
    const el = listRef.current
    if (!el) return
    scrollFeed(el, true)
    stick.current = true
    setStuck(true)
    const latest = messages[messages.length - 1]?.ts ?? 0
    lastSeenTs.current = latest
    setNewCount(0)
    markReadNow(chatKey)
  }
  useEffect(() => {
    const el = listRef.current
    if (stick.current) {
      if (el) scrollFeed(el, false)
      const latest = messages[messages.length - 1]?.ts ?? 0
      lastSeenTs.current = latest
      setNewCount(0)
      markReadNow(chatKey)
    } else {
      const n = messages.filter((m) => m.ts > lastSeenTs.current).length
      setNewCount(n)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length])

  useEffect(
    () => () => {
      if (typingOn.current) {
        typingOn.current = false
        void api.sendTyping(chatKey, false).catch(() => {})
      }
      if (typingTimer.current) window.clearTimeout(typingTimer.current)
    },
    [chatKey, api],
  )

  // Autogrow the composer with the draft (no inner scrollbar until max
  // height). Runs above the early returns like all hooks.
  useEffect(() => {
    const el = textRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }, [draft, chatKey])

  // Escape closes the topmost layer first: editing, pickers/modals, reply.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (editing) setEditing(null)
      else if (gifOpen) setGifOpen(false)
      else if (settingsOpen) setSettingsOpen(false)
      else if (infoOpen) setInfoOpen(false)
      else if (profileUid) setProfileUid(null)
      else if (searchOpen) setSearchOpen(false)
      else if (replyTo) setReplyTo(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing, gifOpen, settingsOpen, infoOpen, searchOpen, replyTo, profileUid])

  // Staged attachments: drops and the Attach button park files here until
  // the user presses Enter/Send. Declared with the other hooks (above the
  // early returns). Cap keeps a wild multi-select from eating memory.
  const MAX_STAGED = 10
  const [pending, setPending] = useState<File[]>([])
  // Guards double-Enter in the same tick (stale closure would resend files).
  const sendingRef = useRef(false)
  const onFiles = useCallback(
    async (files: FileList | File[] | null) => {
      if (!files || files.length === 0) return
      setFileErr(null)
      const incoming = Array.from(files)
      const staged: File[] = []
      for (const f of incoming) {
        if (f.size <= 0) {
          setFileErr(`${f.name}: that file is empty.`)
          break
        }
        if (f.size > MAX_FILE_BYTES) {
          setFileErr(`${f.name}: files are capped at 100 MB for now.`)
          break
        }
        staged.push(f)
      }
      if (staged.length === 0) {
        if (fileRef.current) fileRef.current.value = ''
        return
      }
      const room = MAX_STAGED - pending.length
      if (room <= 0) {
        setFileErr(`At most ${MAX_STAGED} files at once. Send these first.`)
      } else {
        if (staged.length > room) setFileErr(`Kept the first ${room} — at most ${MAX_STAGED} at once.`)
        setPending((prev) => [...prev, ...staged.slice(0, room)])
        // Drops and the Attach button never focus the composer, so Enter
        // would go to whatever was focused last. Pull focus back here:
        // the next Enter sends the staged files as expected.
        textRef.current?.focus()
      }
      if (fileRef.current) fileRef.current.value = ''
    },
    [pending],
  )
  useEffect(() => onDropFiles((files) => void onFiles(files)), [onFiles])

  // Composer auto-grow: the textarea sizes to its content (1 line up to
  // ~7 lines / 140px) instead of scrolling inside a single row.
  if (!identity) return null
  if (!friend && !group) return null
  const myId = identity.userId
  const myName = identity.name

  const isGroup = group !== undefined
  const title = isGroup ? group.name : (friend?.displayName ?? '')
  const shortTitle = [...title].length > 24 ? `${[...title].slice(0, 24).join('')}…` : title
  const online = isGroup ? groupOnline : (friend?.online ?? false)
  const isServerChannel = isGroup && !!group?.serverId
  // Freshness check against the last typing ping (re-evaluated on renders).
  // eslint-disable-next-line react/purity
  const typing = Date.now() - typingTs < 4000
  const typingLabel = isGroup ? (typingName || 'Someone') : (friend?.displayName ?? '')
  const placeholder = translate(l, online ? 'composer.messageTo' : 'composer.messageToOffline', { name: shortTitle })

  async function send() {
    const text = draft.trim()
    const staged = pending
    if ((!text && staged.length === 0) || sendingRef.current) return
    sendingRef.current = true
    try {
      setDraft(chatKey, '')
      setPending([])
      setReplyTo(null)
      setFileErr(null)
      typingOn.current = false
      playSound('send')
      await api.sendTyping(chatKey, false).catch(() => {})
      if (text) await api.sendText(chatKey, text, replyTo).catch(() => toastError('Message not sent', 'Check your connection — queued messages retry automatically.'))
      let firstFileErr: string | null = null
      for (const f of staged) {
        const err = await api.sendFile(chatKey, f, f.name, {})
        // One bad file must not block the rest of the batch.
        if (err && !firstFileErr) firstFileErr = `${f.name}: ${err}`
      }
      if (firstFileErr) setFileErr(firstFileErr)
    } finally {
      sendingRef.current = false
    }
  }

  // Clipboard paste in the composer: screenshots, Explorer copies, and
  // browser-copied images stage as attachments; accompanying text is
  // inserted at the cursor. Text-only pastes behave exactly as before.
  // Pixel-dedupe runs async (one paste can carry the same shot twice).
  function onComposerPaste(e: ReactClipboardEvent<HTMLTextAreaElement>) {
    const files = collectPastedFiles(e.clipboardData)
    if (files.length === 0) return
    e.preventDefault()
    const el = e.currentTarget
    const text = e.clipboardData?.getData('text/plain') ?? ''
    if (text) {
      const before = draft.slice(0, el.selectionStart ?? draft.length)
      const after = draft.slice(el.selectionEnd ?? draft.length)
      const next = `${before}${text}${after}`
      onInput(next)
      const caret = before.length + text.length
      requestAnimationFrame(() => {
        try {
          textRef.current?.setSelectionRange(caret, caret)
        } catch {
          // selection API unavailable — caret just stays put
        }
      })
    }
    void dedupeImageDupes(files).then((unique) => onFiles(unique.length > 0 ? unique : files))
  }

  function onInput(v: string) {
    setDraft(chatKey, v)
    if (!typingOn.current && v.trim()) {
      typingOn.current = true
      void api.sendTyping(chatKey, true, myName).catch(() => {})
    }
    if (typingTimer.current) window.clearTimeout(typingTimer.current)
    typingTimer.current = window.setTimeout(() => {
      typingOn.current = false
      void api.sendTyping(chatKey, false).catch(() => {})
    }, 2500)
  }

  // Files dropped anywhere on screen arrive here via App and send to this
  // chat (subscription lives above the early returns).

  async function saveEdit() {
    if (!editing) return
    await api.sendEdit(chatKey, editing, editText).catch(() => toastError('Could not edit message', 'Try again in a moment.'))
    setEditing(null)
    setEditText('')
  }

  const replyMsg = replyTo ? byId.get(replyTo) : undefined

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex h-16 shrink-0 items-center gap-2 overflow-hidden border-b border-rascal-line bg-rascal-panel ps-6 pe-4">
        {/* Mobile: back to the chat list (Discord-style single-pane mode). */}
        <button
          onClick={() => (isGroup ? selectGroup(null) : selectFriend(null))}
          aria-label="Back to chats"
          title="Back"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-rascal-muted transition-colors hover:bg-rascal-el hover:text-rascal-text sm:hidden"
        >
          <ChevronLeft size={18} />
        </button>
        {isServerChannel ? (
          <>
            <h1 className="min-w-0 shrink truncate text-[15px] font-semibold">
              <span className="me-0.5 font-medium text-rascal-muted">#</span>
              {title}
            </h1>
            <span className="flex shrink-0 items-center gap-1.5 text-xs text-rascal-muted" title="Peer-to-peer, end-to-end encrypted">
              <Lock size={13} strokeWidth={1.75} className="text-rascal-accent-text" />
            </span>
          </>
        ) : isGroup ? (
          <>
            <h1 className="min-w-0 shrink truncate text-[15px] font-semibold">{title}</h1>
            <span className="flex shrink-0 items-center gap-1.5 text-xs text-rascal-muted">
              {group?.members.length ?? 0} members
            </span>
          </>
        ) : (
          <>
            <h1 className="min-w-0 shrink truncate text-[15px] font-semibold">
              <span className="me-0.5 font-medium text-rascal-muted">@</span>
              {title}
            </h1>
            <span className="flex shrink-0 items-center gap-1.5 text-xs text-rascal-muted">
              <span className={`status-dot ${online ? 'online' : 'offline'}`} style={{ position: 'static', display: 'inline-block' }} aria-hidden="true" />
              {online ? 'online' : 'offline'}
            </span>
          </>
        )}
        <div className="ms-auto flex shrink-0 items-center gap-0.5">
          <VoiceHeaderButton chatKey={chatKey} isGroup={isGroup} title={title} />
          {isGroup && (
            <button
              onClick={() => setInfoOpen(true)}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-rascal-muted transition-colors hover:bg-rascal-el hover:text-rascal-text"
              title="Group members"
              aria-label="Group members"
            >
              <Users size={16} strokeWidth={1.75} />
            </button>
          )}
          <button
            onClick={() => setSearchOpen((v) => !v)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-rascal-muted transition-colors hover:bg-rascal-el hover:text-rascal-text"
            title="Search this chat"
            aria-label="Search this chat"
          >
            <Search size={16} strokeWidth={1.75} />
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-rascal-muted transition-colors hover:bg-rascal-el hover:text-rascal-text"
            title="Settings"
            aria-label="Settings"
          >
            <Settings size={16} strokeWidth={1.75} />
          </button>
        </div>
      </div>
      <PinsStrip chatKey={chatKey} byId={byId} />
      <VoiceStrip chatKey={chatKey} />
      {searchOpen && (
        <div className="border-b border-rascal-line px-4 py-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search messages and files..."
            autoFocus
            className="w-full rounded-md border border-rascal-line bg-rascal-panel px-3 py-1.5 text-sm outline-none focus:border-rascal-primary"
          />
          {q && (
            <div className="mt-1 text-[11px] text-rascal-dim">
              {visible.length} match{visible.length === 1 ? '' : 'es'}
            </div>
          )}
        </div>
      )}

      <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget
          const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120
          stick.current = nearBottom
          setStuck(nearBottom)
          if (nearBottom) {
            const latest = messages[messages.length - 1]?.ts ?? 0
            lastSeenTs.current = latest
            setNewCount(0)
            markReadNow(chatKey)
          }
        }}
        className="feed-dots absolute inset-0 flex flex-col gap-4 overflow-y-auto p-4 sm:p-6 scroll-thin"
      >
        {visible.length === 0 && (
          <div className="mt-10 text-center text-sm text-rascal-dim">
            {q ? 'No messages match.' : `Say hi - everything here is encrypted end to end.`}
          </div>
        )}
        {groups.map((g, gi) => (
          <div key={g[0].m.id + '-' + gi} className="flex flex-col gap-4">
            {g.map(({ m, day, showDay }) => (
              <div key={m.id}>
                {showDay && (
                  <div className="my-3 flex items-center gap-2 text-[11px] text-rascal-dim">
                    <div className="h-px flex-1 bg-rascal-line" />
                    {day}
                    <div className="h-px flex-1 bg-rascal-line" />
                  </div>
                )}
                <Bubble
                  m={m}
                  chatKey={chatKey}
                  myId={myId}
                  myName={myName}
                  senderName={m.mine ? 'You' : nameOf(m.sender ?? chatKey)}
                  senderOnline={
                    m.mine
                      ? true
                      : (friends.find((f) => f.userId === (m.sender ?? chatKey))?.online ?? false)
                  }
                  replyTarget={m.replyTo ? byId.get(m.replyTo) : undefined}
                  replyName={
                    m.replyTo && byId.get(m.replyTo)
                      ? byId.get(m.replyTo)!.mine
                        ? 'You'
                        : nameOf(byId.get(m.replyTo)!.sender ?? byId.get(m.replyTo)!.friendId)
                      : undefined
                  }
                  pinned={pinnedSet.has(m.id)}
                  onReply={(x) => setReplyTo(x.id)}
                  onEdit={(x) => {
                    setEditing(x.id)
                    setEditText(x.body)
                  }}
                  onProfile={setProfileUid}
                  onDelete={(x) => setConfirmDeleteId(x.id)}
                />
              </div>
            ))}
          </div>
        ))}
        {typing && (
          <div className="truncate text-xs text-rascal-dim">
            {typingLabel} is typing…
          </div>
        )}
      </div>
      {!stuck && (
        <button
          onClick={scrollToBottom}
          className="absolute bottom-3 start-1/2 -translate-x-1/2 rounded-lg bg-rascal-accent px-3 py-1 text-xs font-semibold text-white shadow-panel rtl:translate-x-1/2"
        >
          ↓ {newCount > 0 ? `${newCount} new message${newCount === 1 ? '' : 's'}` : 'Scroll to bottom'}
        </button>
      )}
      </div>

      {replyMsg && !replyMsg.deleted && (
        <div className="flex items-center gap-2 border-t border-rascal-line bg-rascal-panel px-4 py-1.5 text-xs">
          <span className="text-rascal-dim">Replying to:</span>
          <span className="flex-1 truncate text-rascal-text">
            {(replyMsg.body || replyMsg.file?.name || 'attachment').slice(0, 100)}
          </span>
          <button onClick={() => setReplyTo(null)} title="Cancel reply" aria-label="Cancel reply" className="rounded p-1 text-rascal-dim hover:text-rascal-text">
            <X size={12} />
          </button>
        </div>
      )}
      {editing && (
        <div className="border-t border-rascal-line bg-rascal-panel px-4 py-2">
          <div className="text-[11px] text-rascal-amber">
            Editing message
          </div>
          <div className="mt-1 flex gap-2">
            <input
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void saveEdit()
                if (e.key === 'Escape') setEditing(null)
              }}
              autoFocus
              className="flex-1 rounded-md border border-rascal-line bg-rascal-bg px-3 py-1.5 text-sm outline-none focus:border-rascal-primary"
            />
            <button onClick={() => void saveEdit()} className="rounded-md bg-rascal-accent px-3 py-1.5 text-sm font-semibold text-white">
              Save
            </button>
            <button onClick={() => setEditing(null)} className="rounded-md bg-rascal-el/60 px-3 py-1.5 text-sm text-rascal-dim hover:text-rascal-text">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="px-4 pb-4 pt-4 sm:px-6 sm:pb-6">
        {pending.length > 0 && (
          <div className="mb-2 flex flex-col gap-1.5" data-testid="pending-tray">
            {pending.map((f, i) => (
              <div key={`${f.name}-${f.size}-${i}`} className="toast-in">
                <PendingFileCard file={f} onRemove={() => setPending((prev) => prev.filter((_, j) => j !== i))} />
              </div>
            ))}
          </div>
        )}
        {/* Single-row pill composer (WhatsApp-style): attach inside the
            start edge, auto-growing textarea, mic/send swap at the end. */}
        <div className="cmp-pill flex items-end gap-1 rounded-[26px] border border-rascal-line bg-rascal-panel p-1.5 shadow-panel transition-[border-color,box-shadow] duration-200 focus-within:border-rascal-primary focus-within:shadow-[0_0_0_3px_var(--color-rascal-accent-soft)]">
          <input ref={fileRef} type="file" multiple data-testid="file-input" className="hidden" onChange={(e) => void onFiles(e.target.files)} />
          <button
            onClick={() => fileRef.current?.click()}
            title={translate(l, 'composer.attachTitle')}
            aria-label={translate(l, 'composer.attachFiles')}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-rascal-muted transition-[background-color,color,transform] duration-150 hover:bg-rascal-el hover:text-rascal-text active:scale-95"
          >
            <Paperclip size={18} strokeWidth={1.75} />
          </button>
          <textarea
            ref={textRef}
            data-testid="composer"
            dir="auto"
            value={draft}
            onChange={(e) => onInput(e.target.value)}
            onPaste={onComposerPaste}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
            rows={1}
            enterKeyHint="send"
            placeholder={pending.length > 0 ? translate(l, 'composer.addAMessage') : placeholder}
            aria-label={translate(l, 'composer.messageTo', { name: shortTitle })}
            className="max-h-[140px] min-w-0 flex-1 resize-none overflow-y-auto bg-transparent px-2 py-2.5 text-sm font-normal leading-[20px] text-rascal-text outline-none placeholder:text-rascal-muted"
          />
          <button
            onClick={() => setGifOpen(true)}
            title="Send a GIF via Tenor (needs API key in Settings)"
            aria-label="Send a GIF"
            className="grid h-10 shrink-0 place-items-center rounded-full px-2.5 text-[11px] font-bold text-rascal-muted transition-[background-color,color,transform] duration-150 hover:bg-rascal-el hover:text-rascal-text active:scale-95"
          >
            GIF
          </button>
          {draft.trim() || pending.length > 0 ? (
            <button
              onClick={() => void send()}
              title={translate(l, 'common.send')}
              aria-label={translate(l, 'common.send')}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rascal-accent text-white shadow-panel transition-[background-color,transform] duration-150 hover:bg-rascal-primary hover:text-rascal-text active:scale-90"
            >
              <Send size={17} strokeWidth={2.5} className="translate-x-px rtl:-translate-x-px" />
            </button>
          ) : (
            <VoiceButton chatKey={chatKey} />
          )}
        </div>
        {fileErr && (
          <div className="toast-in mt-1 px-1 text-[11px] text-rascal-red" role="status">
            {fileErr}
          </div>
        )}
      </div>
      {confirmDeleteId && (
        <ConfirmModal
          title="Delete this message for everyone?"
          confirmLabel={translate(l, 'common.remove')}
          danger
          onConfirm={() => {
            const id = confirmDeleteId
            setConfirmDeleteId(null)
            void api.sendDelete(chatKey, id).catch(() => toastError('Could not delete message', 'Try again in a moment.'))
          }}
          onClose={() => setConfirmDeleteId(null)}
        />
      )}
      {profileUid && <ProfileModal userId={profileUid} onClose={() => setProfileUid(null)} />}
      {gifOpen && <GifPicker chatKey={chatKey} onClose={() => setGifOpen(false)} />}
      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      {infoOpen && isGroup && (
        <ManagedGroupInfo groupId={chatKey.slice(2)} myId={myId} onClose={() => setInfoOpen(false)} />
      )}
    </div>
  )
}

// Remount per chat so all per-chat useState starts fresh on switch — no
// reset effect needed (and none of the cascading renders that come with one).
export default function ChatPanel({ chatKey }: { chatKey: string }) {
  return <ChatPanelInner key={chatKey} chatKey={chatKey} />
}
