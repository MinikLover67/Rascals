import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, House, Lock, MessageSquare, Plus, Server, Upload, User, Users } from 'lucide-react'
import ChangelogModal from './components/ChangelogModal'
import ChatPanel from './components/ChatPanel'
import CreateServerModal from './components/CreateServerModal'
import CustomizeModal from './components/CustomizeModal'
import FriendsPanel from './components/FriendsPanel'
import FriendsView from './components/FriendsView'
import IncomingCallModal from './components/IncomingCallModal'
import LogoMark from './components/LogoMark'
import { DotsLoader } from './components/Loaders'
import ProfileCard from './components/ProfileCard'
import ServerChannels from './components/ServerChannels'
import SettingsModal from './components/SettingsModal'
import { useStoredImage } from './components/useStoredImage'
import TitleBar from './components/TitleBar'
import Toasts from './components/Toasts'
import UpdateBanner from './components/UpdateBanner'
import VoiceBar from './components/VoiceBar'
import { LockScreen } from './components/LockScreen'
import { ensureIdentity, type Identity } from './lib/identity'
import { encodeInvite } from './lib/invite'
import { emitDropFiles } from './lib/dropfiles'
import { getVoice, startSession, stopSession } from './lib/session'
import { checkForUpdates } from './lib/updater'
import { useIsMobile } from './lib/useIsMobile'
import { pairingKeyFromUrl } from './lib/pairing'
import { groupChatKey, useApp } from './store/app'
import { isRTL, resolveLocale, translate } from './lib/i18n'

function Onboarding({ onDone }: { onDone: (id: Identity) => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [welcome, setWelcome] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // Peak-End moment: identity creation is the biggest step a new user takes
  // — give it a beat of celebration before landing in the app.
  function celebrate(id: Identity, displayName: string) {
    setWelcome(displayName)
    window.setTimeout(() => onDone(id), 1800)
  }

  async function create() {
    if (!name.trim()) return
    setBusy(true)
    setError(null)
    try {
      const id = await ensureIdentity(name.trim())
      if (id) celebrate(id, name.trim())
      else setError('Could not create identity. Please try again.')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function restore(files: FileList | null) {
    if (!files || files.length === 0) return
    setBusy(true)
    setError(null)
    try {
      const { importBackup } = await import('./lib/backup')
      const result = await importBackup(await files[0].text())
      if (!result.ok) {
        setError(result.error ?? 'That file is not a valid Rascals backup.')
        return
      }
      // importBackup restores localStorage; reload so every module re-reads it.
      window.location.reload()
      return
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  if (welcome !== null) {
    return (
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-8">
        <div className="relative w-full max-w-md rounded-2xl border border-rascal-line bg-rascal-panel p-8 text-center shadow-panel">
          <div className="card-pop mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rascal-accent text-2xl font-semibold text-white shadow-panel">
            {welcome.slice(0, 1).toUpperCase()}
          </div>
          <h1 className="card-pop mt-4 text-xl font-semibold">You're in, {welcome}</h1>
          <p className="mt-2 text-sm text-rascal-dim">
            Your identity lives only on this device — nothing to sign up for,
            nobody to hand it over to.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex flex-1 items-center justify-center overflow-hidden p-8">
      <div className="relative w-full max-w-md rounded-2xl border border-rascal-line bg-rascal-panel p-8 shadow-panel">
        <div className="mb-4 flex items-center gap-3">
          {/* the mark carries its own dark tile now — no wrapper chip needed */}
          <LogoMark size={64} className="shrink-0" />
          <div>
            <h1 className="text-2xl font-semibold">Welcome to Rascals</h1>
            <p className="text-xs text-rascal-dim">Private P2P chat — no accounts, no servers</p>
          </div>
        </div>
        <p className="text-sm text-rascal-dim">
          Private peer-to-peer chat. No accounts, no message server — your
          identity is a keypair stored only on this PC.
        </p>
        <p className="mt-2 rounded-md bg-rascal-amber/10 px-3 py-1.5 text-xs text-rascal-amber">
          Beta: still testing, bugs to fix. Report issues on GitHub.
        </p>
        <label className="mt-6 block text-xs text-rascal-dim" htmlFor="rascals-display-name">
          Display name
        </label>
        <input
          id="rascals-display-name"
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && create()}
          placeholder="e.g. minik"
          data-testid="onboard-name"
          autoComplete="name"
          spellCheck={false}
          type="text"
          className="mt-2 w-full rounded-xl border border-rascal-line bg-rascal-bg px-3 py-2 text-sm outline-none transition-colors duration-150 ease-smooth focus:border-rascal-primary"
        />
        {error && <p className="mt-3 text-sm text-rascal-red">{error}</p>}
        <button
          onClick={create}
          disabled={busy || !name.trim()}
          data-testid="onboard-create"
          className="mt-4 w-full rounded-xl bg-rascal-accent px-3 py-2 text-sm font-semibold text-white shadow-panel transition-colors duration-150 ease-smooth disabled:opacity-40"
        >
          {busy ? 'Creating identity…' : 'Create my identity'}
        </button>
        <div className="mt-3 text-center">
          <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void restore(e.target.files)} />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="text-xs text-rascal-dim underline underline-offset-2 hover:text-rascal-text disabled:opacity-40"
          >
            or restore from a backup file
          </button>
        </div>
      </div>
    </div>
  )
}

function MainPanel() {
  const friends = useApp((s) => s.friends)
  const groups = useApp((s) => s.groups)
  const servers = useApp((s) => s.servers)
  const selectedFriend = useApp((s) => s.selectedFriend)
  const selectedGroup = useApp((s) => s.selectedGroup)
  const selectedServer = useApp((s) => s.selectedServer)
  const friend = friends.find((f) => f.userId === selectedFriend)
  const group = selectedGroup ? groups[selectedGroup] : undefined
  const server = selectedServer ? servers[selectedServer] : undefined

  if (group) {
    return <ChatPanel chatKey={groupChatKey(selectedGroup as string)} />
  }

  if (friend) {
    return <ChatPanel chatKey={friend.userId} />
  }

  if (server) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-rascal-dim">
        <div>
          <p className="text-base font-semibold text-rascal-text">{server.name}</p>
          <p className="mx-auto mt-2 max-w-md">
            {server.channels.length === 0
              ? 'No channels yet — add one from the channel list'
              : 'Pick a channel to start talking'}
          </p>
        </div>
      </div>
    )
  }

  return <FriendsView />
}

type MobileTab = 'chats' | 'friends' | 'servers' | 'profile'

/** Phone layout (below 640px): bottom tab bar in the thumb zone instead of
 *  the desktop rail + sidebar. Screens reuse the desktop panels. */
function MobileTabs({ tab, setTab }: { tab: MobileTab; setTab: (t: MobileTab) => void }) {
  const lang = useApp((s) => s.settings.language)
  const l = resolveLocale(lang)
  const tabs: Array<{ id: MobileTab; label: string; Icon: typeof MessageSquare }> = [
    { id: 'chats', label: translate(l, 'nav.chats'), Icon: MessageSquare },
    { id: 'friends', label: translate(l, 'nav.friends'), Icon: Users },
    { id: 'servers', label: translate(l, 'nav.servers'), Icon: Server },
    { id: 'profile', label: translate(l, 'nav.profile'), Icon: User },
  ]
  return (
    <nav aria-label="Mobile" data-testid="mobile-tabbar" className="flex shrink-0 border-t border-rascal-line bg-rascal-panel pb-[env(safe-area-inset-bottom)]">
      {tabs.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          data-testid={`mobile-tab-${id}`}
          aria-pressed={tab === id}
          onClick={() => setTab(id)}
          className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] transition-transform active:scale-[.96] ${tab === id ? 'font-semibold text-rascal-accent-text' : 'text-rascal-muted'}`}
        >
          <span className={`grid place-items-center rounded-full px-4 py-1 ${tab === id ? 'bg-rascal-accent-soft' : ''}`}>
            <Icon size={20} strokeWidth={1.75} />
          </span>
          {label}
        </button>
      ))}
    </nav>
  )
}

function MobileServers() {
  const servers = useApp((s) => s.servers)
  const selectedGroup = useApp((s) => s.selectedGroup)
  const selectServer = useApp((s) => s.selectServer)
  const [openId, setOpenId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const list = Object.values(servers).sort((a, b) => a.createdAt - b.createdAt)
  const open = openId ? servers[openId] : undefined
  if (open) {
    const inChannel = open.channels.some((c) => c.id === selectedGroup)
    if (inChannel && selectedGroup) return <ChatPanel chatKey={groupChatKey(selectedGroup)} />
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <button type="button" onClick={() => setOpenId(null)} className="flex h-11 shrink-0 items-center gap-1 border-b border-rascal-line bg-rascal-panel px-3 text-sm font-medium text-rascal-dim">
          <ChevronLeft size={17} /> Servers
        </button>
        <ServerChannels serverId={open.id} />
      </div>
    )
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-3 scroll-thin">
      <div className="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.05em] text-rascal-muted">Your servers</div>
      {list.length === 0 && (
        <div className="px-3 py-8 text-center">
          <p className="text-sm font-medium">No servers yet</p>
          <p className="mx-auto mt-1 max-w-[260px] text-xs leading-relaxed text-rascal-dim">Servers are little communities with channels. Start one, or join with an invite code from a friend.</p>
          <button type="button" onClick={() => setCreating(true)} className="mt-4 min-h-11 rounded-md bg-rascal-accent px-4 text-sm font-semibold text-white active:scale-[.98]">Create a server</button>
        </div>
      )}
      {creating && <CreateServerModal onClose={() => setCreating(false)} onCreated={() => setCreating(false)} />}
      <div className="space-y-1">
        {list.map((s) => (
          <button key={s.id} type="button" onClick={() => { selectServer(s.id); setOpenId(s.id) }} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-rascal-el active:scale-[.99]">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-rascal-el text-[13px] font-semibold text-rascal-accent-text">{s.name.slice(0, 2).toUpperCase()}</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{s.name}</span><span className="block text-xs text-rascal-muted">{s.channels.length} channels</span></span>
          </button>
        ))}
      </div>
    </div>
  )
}

function MobileProfile() {
  const identity = useApp((s) => s.identity)
  const profile = useApp((s) => s.profile)
  const [customizing, setCustomizing] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const avatarUrl = useStoredImage('avatar', profile.avatar?.id ?? null)
  const bannerUrl = useStoredImage('banner', profile.banner?.kind === 'image' ? profile.banner.id : null)
  if (!identity) return null
  const bannerStyle =
    profile.banner?.kind === 'image' && bannerUrl
      ? { backgroundImage: `url(${bannerUrl})`, backgroundSize: 'cover' as const, backgroundPosition: 'center' }
      : profile.banner?.kind === 'gradient'
        ? { background: profile.banner.value }
        : undefined
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4 scroll-thin">
      <ProfileCard testId="mobile-profile" name={identity.name} styleId={profile.nameStyle} avatarUrl={avatarUrl} mine bannerStyle={bannerStyle} primary={profile.themePrimary} accent={profile.themeAccent} bio={profile.bio} />
      <div className="mt-4 space-y-1 rounded-xl border border-rascal-line bg-rascal-panel p-1.5">
        <button type="button" onClick={() => setCustomizing(true)} className="flex min-h-12 w-full items-center justify-between rounded-lg px-3 text-left text-sm font-medium hover:bg-rascal-el active:scale-[.99]">Customize profile<span className="text-rascal-muted">›</span></button>
        <button type="button" onClick={() => setSettingsOpen(true)} className="flex min-h-12 w-full items-center justify-between rounded-lg px-3 text-left text-sm font-medium hover:bg-rascal-el active:scale-[.99]">Settings<span className="text-rascal-muted">›</span></button>
        <button
          type="button"
          data-testid="show-code"
          aria-label="Copy invite code"
          title={copied ? 'Copied' : 'Copy invite code'}
          onClick={() => {
            void navigator.clipboard?.writeText(encodeInvite(identity.userId, identity.name)).catch(() => {})
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1500)
          }}
          className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-3 text-start text-sm font-medium hover:bg-rascal-el active:scale-[.99]"
        >
          Invite code
          <span data-testid="invite-code" className="min-w-0 truncate font-mono text-[11px] text-rascal-muted">{encodeInvite(identity.userId, identity.name)}</span>
        </button>
      </div>
      {customizing && <CustomizeModal onClose={() => setCustomizing(false)} />}
      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
    </div>
  )
}

/** Slim IDE-style status bar (Qoder cue): presence/context left, E2EE + version right. */
function StatusBar() {
  const friends = useApp((s) => s.friends)
  const servers = useApp((s) => s.servers)
  const groups = useApp((s) => s.groups)
  const selectedFriend = useApp((s) => s.selectedFriend)
  const selectedGroup = useApp((s) => s.selectedGroup)
  const selectedServer = useApp((s) => s.selectedServer)
  const hideConnectionInfo = useApp((s) => s.settings.hideConnectionInfo)
  const lang = useApp((s) => s.settings.language)
  const l = resolveLocale(lang)
  const onlineCount = friends.filter((f) => f.online).length
  const context = selectedServer
    ? (servers[selectedServer]?.name ?? 'Server')
    : selectedGroup
      ? (groups[selectedGroup]?.name ?? 'Group')
      : selectedFriend
        ? (friends.find((f) => f.userId === selectedFriend)?.displayName ?? 'Chat')
        : 'Friends'
  return (
    <div
      data-testid="status-bar"
      className="flex h-7 shrink-0 items-center gap-3 border-t border-rascal-line bg-rascal-panel px-4 text-[11px] text-rascal-muted"
    >
      {!hideConnectionInfo && (
        <span className="flex shrink-0 items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${onlineCount > 0 ? 'bg-rascal-primary' : 'bg-rascal-muted'}`} aria-hidden="true" />
          <span className="num">{translate(l, 'status.onlineCount', { n: onlineCount })}</span>
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">{context}</span>
      <span className="flex shrink-0 items-center gap-1">
        <Lock size={11} strokeWidth={1.75} aria-hidden="true" />
        E2EE
      </span>
      <span className="num shrink-0 font-mono">v{__APP_VERSION__}</span>
    </div>
  )
}

function Rail({ onOpenSide }: { onOpenSide?: () => void }) {
  const servers = useApp((s) => s.servers)
  const selectedServer = useApp((s) => s.selectedServer)
  const selectServer = useApp((s) => s.selectServer)
  const [creating, setCreating] = useState(false)
  const list = Object.values(servers).sort((a, b) => a.createdAt - b.createdAt)
  const base = 'flex h-11 w-11 shrink-0 items-center justify-center transition-colors duration-150'
  const idle = 'rounded-[10px] text-rascal-dim hover:bg-rascal-el hover:text-rascal-text'
  const active = 'rounded-[10px] bg-rascal-accent text-white'

  return (
    <nav
      aria-label="Servers"
      className="flex w-16 shrink-0 flex-col items-center gap-2 overflow-y-auto border-r border-rascal-line bg-rascal-panel py-3 scroll-thin"
    >
      <button
        onClick={() => {
          selectServer(null)
          onOpenSide?.()
        }}
        title="Home - friends and groups"
        aria-label="Home"
        className={`${base} ${selectedServer === null ? active : idle}`}
      >
        <House size={20} strokeWidth={1.75} />
      </button>
      <div className="h-px w-6 shrink-0 bg-rascal-line" />
      {list.map((s) => (
        <button
          key={s.id}
          onClick={() => {
            selectServer(s.id)
            onOpenSide?.()
          }}
          title={s.name}
          aria-label={s.name}
          className={`${base} text-[12.5px] font-semibold tracking-[0.02em] ${
            selectedServer === s.id ? active : idle
          }`}
        >
          {s.name.slice(0, 2).toUpperCase()}
        </button>
      ))}
      <div className="h-px w-6 shrink-0 bg-rascal-line" />
      <button
        onClick={() => setCreating(true)}
        title="Create a server"
        aria-label="Create a server"
        className={`${base} rounded-[10px] border-[1.5px] border-dashed border-rascal-line text-rascal-muted hover:border-rascal-primary hover:text-rascal-primary`}
      >
        <Plus size={20} strokeWidth={1.75} />
      </button>
      {creating && (
        <CreateServerModal
          onClose={() => setCreating(false)}
          onCreated={() => setCreating(false)}
        />
      )}
    </nav>
  )
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const selectedServer = useApp((s) => s.selectedServer)
  if (selectedServer) {
    return (
      <div className="flex min-h-0 w-full flex-1 flex-col">
        <ServerChannels serverId={selectedServer} onNavigate={onNavigate} />
      </div>
    )
  }
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      <FriendsPanel onNavigate={onNavigate} />
    </div>
  )
}

export default function App() {
  const identity = useApp((s) => s.identity)
  const setIdentity = useApp((s) => s.setIdentity)
  const [ready, setReady] = useState(false)
  const isMobile = useIsMobile()
  const [mobileTab, setMobileTab] = useState<MobileTab>('friends')
  // A pairing QR opens the app with #pair=<key>: the phone decides what to
  // do there — take the computer's account or set up fresh. This works
  // regardless of whether THIS device already has an account: a phone that
  // onboarded once and then scanned a pairing QR used to silently ignore
  // the link (0.1.50-0.1.54 "pairing doesn't work" reports).
  const pairKey = ready ? pairingKeyFromUrl() : null
  // Auto-discovery (user request): a phone served by the computer's built-in
  // server polls /pair/status — if a pairing QR is armed on the PC, say so
  // even though no QR was scanned yet. The key stays in the QR.
  const [pcArmed, setPcArmed] = useState(false)
  // Optional PIN gate (Security settings). Unlock lives in memory only —
  // every fresh app start locks again. The P2P session keeps running while
  // locked, so background notifications still work; this gates the UI.
  const lockEnabled = useApp((s) => s.settings.lockEnabled)
  const lockHash = useApp((s) => s.settings.lockHash)
  const lockSalt = useApp((s) => s.settings.lockSalt)
  const language = useApp((s) => s.settings.language)
  const [appUnlocked, setAppUnlocked] = useState(false)
  const lockGate = lockEnabled && !!lockHash && !!lockSalt && !appUnlocked

  // Language + direction: 'system' follows the OS/browser; Arabic flips the
  // whole shell to RTL (logical CSS properties carry the mirroring).
  useEffect(() => {
    const loc = resolveLocale(language)
    document.documentElement.lang = loc
    document.documentElement.dir = isRTL(loc) ? 'rtl' : 'ltr'
  }, [language])

  // "Follow system" must track LIVE OS language changes, not just boot time.
  useEffect(() => {
    if (language !== 'system') return
    const onChange = () => {
      // Touch the store so every resolveLocale(…) consumer re-renders.
      useApp.setState({ settings: { ...useApp.getState().settings } })
      const loc = resolveLocale('system')
      document.documentElement.lang = loc
      document.documentElement.dir = isRTL(loc) ? 'rtl' : 'ltr'
    }
    window.addEventListener('languagechange', onChange)
    return () => window.removeEventListener('languagechange', onChange)
  }, [language])

  useEffect(() => {
    let cancelled = false
    ensureIdentity()
      .then((id) => {
        if (!cancelled && id) setIdentity(id)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [setIdentity])

  // Auto-discovery poll: only meaningful while this device has no account
  // yet (the onboarding phone). Stops the moment pairing or an account wins.
  useEffect(() => {
    if (!ready || identity || pairKey) return
    let cancelled = false
    const poll = () =>
      import('./lib/pairing')
        .then(({ detectHttpPairing }) => detectHttpPairing())
        .then((ok) => {
          if (!cancelled && ok) setPcArmed(true)
        })
        .catch(() => {})
    void poll()
    const iv = window.setInterval(() => void poll(), 5000)
    return () => {
      cancelled = true
      window.clearInterval(iv)
    }
  }, [ready, identity, pairKey])

  // Start / stop the P2P session with the identity's lifetime.
  useEffect(() => {
    if (!identity) return
    let cancelled = false
    startSession(identity).catch(() => {
      if (!cancelled) {
        // Signaling hiccup — session stays down; user can reload.
      }
    })
    return () => {
      cancelled = true
      stopSession()
    }
  }, [identity])

  // Exact FRONTEND-RASCALS.html light theme. Persisted Appearance values are
  // intentionally not applied anymore (custom accents caused red UI).
  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = 'light'
    root.style.removeProperty('--color-rascal-accent')
    root.style.removeProperty('--accent-ink')
    delete root.dataset.bgGlass
    delete root.dataset.bgAcrylic
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Escape returns to the chat list on mobile.
      if (e.key === 'Escape') setMobileTab('chats')
      // Ctrl+M: toggle mute while in voice.
      if ((e.ctrlKey || e.metaKey) && (e.key === 'm' || e.key === 'M')) {
        const v = useApp.getState().voice
        if (v.call || v.channel) {
          e.preventDefault()
          getVoice()?.setMuted(!v.muted)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    // Ask the OS for notification permission at boot, not at first message
    // (lazy asking can fail silently outside a user gesture — no toasts ever).
    void (async () => {
      try {
        const { ensureNotifyPermission } = await import('./lib/notify')
        await ensureNotifyPermission()
      } catch {
        // notifications stay best-effort
      }
    })()
  }, [])

  useEffect(() => {
    // Honor the auto-launch setting.
    const apply = useApp.getState().settings.autostart
    void import('@tauri-apps/plugin-autostart')
      .then(async ({ enable, disable, isEnabled }) => {
        try {
          if (apply && !(await isEnabled())) await enable()
          else if (!apply && (await isEnabled())) await disable()
        } catch {
          // plugin unavailable — ignore
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    // Silent update check at most once a day — the banner appears if needed.
    void checkForUpdates(false)
  }, [])

  // Whole-window file drop: anywhere on screen sends to the open chat.
  // Handlers live on `document` (not the React root) so drags that pass over
  // iframes or outside the app div are still seen — and a drop can NEVER
  // navigate the app to the dropped file, even during onboarding when no
  // identity exists yet.
  const [dragging, setDragging] = useState(false)
  const [dropHint, setDropHint] = useState(false)
  const hintTimer = useRef(0)
  const identityRef = useRef(identity)
  useEffect(() => {
    identityRef.current = identity
  }, [identity])
  // Reactive reads for the overlay copy only — the document-level handlers
  // read the store fresh at event time so they can never go stale.
  const dropFriends = useApp((s) => s.friends)
  const dropGroups = useApp((s) => s.groups)
  const dropSelFriend = useApp((s) => s.selectedFriend)
  const dropSelGroup = useApp((s) => s.selectedGroup)

  function dropChatKey(): string | null {
    if (dropSelGroup && dropGroups[dropSelGroup]) return groupChatKey(dropSelGroup)
    if (dropFriends.some((f) => f.userId === dropSelFriend)) return dropSelFriend
    return null
  }

  useEffect(() => {
    const hasFiles = (e: DragEvent): boolean => {
      try {
        return Array.from(e.dataTransfer?.types ?? []).includes('Files')
      } catch {
        return false
      }
    }
    const chatKeyForDrop = (): string | null => {
      const s = useApp.getState()
      if (s.selectedGroup && s.groups[s.selectedGroup]) return groupChatKey(s.selectedGroup)
      if (s.friends.some((f) => f.userId === s.selectedFriend)) return s.selectedFriend
      return null
    }
    let depth = 0
    let leaveTimer = 0
    const setActive = (on: boolean) => {
      setDragging(on)
      // CSS hook (index.css) so the composer pill can highlight itself as the
      // drop destination without extra React renders.
      if (on) document.documentElement.dataset.dropActive = '1'
      else delete document.documentElement.dataset.dropActive
    }
    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth += 1
      window.clearTimeout(leaveTimer)
      setActive(true)
    }
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e) && depth === 0) return
      // Must cancel the default or the browser navigates to the file instead.
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }
    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e) && depth === 0) return
      e.preventDefault()
      // Debounced: crossing child-element boundaries fires leave+enter in
      // quick succession — hiding on every leave made the overlay blink, and
      // nested browsing contexts can leave the count unbalanced (stuck).
      depth = Math.max(0, depth - 1)
      window.clearTimeout(leaveTimer)
      leaveTimer = window.setTimeout(() => {
        if (depth === 0) setActive(false)
      }, 120)
    }
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      // Always cancel the default, identity or not — otherwise the browser
      // navigates this window to the dropped file and the app is gone.
      e.preventDefault()
      depth = 0
      window.clearTimeout(leaveTimer)
      setActive(false)
      const files = e.dataTransfer?.files
      if (!files || files.length === 0) return
      if (!identityRef.current) return
      if (chatKeyForDrop()) {
        emitDropFiles(Array.from(files))
      } else {
        // Nowhere to send — say so briefly instead of swallowing the drop.
        setDropHint(true)
        window.clearTimeout(hintTimer.current)
        hintTimer.current = window.setTimeout(() => setDropHint(false), 2500)
      }
    }
    const onDragEnd = () => {
      // Drag cancelled (Escape) or ended outside the window: clear up.
      depth = 0
      window.clearTimeout(leaveTimer)
      setActive(false)
    }
    const onBlur = onDragEnd
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDragEnd()
    }
    document.addEventListener('dragenter', onDragEnter)
    document.addEventListener('dragover', onDragOver)
    document.addEventListener('dragleave', onDragLeave)
    document.addEventListener('drop', onDrop)
    document.addEventListener('dragend', onDragEnd)
    window.addEventListener('blur', onBlur)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('dragenter', onDragEnter)
      document.removeEventListener('dragover', onDragOver)
      document.removeEventListener('dragleave', onDragLeave)
      document.removeEventListener('drop', onDrop)
      document.removeEventListener('dragend', onDragEnd)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('keydown', onKey)
      window.clearTimeout(leaveTimer)
      delete document.documentElement.dataset.dropActive
    }
  }, [])

  // Mobile: opening a chat (from Friends or the chat list) shows the conversation.
  const effectiveMobileTab: MobileTab =
    isMobile && mobileTab === 'friends' && (dropSelFriend || dropSelGroup) ? 'chats' : mobileTab

  return (
    <div className="relative flex h-full flex-col bg-rascal-bg">
      <TitleBar />
      {dragging && (
        <div
          className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-rascal-accent/10 p-4"
          data-testid="drop-overlay"
        >
          {/* Inset dashed frame reads as "this whole window is the drop zone"
              without a fullscreen backdrop-blur repaint every drag frame. */}
          <span
            className={`absolute inset-3 rounded-2xl border-2 border-dashed transition-colors duration-150 ${
              dropChatKey() ? 'border-rascal-accent/70' : 'border-rascal-amber/70'
            }`}
          />
          <span
            className={`card-pop relative flex flex-col items-center gap-2 rounded-3xl border px-8 py-6 text-center shadow-panel ${
              dropChatKey()
                ? 'border-rascal-accent bg-rascal-panel'
                : 'border-rascal-amber bg-rascal-panel'
            }`}
          >
            <span className={`grid h-12 w-12 place-items-center rounded-full ${dropChatKey() ? 'bg-rascal-accent text-white' : 'bg-rascal-amber/20 text-rascal-amber'}`}>
              <Upload size={22} />
            </span>
            <span className="text-sm font-semibold text-rascal-text">
              {dropChatKey() ? 'Drop files to attach' : 'Open a chat first to send files'}
            </span>
            <span className="text-xs text-rascal-muted">
              {dropChatKey() ? 'They stage in the composer — Enter sends everything' : 'Then drop files anywhere on screen'}
            </span>
          </span>
        </div>
      )}
      {dropHint && (
        <div className="toast-in absolute bottom-16 start-1/2 z-50 -translate-x-1/2 rounded-xl bg-rascal-panel px-4 py-2 text-sm font-semibold shadow-panel rtl:translate-x-1/2" role="status">
          Open a chat first — then drop files anywhere to send them
        </div>
      )}
      {!ready ? (
        <div className="flex flex-1 items-center justify-center text-sm text-rascal-dim">
          Loading Rascals…
        </div>
      ) : pairKey ? (
        // A scanned pairing QR outranks the local account: the phone decides
        // there whether to take the computer's account or keep its own.
        <PairReceive pairKey={pairKey} hasIdentity={!!identity} />
      ) : identity ? (
        <>
          {lockGate && (
            <LockScreen
              salt={lockSalt}
              hash={lockHash}
              name={identity.name}
              onUnlock={() => setAppUnlocked(true)}
            />
          )}
          <UpdateBanner />
          <ChangelogModal appVersion={__APP_VERSION__} />
          <div className="relative flex min-h-0 flex-1">
            {!isMobile && (
              <>
                <Rail />
                <aside className="qoder-sidebar flex w-60 shrink-0 flex-col border-r border-rascal-line bg-rascal-panel">
                  <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-rascal-line px-4">
                    <LogoMark size={32} />
                    <span className="text-base font-bold tracking-[-0.02em]">Rascals</span>
                  </div>
                  <Sidebar />
                </aside>
              </>
            )}
            <main className="flex min-h-0 min-w-0 flex-1 flex-col">
              {isMobile ? (
                <>
                  {effectiveMobileTab === 'chats' ? (
                    dropSelFriend || dropSelGroup ? (
                      <MainPanel />
                    ) : (
                      <div className="bg-rascal-panel flex min-h-0 flex-1 flex-col">
                        <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-rascal-line px-4">
                          <LogoMark size={32} />
                          <span className="text-base font-bold tracking-[-0.02em]">Rascals</span>
                        </div>
                        <FriendsPanel mobile onNavigate={() => setMobileTab('friends')} />
                      </div>
                    )
                  ) : effectiveMobileTab === 'friends' ? (
                    <FriendsView />
                  ) : effectiveMobileTab === 'servers' ? (
                    <MobileServers />
                  ) : (
                    <MobileProfile />
                  )}
                  <StatusBar />
                  <VoiceBar />
                  <MobileTabs tab={effectiveMobileTab} setTab={setMobileTab} />
                </>
              ) : (
                <>
                  <MainPanel />
                  <StatusBar />
                </>
              )}
            </main>
          </div>
          {!isMobile && <VoiceBar />}
          <IncomingCallModal />
        </>
      ) : (
        <>
          {pcArmed && (
            <div
              data-testid="pair-available-banner"
              className="absolute start-1/2 top-4 z-50 -translate-x-1/2 rtl:translate-x-1/2 rounded-xl border border-rascal-line bg-rascal-panel px-4 py-2 text-center text-xs font-semibold text-rascal-text shadow-panel"
            >
              Your computer is ready to pair — scan the QR on the PC screen.
            </div>
          )}
          <Onboarding onDone={setIdentity} />
        </>
      )}
      {/* Mounted unconditionally: action feedback (errors, undo, call state)
          must be visible during onboarding and pairing too, not only once an
          identity exists. It renders null while the stack is empty. */}
      <Toasts />
    </div>
  )
}

// ── Phone-side pairing screen ──────────────────────────────────────────────
// Shown when the app was opened through a pairing QR (#pair=<key>): the
// whole account streams from the computer — no backup file to handle.

function PairReceive({ pairKey, hasIdentity }: { pairKey: string; hasIdentity: boolean }) {
  const [phase, setPhase] = useState<'idle' | 'connecting' | 'receiving' | 'saving' | 'celebrate' | 'error'>('idle')
  const [progress, setProgress] = useState(0)
  const [detail, setDetail] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [welcome, setWelcome] = useState('')
  // The user asked for visibility: every transport decision is logged on
  // screen — direct line found, claim served, P2P fallback, failures.
  const [log, setLog] = useState<string[]>([])
  const [directLine, setDirectLine] = useState(false)

  const addLog = (line: string) =>
    setLog((l) => [...l.slice(-5), `${new Date().toLocaleTimeString()} ${line}`])

  useEffect(() => {
    // Direct-line detection: this page may BE the computer's phone server.
    let dead = false
    void import('./lib/pairing').then(({ detectHttpPairing }) =>
      detectHttpPairing(),
    ).then((ok) => {
      if (dead) return
      setDirectLine(ok)
      if (ok) addLog('direct line to your computer found')
    })
    return () => {
      dead = true
    }
  }, [])

  async function receive() {
    // Honest states: tapping the button only starts LOOKING for the
    // computer — "Receiving 0%" would be a lie until the first chunk lands.
    setPhase('connecting')
    setDetail('')
    setErr(null)
    try {
      const { receivePairing, claimPairingHttp, clearPairingHash } = await import('./lib/pairing')
      const { importBackup } = await import('./lib/backup')
      const onStatus = (s: { phase: string; progress?: number; detail?: string }) => {
        if (s.phase === 'connecting') setDetail(s.detail ?? '')
        if (s.phase === 'receiving') {
          setProgress(s.progress ?? 0)
          setDetail(s.detail ?? '')
          setPhase('receiving')
        }
        if (s.phase === 'error') setErr(s.detail ?? 'Transfer failed.')
      }
      // The PC may arm the direct line after this phone started waiting
      // (e.g. Settings opened late) — poll for ~30s before relay fallback.
      let direct = directLine
      if (!direct) {
        const { detectHttpPairing } = await import('./lib/pairing')
        for (let i = 0; i < 30 && !direct; i++) {
          onStatus({ phase: 'connecting', detail: 'Looking for your computer… (checking the direct line)' })
          direct = await detectHttpPairing(2000)
          if (!direct) await new Promise((r) => setTimeout(r, 1000))
        }
        if (direct) setDirectLine(true)
      }
      let text: string
      if (direct) {
        try {
          text = await claimPairingHttp(pairKey, onStatus)
          addLog('account claimed over the direct line')
        } catch (httpErr) {
          addLog(`direct line refused: ${httpErr instanceof Error ? httpErr.message : 'failed'} — trying P2P`)
          text = await receivePairing(pairKey, onStatus)
        }
      } else {
        addLog('no direct line — using P2P over relays')
        text = await receivePairing(pairKey, onStatus)
      }
      setPhase('saving')
      const res = await importBackup(text)
      if (!res.ok) {
        setErr(res.error ?? 'Restore failed.')
        setPhase('error')
        return
      }
      // End-of-journey moment: greet the person by their own name before the
      // app reboots into the transferred account.
      const parsed = JSON.parse(text) as { identity?: { name?: string } }
      setWelcome(parsed.identity?.name ?? '')
      setPhase('celebrate')
      window.setTimeout(() => {
        // Storage now holds the PC's account; a reload boots straight into it.
        clearPairingHash()
        window.location.reload()
      }, 1600)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Transfer failed — try scanning the QR again.')
      setPhase('error')
    }
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="card-pop w-full max-w-sm p-6 text-center">
        <LogoMark size={40} className="mx-auto" />
        <h1 className="mt-3 text-lg font-semibold">
          {hasIdentity ? 'Replace this phone’s account?' : 'Pair with your computer'}
        </h1>
        <p className="mt-2 text-sm text-rascal-dim">
          {hasIdentity
            ? 'This phone already has its own account. Receiving replaces it with the computer’s account — identity, friends, servers and chats, streamed directly, nothing through a server.'
            : 'Rascals was opened through a pairing link. Your whole account — identity, friends, servers and chats — streams directly from the computer that showed the QR. Nothing goes through a server.'}
        </p>
        {phase === 'idle' && (
          <>
            <button
              data-testid="pair-receive-button"
              onClick={() => void receive()}
              className="mt-5 w-full rounded-xl bg-rascal-accent px-4 py-2.5 text-sm font-semibold text-white shadow-panel transition-colors duration-150 ease-smooth hover:brightness-110"
            >
              {hasIdentity ? 'Use my computer’s account' : 'Receive from my computer'}
            </button>
            <button
              data-testid="pair-new-device-button"
              onClick={() => {
                void import('./lib/pairing').then(({ clearPairingHash }) => clearPairingHash())
                window.location.reload()
              }}
              className="mt-2 w-full rounded-xl bg-rascal-el px-4 py-2.5 text-sm font-semibold text-rascal-text transition-colors duration-150 ease-smooth hover:bg-rascal-el"
            >
              {hasIdentity ? 'Keep this phone’s account' : 'Set up as new on this phone'}
            </button>
            {hasIdentity && (
              <p className="mt-3 text-[11px] text-rascal-dim">
                Keeping your account closes this pairing link.
              </p>
            )}
          </>
        )}
        {phase === 'idle' && directLine && (
          <p data-testid="pair-direct-line" className="mt-3 text-[11px] text-rascal-green">
            Direct line to your computer found — the transfer rides your
            Tailscale/LAN, no internet needed.
          </p>
        )}
        {log.length > 0 && (
          <div
            data-testid="pair-log"
            className="mt-3 rounded-md bg-black/30 p-2 text-left font-mono text-[11px] leading-relaxed text-rascal-dim"
          >
            {log.map((line, i) => (
              <div key={i} className="truncate">{line}</div>
            ))}
          </div>
        )}
        {phase === 'connecting' && (
          <div className="mt-5">
            <div className="flex justify-center"><DotsLoader /></div>
            <p className="mt-2 text-xs font-semibold">Looking for your computer…</p>
            {detail && <p className="mt-1 text-xs text-rascal-green">{detail}</p>}
            <p className="mt-2 text-[11px] leading-relaxed text-rascal-dim">
              Keep this screen open. On the computer, leave the pairing screen
              open too (Settings → Connection) — the transfer starts on its own
              once the data line is up (this can take half a minute).
            </p>
          </div>
        )}
        {phase === 'receiving' && (
          <div className="mt-5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-rascal-el">
              <div
                className="h-full rounded-full bg-rascal-accent transition-colors duration-200"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-rascal-dim">
              Receiving… {Math.round(progress * 100)}% {detail}
            </p>
          </div>
        )}
        {phase === 'saving' && (
          <p className="mt-5 text-sm font-semibold">Saving account…</p>
        )}
        {phase === 'celebrate' && (
          <div className="mt-5">
            <div className="card-pop mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rascal-accent text-2xl font-semibold text-white shadow-panel">
              {(welcome || '✓').slice(0, 1).toUpperCase()}
            </div>
            <p className="card-pop mt-3 text-base font-semibold">
              {welcome ? `You're all set, ${welcome}.` : 'Account received!'}
            </p>
            <p className="mt-1 text-xs text-rascal-dim">Opening your account…</p>
          </div>
        )}
        {phase === 'error' && (
          <div className="mt-5">
            <p className="text-sm text-rascal-amber">{err ?? 'Transfer failed — try scanning the QR again.'}</p>
            <button
              onClick={() => {
                void import('./lib/pairing').then(({ clearPairingHash }) => clearPairingHash())
                window.location.reload()
              }}
              className="mt-3 rounded-md bg-rascal-el px-3 py-1.5 text-xs font-semibold hover:bg-rascal-el"
            >
              Start fresh instead
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
