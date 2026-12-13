import { create } from 'zustand'
import type { Identity } from '../lib/identity'
import { shapeDisplayName, shortUid } from '../lib/format'
import type { GMsg } from '../lib/p2p'
import type { LangSetting } from '../lib/i18n'

export interface Friend {
  userId: string
  displayName: string
  online: boolean
  addedAt: number
}

export interface FriendRequest {
  userId: string
  displayName: string
  direction: 'in' | 'out'
  ts: number
}

/** Ex-friends, remembered so re-adding is one click (no code needed). */
export interface RecentRemoval {
  userId: string
  displayName: string
  removedAt: number
}

export type MsgStatus = 'queued' | 'sent' | 'delivered'

export interface FileMeta {
  id: string
  name: string
  mime: string
  size: number
  /** voice message flag + seconds */
  voice?: boolean
  duration?: number
  /** small data-URL thumbnail for images (also carried in history) */
  thumb?: string
}

export interface ChatMessage {
  id: string
  friendId: string
  mine: boolean
  ts: number
  rev: number
  body: string
  replyTo: string | null
  editedAt: number | null
  deleted: boolean
  status: MsgStatus
  file?: FileMeta
  /** Author for group messages (peer userId). DM messages omit it. */
  sender?: string
  /** Original group envelope (for re-serving history verbatim). */
  genv?: GMsg
  /** System note (missed call, etc.) — rendered distinctly, not editable. */
  sys?: string
}

export interface FileTransfer {
  total: number
  received: number
  ready: boolean
  friendId: string
}

export type ThemeName = 'light' | 'ch1' | 'ch2' | 'ch3'
export type SoundPackName = 'default' | 'silent'
export type BgMode = 'standard' | 'acrylic' | 'image' | 'ascii'
export type BgAsciiStyle = 'drift' | 'stars' | 'rain'

export interface Settings {
  tenorKey: string
  micId: string
  speakerId: string
  turnUrl: string
  turnUser: string
  turnPass: string
  /** Force all WebRTC through TURN so peers never see your IP (needs TURN). */
  hideIp: boolean
  /** Use the built-in public TURN fallback when no personal TURN is set. */
  defaultTurn: boolean
  theme: ThemeName
  /** Custom accent color as #rrggbb. null = follow the theme's default accent. */
  accent: string | null
  /** Require a PIN on app start (sha256(salt + pin) hex — never plaintext). */
  lockEnabled: boolean
  lockHash: string | null
  lockSalt: string | null
  soundPack: SoundPackName
  /** Per-event custom sound (IndexedDB file id). Empty = synth default. */
  customSounds: Partial<Record<SoundEvent, string>>
  notifications: boolean
  /** Hide connection diagnostics and reachability hints from the sidebar + Friends view. */
  hideConnectionInfo: boolean
  autostart: boolean
  /** App-wide background look behind the panels (persisted, backward compatible). */
  bgMode: BgMode
  /** Custom background image as a downscaled data URL (image mode only). */
  bgImage: string | null
  /** Blur strength for acrylic/image backgrounds, 0-24 px. */
  bgBlur: number
  /** Which ASCII animation plays when bgMode = 'ascii'. */
  bgAscii: BgAsciiStyle
  /** UI language: follow the system, or force English/Arabic (RTL). */
  language: LangSetting
}

/** Chat/message sound events. */
export type SoundEvent = 'message' | 'request' | 'ring' | 'join' | 'leave' | 'send'

export interface VoiceParticipant {
  peerId: string
  userId: string
  name: string
  muted: boolean
  sharing: boolean
  speaking: boolean
  self: boolean
}

export interface VoiceState {
  /** Active 1:1 call, if any. */
  call: {
    callId: string
    peerId: string // friend userId
    peerName: string
    outgoing: boolean
    state: 'ringing' | 'connecting' | 'active'
    startedAt: number
  } | null
  /** Joined voice channel (group/channel chat key), if any. */
  channel: {
    chatKey: string
    title: string
  } | null
  muted: boolean
  deafened: boolean
  sharing: boolean
  /** Camera (webcam video) is being sent in the current call/channel. */
  camOn: boolean
  participants: VoiceParticipant[]
  /** Bumped whenever screen-share tiles change (arrived/ended/preview). */
  videosRev: number
}

export interface GroupInfo {
  id: string
  name: string
  creator: string
  members: string[]
  epoch: number
  createdAt: number
  /** Set for server channels: managed by the server, not the group UI. */
  serverId?: string
  topic?: string
}

export type ServerRole = 'owner' | 'admin' | 'member'

export interface ServerChannel {
  id: string
  name: string
  topic?: string
}

export interface ServerInfo {
  id: string
  name: string
  creator: string
  members: Record<string, ServerRole>
  channels: ServerChannel[]
  epoch: number
  createdAt: number
}

/** Chat key for a group: 'g:' + group id (DM keys are bare userIds). */
export function groupChatKey(groupId: string): string {
  return `g:${groupId}`
}

// Stable empty refs for selectors. NEVER return a fresh [] or {} from a
// zustand selector: useSyncExternalStore sees a new reference every snapshot
// and React spirals into "Maximum update depth exceeded" (frozen app).
export const EMPTY_MESSAGES: ChatMessage[] = []
export const EMPTY_PINS: string[] = []

/** In-app toast (always visible, unlike OS notifications). Never persisted. */
export interface Toast {
  id: string
  title: string
  body: string
  /** chat to open on click (friend userId or g:groupId), if any */
  chatKey: string | null
  /** Success/error/info affordance for action confirmations. */
  kind?: 'success' | 'error' | 'info' | 'message' | 'call'
  /** How many arrivals this stack entry represents (repeat collapse). */
  count?: number
  /** Optional action button (e.g. Undo on friend removal). */
  actionLabel?: string
  onAction?: () => void
  /** internal: arrival ts for double-fire dedupe */
  at?: number
}

interface AppState {
  identity: Identity | null
  friends: Friend[]
  requests: FriendRequest[]
  recent: RecentRemoval[]
  selectedFriend: string | null
  selectedGroup: string | null
  selectedServer: string | null
  servers: Record<string, ServerInfo>
  groups: Record<string, GroupInfo>
  /** groupId -> someone online in the room */
  groupOnline: Record<string, boolean>
  messages: Record<string, ChatMessage[]>
  /** friendId -> timestamp of last typing=true seen */
  typing: Record<string, number>
  /** chatKey -> display name of who is typing (groups) */
  typingName: Record<string, string>
  drafts: Record<string, string>
  /** friendId -> ts below which everything counts as read */
  lastRead: Record<string, number>
  /** friendId -> msgId -> userId -> emoji */
  reactions: Record<string, Record<string, Record<string, string>>>
  /** friendId -> pinned msg ids */
  pins: Record<string, string[]>
  /** fileId -> transfer progress (bytes live in IndexedDB) */
  files: Record<string, FileTransfer>
  settings: Settings
  /** Sender-chain keys: my latest + each peer's latest, base64. */
  gkeys: {
    my: Record<string, { key: string; seq: number }>
    peers: Record<string, Record<string, { key: string; seq: number }>>
  }
  /** Sealed file-content keys by file id. */
  fkeys: Record<string, string>
  /** Own profile look (meta persisted; image bytes in IndexedDB). */
  profile: UserProfile
  setProfile: (p: Partial<UserProfile>) => void
  /** Bumped whenever a peer's cached profile changes (IndexedDB has no reactivity). */
  peerProfileTick: number
  bumpPeerProfileTick: () => void
  /** Transient in-app toasts (never persisted). */
  toasts: Toast[]
  pushToast: (t: Omit<Toast, 'id'>) => void
  dismissToast: (id: string) => void
  /** Favorite friends (userId -> favorited-at ts): pinned atop the list. */
  favorites: Record<string, number>
  toggleFavorite: (userId: string) => void
  /** Transient voice/call state (never persisted). */
  voice: VoiceState
  setIdentity: (id: Identity | null) => void
  addFriend: (f: Friend) => void
  removeFriend: (userId: string) => void
  renameFriend: (userId: string, displayName: string) => void
  setOnline: (userId: string, online: boolean) => void
  upsertRequest: (r: FriendRequest) => void
  removeRequest: (userId: string) => void
  rememberRecent: (r: RecentRemoval) => void
  dropRecent: (userId: string) => void
  selectFriend: (userId: string | null) => void
  upsertMessage: (m: ChatMessage) => void
  setStatus: (friendId: string, id: string, status: MsgStatus) => void
  markDelivered: (friendId: string, id: string) => void
  setTyping: (friendId: string, ts: number) => void
  setDraft: (friendId: string, draft: string) => void
  markRead: (friendId: string) => void
  setReaction: (friendId: string, msgId: string, userId: string, emoji: string) => void
  setPin: (friendId: string, msgId: string, pinned: boolean) => void
  setFileProgress: (fileId: string, t: FileTransfer) => void
  markFileReady: (fileId: string) => void
  setTenorKey: (key: string) => void
  setSettings: (patch: Partial<Settings>) => void
  selectGroup: (groupId: string | null) => void
  upsertGroup: (g: GroupInfo) => void
  removeGroup: (groupId: string) => void
  setGroupOnline: (groupId: string, online: boolean) => void
  setTypingName: (chatKey: string, name: string) => void
  setMyChain: (groupId: string, key: string, seq: number) => void
  setPeerChain: (groupId: string, userId: string, key: string, seq: number) => void
  dropGroupKeys: (groupId: string) => void
  setGenv: (chatKey: string, id: string, genv: GMsg) => void
  /** Persist a sealed file-content key (openable after restart). */
  setFileKey: (fileId: string, sealed: string) => void
  dropFileKey: (fileId: string) => void
  setVoice: (v: Partial<VoiceState>) => void
  setParticipants: (p: VoiceParticipant[]) => void
  bumpVideosRev: () => void
  resetVoice: () => void
  /** Pending app update found by the updater (in-memory only). */
  availableUpdate: { version: string; notes: string } | null
  setAvailableUpdate: (u: { version: string; notes: string }) => void
  dismissUpdate: () => void
  selectServer: (serverId: string | null) => void
  upsertServer: (s: ServerInfo) => void
  removeServer: (serverId: string) => void
  /** Smoothed peer ping samples (friendId -> latest). Transient, never
   *  persisted: a ping from a previous session says nothing about now. */
  peerPings: Record<string, { ms: number | null; ts: number }>
  setPeerPing: (friendId: string, ms: number | null) => void
}

const FRIENDS_KEY = 'rascals.friends.v1'
const REQUESTS_KEY = 'rascals.requests.v1'
const RECENT_KEY = 'rascals.recent.v1'
const FAVORITES_KEY = 'rascals.favorites.v1'
const MAX_RECENT = 20
const MESSAGES_KEY = 'rascals.messages.v2'
const DRAFTS_KEY = 'rascals.drafts.v1'
const LASTREAD_KEY = 'rascals.lastread.v1'
const REACTIONS_KEY = 'rascals.reactions.v1'
const PINS_KEY = 'rascals.pins.v1'
const FILES_KEY = 'rascals.files.v1'
const SETTINGS_KEY = 'rascals.settings.v1'
// The wallpaper lives in its own slot: a multi-hundred-KB data URL inside the
// settings JSON made every settings write fight the storage quota, and once
// that failed the background silently "forgot" itself across restarts.
const BGIMAGE_KEY = 'rascals.bgimage.v1'
const GROUPS_KEY = 'rascals.groups.v1'
const GKEYS_KEY = 'rascals.gkeys.v1'
const FKEYS_KEY = 'rascals.fkeys.v1'
const SERVERS_KEY = 'rascals.servers.v1'
const PROFILE_KEY = 'rascals.profile.v1'
const MAX_STORED_PER_CHAT = 2000

/** Every localStorage bucket a full backup must carry (friends, servers,
 * group + friend crypto keys, messages, settings, profile look). Used by
 * lib/backup.ts — single source of truth so new buckets can't be forgotten. */
export const BACKUP_KEYS = [
  FRIENDS_KEY,
  REQUESTS_KEY,
  RECENT_KEY,
  FAVORITES_KEY,
  MESSAGES_KEY,
  DRAFTS_KEY,
  LASTREAD_KEY,
  REACTIONS_KEY,
  PINS_KEY,
  FILES_KEY,
  SETTINGS_KEY,
  GROUPS_KEY,
  GKEYS_KEY,
  FKEYS_KEY,
  SERVERS_KEY,
  PROFILE_KEY,
] as const

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

/** One-time boot migration: names stored before inbound shaping landed can
 * exceed the cap (or be whitespace bombs) — shape them into range. */
function shapeStoredName(raw: unknown, userId: string): string {
  const clean = shapeDisplayName(raw)
  return clean || shortUid(typeof userId === 'string' ? userId : '')
}

/** Own profile look (Nitro-for-free): avatar/banner refs + theme + name style.
 * Images live in IndexedDB; only ids + colors travel here. Pushed to online
 * peers on save (and when a peer returns); peers fetch on demand otherwise.
 * `updatedAt` is the version peers use to ignore stale/duplicate shows. */
export interface UserProfile {
  avatar: { id: string; mime: string } | null
  banner: { kind: 'gradient'; value: string } | { kind: 'image'; id: string; mime: string } | null
  themePrimary: string
  themeAccent: string
  nameStyle: string
  /** Short free-text about line shown on the profile card (synced to peers). */
  bio: string
  updatedAt: number
}

export const DEFAULT_PROFILE: UserProfile = {
  avatar: null,
  banner: null,
  themePrimary: '#255a41',
  themeAccent: '#80c776',
  nameStyle: 'default',
  bio: '',
  updatedAt: 0,
}

/** The shipped UI follows FRONTEND-RASCALS.html exactly: Light theme only,
 *  default green accent, standard solid background. Appearance controls were
 *  removed, so any persisted custom accent/theme/background value is ignored
 *  (other settings/backups data are preserved). */
function shapeStoredSettings(raw: Partial<Settings>): Partial<Settings> {
  const language: LangSetting = raw.language === 'en' || raw.language === 'ar' ? raw.language : 'system'
  return { ...raw, theme: 'light', accent: null, bgMode: 'standard', language }
}

export function shapeProfile(raw: unknown): UserProfile {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const hex = (v: unknown, fb: string): string =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fb
  const img = (v: unknown): { id: string; mime: string } | null => {
    if (typeof v !== 'object' || v === null) return null
    const r = v as Record<string, unknown>
    if (typeof r.id !== 'string' || typeof r.mime !== 'string' || !r.id || !r.mime.startsWith('image/')) return null
    return { id: r.id.slice(0, 64), mime: r.mime.slice(0, 64) }
  }
  let banner: UserProfile['banner'] = null
  const b = o.banner as Record<string, unknown> | undefined
  if (b && typeof b === 'object') {
    if (b.kind === 'gradient' && typeof b.value === 'string') banner = { kind: 'gradient', value: b.value.slice(0, 160) }
    else {
      const bi = img(b)
      if (bi) banner = { kind: 'image', ...bi }
    }
  }
  return {
    avatar: img(o.avatar),
    banner,
    themePrimary: hex(o.themePrimary, DEFAULT_PROFILE.themePrimary),
    themeAccent: hex(o.themeAccent, DEFAULT_PROFILE.themeAccent),
    nameStyle: typeof o.nameStyle === 'string' ? o.nameStyle.slice(0, 32) : 'default',
    bio: typeof o.bio === 'string' ? o.bio.slice(0, 200) : '',
    updatedAt: typeof o.updatedAt === 'number' && Number.isFinite(o.updatedAt) ? o.updatedAt : 0,
  }
}

export const useApp = create<AppState>((set) => ({
  identity: null,
  friends: load<Friend[]>(FRIENDS_KEY, []).map((f) => ({
    ...f,
    online: false,
    displayName: shapeStoredName(f.displayName, f.userId),
  })),
  requests: load<FriendRequest[]>(REQUESTS_KEY, []).map((r) => ({
    ...r,
    displayName: shapeStoredName(r.displayName, r.userId),
  })),
  recent: load<RecentRemoval[]>(RECENT_KEY, []).map((r) => ({
    ...r,
    displayName: shapeStoredName(r.displayName, r.userId),
  })),
  selectedFriend: null,
  messages: load<Record<string, ChatMessage[]>>(MESSAGES_KEY, {}),
  typing: {},
  typingName: {},
  drafts: load<Record<string, string>>(DRAFTS_KEY, {}),
  lastRead: load<Record<string, number>>(LASTREAD_KEY, {}),
  reactions: load<AppState['reactions']>(REACTIONS_KEY, {}),
  pins: load<AppState['pins']>(PINS_KEY, {}),
  files: load<AppState['files']>(FILES_KEY, {}),
  settings: {
    tenorKey: '',
    micId: '',
    speakerId: '',
    turnUrl: '',
    turnUser: '',
    turnPass: '',
    hideIp: false,
    defaultTurn: true,
    theme: 'light' as const,
    accent: null as string | null,
    lockEnabled: false,
    lockHash: null as string | null,
    lockSalt: null as string | null,
    soundPack: 'default' as const,
    customSounds: {},
    notifications: true,
    hideConnectionInfo: false,
    autostart: false,
    bgMode: 'standard' as const,
    bgBlur: 14,
    bgAscii: 'drift' as const,
    language: 'system' as const,
    ...shapeStoredSettings(load<Partial<Settings>>(SETTINGS_KEY, {})),
    // Wallpaper: dedicated key, with a one-time migration from the old spot
    // inside the settings JSON (bgImage loaded above is legacy-only).
    bgImage: (() => {
      const legacy = load<Partial<Settings>>(SETTINGS_KEY, {}).bgImage ?? null
      if (legacy && !localStorage.getItem(BGIMAGE_KEY)) {
        try { localStorage.setItem(BGIMAGE_KEY, JSON.stringify(legacy)) } catch { /* keep in memory */ }
      }
      return load<string | null>(BGIMAGE_KEY, legacy)
    })(),
  },
  selectedGroup: null,
  selectedServer: null,
  servers: load<Record<string, ServerInfo>>(SERVERS_KEY, {}),
  groups: load<Record<string, GroupInfo>>(GROUPS_KEY, {}),
  groupOnline: {},
  gkeys: load<AppState['gkeys']>(GKEYS_KEY, { my: {}, peers: {} }),
  fkeys: load<Record<string, string>>(FKEYS_KEY, {}),
  voice: { call: null, channel: null, muted: false, deafened: false, sharing: false, camOn: false, participants: [], videosRev: 0 },
  availableUpdate: null,
  peerPings: {},
  setPeerPing: (friendId, ms) =>
    set((s) => {
      const prev = s.peerPings[friendId]
      // null (peer offline / no reading) clears the value outright.
      const next = ms === null ? null : { ms, ts: Date.now() }
      if (!next) {
        if (!prev) return s
        const rest = { ...s.peerPings }
        delete rest[friendId]
        return { peerPings: rest }
      }
      return { peerPings: { ...s.peerPings, [friendId]: next } }
    }),
  toasts: [],
  pushToast: (t) =>
    set((s) => {
      const now = Date.now()
      // Repeat arrivals for the same chat collapse into the existing entry
      // with a count (3 new messages), instead of stacking or vanishing.
      if (t.chatKey) {
        const idx = s.toasts.findIndex(
          (x) => x.chatKey === t.chatKey && now - (x.at ?? 0) < 10000,
        )
        if (idx >= 0) {
          const next = [...s.toasts]
          const cur = next[idx]
          next[idx] = { ...t, id: cur.id, count: (cur.count ?? 1) + 1, at: now }
          return { toasts: next }
        }
      }
      // No doubles: same title+body anywhere in the stack within 10 s.
      // (Live msg + history-offer races, targeted + broadcast friend-request
      // knocks ~5 s apart, and reconnect replays all land here.) Repeat hits
      // bump the count and re-arm the timer instead of vanishing — a repeated
      // failure the user never sees is worse than a stack entry.
      const dupIdx = s.toasts.findIndex(
        (x) => x.title === t.title && x.body === t.body && now - (x.at ?? 0) < 10000,
      )
      if (dupIdx >= 0) {
        const next = [...s.toasts]
        const cur = next[dupIdx]
        next[dupIdx] = { ...cur, count: (cur.count ?? 1) + 1, at: now }
        return { toasts: next }
      }
      return {
        toasts: [...s.toasts.slice(-3), { ...t, count: t.count ?? 1, id: `${now}-${Math.random().toString(36).slice(2)}`, at: now }],
      }
    }),
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  peerProfileTick: 0,
  bumpPeerProfileTick: () => set((s) => ({ peerProfileTick: s.peerProfileTick + 1 })),
  profile: shapeProfile(load<unknown>(PROFILE_KEY, null)),
  setProfile: (p) =>
    set((s) => {
      // Every save bumps the version so peers can tell newer shows from
      // stale/duplicate replays (same bytes re-sent must not clobber edits).
      // Strictly monotonic: same-ms saves still order correctly.
      const next = shapeProfile({ ...s.profile, ...p, updatedAt: Math.max(Date.now(), s.profile.updatedAt + 1) })
      try {
        localStorage.setItem(PROFILE_KEY, JSON.stringify(next))
      } catch {
        // storage full — session keeps it in memory
      }
      return { profile: next }
    }),
  favorites: load<Record<string, number>>(FAVORITES_KEY, {}),
  toggleFavorite: (userId) =>
    set((s) => {
      const next = { ...s.favorites }
      if (next[userId]) delete next[userId]
      else next[userId] = Date.now()
      return { favorites: next }
    }),
  setIdentity: (identity) => set({ identity }),
  addFriend: (f) =>
    set((s) =>
      s.friends.some((x) => x.userId === f.userId)
        ? s
        : { friends: [...s.friends, f] },
    ),
  removeFriend: (userId) =>
    set((s) => {
      const favorites = { ...s.favorites }
      delete favorites[userId]
      return {
        friends: s.friends.filter((f) => f.userId !== userId),
        selectedFriend: s.selectedFriend === userId ? null : s.selectedFriend,
        favorites,
      }
    }),
  renameFriend: (userId, displayName) =>
    set((s) => {
      // Defensive: hello-driven renames arrive peer-controlled.
      const clean = shapeDisplayName(displayName) || shortUid(userId)
      return {
        friends: s.friends.map((f) =>
          f.userId === userId && f.displayName !== clean
            ? { ...f, displayName: clean }
            : f,
        ),
      }
    }),
  setOnline: (userId, online) =>
    set((s) => ({
      friends: s.friends.map((f) =>
        f.userId === userId ? { ...f, online } : f,
      ),
    })),
  upsertRequest: (r) =>
    set((s) => {
      if (s.friends.some((f) => f.userId === r.userId)) return s
      const existing = s.requests.find((x) => x.userId === r.userId)
      // An outgoing request is OUR pending add — a duplicate incoming knock
      // must not overwrite it (mutual-add race would strand the handshake).
      if (existing && existing.direction === 'out' && r.direction === 'in') {
        return s
      }
      const rest = s.requests.filter((x) => x.userId !== r.userId)
      return { requests: [...rest, r] }
    }),
  removeRequest: (userId) =>
    set((s) => ({ requests: s.requests.filter((r) => r.userId !== userId) })),
  rememberRecent: (r) =>
    set((s) => ({
      recent: [...s.recent.filter((x) => x.userId !== r.userId), r].slice(-MAX_RECENT),
    })),
  dropRecent: (userId) =>
    set((s) => ({ recent: s.recent.filter((r) => r.userId !== userId) })),
  selectFriend: (selectedFriend) =>
    set((s) => {
      if (!selectedFriend) return { selectedFriend }
      const chat = s.messages[selectedFriend] ?? []
      const maxTs = chat.reduce((m, x) => Math.max(m, x.ts), 0)
      return {
        selectedFriend,
        selectedGroup: null,
        selectedServer: null,
        lastRead: { ...s.lastRead, [selectedFriend]: Math.max(s.lastRead[selectedFriend] ?? 0, maxTs, Date.now()) },
      }
    }),
  selectGroup: (selectedGroup) =>
    set((s) => {
      if (!selectedGroup) return { selectedGroup }
      const key = groupChatKey(selectedGroup)
      const chat = s.messages[key] ?? []
      const maxTs = chat.reduce((m, x) => Math.max(m, x.ts), 0)
      // NOTE: keeps selectedServer — channels are selected through it.
      return {
        selectedGroup,
        selectedFriend: null,
        lastRead: { ...s.lastRead, [key]: Math.max(s.lastRead[key] ?? 0, maxTs, Date.now()) },
      }
    }),
  selectServer: (selectedServer) =>
    set({ selectedServer, selectedFriend: null, selectedGroup: null }),
  upsertServer: (info) =>
    set((s) => ({ servers: { ...s.servers, [info.id]: info } })),
  removeServer: (serverId) =>
    set((s) => {
      const servers = { ...s.servers }
      delete servers[serverId]
      return {
        servers,
        selectedServer: s.selectedServer === serverId ? null : s.selectedServer,
      }
    }),
  upsertGroup: (g) =>
    set((s) => ({ groups: { ...s.groups, [g.id]: g } })),
  removeGroup: (groupId) =>
    set((s) => {
      const groups = { ...s.groups }
      delete groups[groupId]
      return {
        groups,
        selectedGroup: s.selectedGroup === groupId ? null : s.selectedGroup,
      }
    }),
  setGroupOnline: (groupId, online) =>
    set((s) => ({ groupOnline: { ...s.groupOnline, [groupId]: online } })),
  setTypingName: (chatKey, name) =>
    set((s) => ({ typingName: { ...s.typingName, [chatKey]: name } })),
  setMyChain: (groupId, key, seq) =>
    set((s) => ({ gkeys: { ...s.gkeys, my: { ...s.gkeys.my, [groupId]: { key, seq } } } })),
  setPeerChain: (groupId, userId, key, seq) =>
    set((s) => ({
      gkeys: {
        ...s.gkeys,
        peers: {
          ...s.gkeys.peers,
          [groupId]: { ...(s.gkeys.peers[groupId] ?? {}), [userId]: { key, seq } },
        },
      },
    })),
  dropGroupKeys: (groupId) =>
    set((s) => {
      const my = { ...s.gkeys.my }
      delete my[groupId]
      const peers = { ...s.gkeys.peers }
      delete peers[groupId]
      return { gkeys: { my, peers } }
    }),
  setGenv: (chatKey, id, genv) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [chatKey]: (s.messages[chatKey] ?? []).map((m) =>
          m.id === id ? { ...m, genv } : m,
        ),
      },
    })),
  setFileKey: (fileId, sealed) =>
    set((s) => ({ fkeys: { ...s.fkeys, [fileId]: sealed } })),
  dropFileKey: (fileId) =>
    set((s) => {
      if (!(fileId in s.fkeys)) return s
      const fkeys = { ...s.fkeys }
      delete fkeys[fileId]
      return { fkeys }
    }),
  setVoice: (v) => set((s) => ({ voice: { ...s.voice, ...v } })),
  setParticipants: (participants) =>
    set((s) => ({ voice: { ...s.voice, participants } })),
  bumpVideosRev: () =>
    set((s) => ({ voice: { ...s.voice, videosRev: s.voice.videosRev + 1 } })),
  resetVoice: () =>
    set({ voice: { call: null, channel: null, muted: false, deafened: false, sharing: false, camOn: false, participants: [], videosRev: 0 } }),
  setAvailableUpdate: (availableUpdate) => set({ availableUpdate }),
  dismissUpdate: () => set({ availableUpdate: null }),
  upsertMessage: (m) =>
    set((s) => {
      const chat = s.messages[m.friendId] ?? []
      const i = chat.findIndex((x) => x.id === m.id)
      let next: ChatMessage[]
      if (i === -1) {
        next = [...chat, m].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1))
      } else if (m.rev > chat[i].rev) {
        // Last-writer-wins; keep my local delivery status on my own messages.
        const keep =
          chat[i].mine && (chat[i].status === 'delivered' || m.status === 'queued')
            ? chat[i].status
            : m.status
        next = [...chat]
        next[i] = { ...m, status: keep }
      } else {
        return s
      }
      if (next.length > MAX_STORED_PER_CHAT)
        next = next.slice(next.length - MAX_STORED_PER_CHAT)
      return { messages: { ...s.messages, [m.friendId]: next } }
    }),
  setStatus: (friendId, id, status) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [friendId]: (s.messages[friendId] ?? []).map((m) =>
          m.id === id ? { ...m, status } : m,
        ),
      },
    })),
  markDelivered: (friendId, id) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [friendId]: (s.messages[friendId] ?? []).map((m) =>
          m.id === id && m.mine ? { ...m, status: 'delivered' } : m,
        ),
      },
    })),
  setTyping: (friendId, ts) =>
    set((s) => ({ typing: { ...s.typing, [friendId]: ts } })),
  setDraft: (friendId, draft) =>
    set((s) => ({ drafts: { ...s.drafts, [friendId]: draft } })),
  markRead: (friendId) =>
    set((s) => ({
      lastRead: { ...s.lastRead, [friendId]: Date.now() },
    })),
  setReaction: (friendId, msgId, userId, emoji) =>
    set((s) => {
      const chat = s.reactions[friendId] ?? {}
      const entry = { ...(chat[msgId] ?? {}) }
      if (emoji) entry[userId] = emoji
      else delete entry[userId]
      return {
        reactions: { ...s.reactions, [friendId]: { ...chat, [msgId]: entry } },
      }
    }),
  setPin: (friendId, msgId, pinned) =>
    set((s) => {
      const cur = s.pins[friendId] ?? []
      const next = pinned
        ? cur.includes(msgId)
          ? cur
          : [...cur, msgId]
        : cur.filter((id) => id !== msgId)
      return { pins: { ...s.pins, [friendId]: next } }
    }),
  setFileProgress: (fileId, t) =>
    set((s) => ({ files: { ...s.files, [fileId]: t } })),
  markFileReady: (fileId) =>
    set((s) => {
      const cur = s.files[fileId]
      if (!cur) return s
      return {
        files: { ...s.files, [fileId]: { ...cur, received: cur.total, ready: true } },
      }
    }),
  setTenorKey: (tenorKey) =>
    set((s) => ({ settings: { ...s.settings, tenorKey } })),
  setSettings: (patch) =>
    set((s) => ({ settings: { ...s.settings, ...patch } })),
}))

// Persist friends + requests + messages + drafts + read markers.
useApp.subscribe((s) => {
  // Per-key guards: one oversized value (a big message history, file chunks)
  // must not stop the others. Previously a single quota error aborted the
  // whole block, silently dropping every write after it — settings included,
  // which is how background choices could vanish across restarts.
  const put = (k: string, v: unknown) => {
    try {
      localStorage.setItem(k, JSON.stringify(v))
    } catch {
      // Storage full for this key — it just keeps its previous value.
    }
  }
  put(FRIENDS_KEY, s.friends)
  put(REQUESTS_KEY, s.requests)
  put(RECENT_KEY, s.recent)
  put(FAVORITES_KEY, s.favorites)
  const trimmed: Record<string, ChatMessage[]> = {}
  for (const [k, v] of Object.entries(s.messages))
    trimmed[k] = v.slice(-MAX_STORED_PER_CHAT)
  put(MESSAGES_KEY, trimmed)
  put(DRAFTS_KEY, s.drafts)
  put(LASTREAD_KEY, s.lastRead)
  put(REACTIONS_KEY, s.reactions)
  put(PINS_KEY, s.pins)
  put(FILES_KEY, s.files)
  // Settings without the wallpaper blob (stored separately, above).
  put(SETTINGS_KEY, { ...s.settings, bgImage: null })
  put(BGIMAGE_KEY, s.settings.bgImage)
  put(GROUPS_KEY, s.groups)
  put(GKEYS_KEY, s.gkeys)
  put(FKEYS_KEY, s.fkeys)
  put(SERVERS_KEY, s.servers)
})

export function unreadCount(  messages: ChatMessage[] | undefined,
  lastRead: number | undefined,
): number {
  if (!messages || messages.length === 0) return 0
  const mark = lastRead ?? 0
  let n = 0
  for (const m of messages)
    if (!m.mine && !m.deleted && m.ts > mark) n++
  return n
}

/** Convenience for components: mark a chat read outside event handlers. */
export function markReadNow(friendId: string): void {
  useApp.getState().markRead(friendId)
}
