import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Activity,
  Bell,
  Globe,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  User,
  Volume2,
  X,
  Languages,
  type LucideIcon,
} from 'lucide-react'
import { exportIdentity, importIdentity, renameIdentity } from '../lib/identity'
import { exportBackup, importBackup } from '../lib/backup'
import { getVoice } from '../lib/session'
import { checkForUpdates } from '../lib/updater'
import { clearCustomSound, importCustomSound, playSound } from '../lib/sound'
import { qrSvg as renderQrSvg } from '../lib/qr'
import { toastSuccess } from '../lib/feedback'
import { useApp, type SoundEvent } from '../store/app'
import { hashPin, pinValid, randomSalt, verifyPin } from '../lib/applock'
import { ensureNotifyPermission } from '../lib/notify'
import { resolveLocale, translate, type LangSetting } from '../lib/i18n'
import ConnectionDoctor from './ConnectionDoctor'
import FeedbackModal from './FeedbackModal'

interface DeviceOption {
  id: string
  label: string
}

const SOUND_EVENTS: Array<{ id: SoundEvent; label: string }> = [
  { id: 'message', label: 'New message' },
  { id: 'request', label: 'Friend request' },
  { id: 'ring', label: 'Incoming call' },
  { id: 'join', label: 'Voice join' },
  { id: 'leave', label: 'Voice leave' },
  { id: 'send', label: 'Message sent' },
]

type SectionId =
  | 'profile'
  | 'sounds'
  | 'notifications'
  | 'startup'
  | 'voice'
  | 'network'
  | 'security'
  | 'gifs'
  | 'updates'
  | 'connection'
  | 'language'

const SECTIONS: Array<{ id: SectionId; label: string; icon: LucideIcon }> = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'sounds', label: 'Sounds', icon: Volume2 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'language', label: 'Language', icon: Languages },
  { id: 'startup', label: 'Startup', icon: Power },
  { id: 'voice', label: 'Voice & calls', icon: Mic },
  { id: 'network', label: 'Network relay', icon: Globe },
  { id: 'security', label: 'Security', icon: ShieldCheck },
  { id: 'gifs', label: 'GIFs', icon: ImageIcon },
  { id: 'updates', label: 'Updates', icon: RefreshCw },
  { id: 'connection', label: 'Connection', icon: Activity },
]

// Vertical rail, grouped like every chat app people know: account stuff
// up top, app behavior in the middle, plumbing at the bottom.
const NAV_GROUPS: Array<{ heading: string; items: typeof SECTIONS }> = [
  {
    heading: 'My account',
    items: SECTIONS.filter((s) => s.id === 'profile'),
  },
  {
    heading: 'App',
    items: SECTIONS.filter((s) =>
      ['sounds', 'notifications', 'language', 'startup', 'gifs', 'updates'].includes(s.id),
    ),
  },
  {
    heading: 'Chat',
    items: SECTIONS.filter((s) => s.id === 'voice'),
  },
  {
    heading: 'Advanced',
    items: SECTIONS.filter((s) => ['network', 'security', 'connection'].includes(s.id)),
  },
]

// Toggle switch (NN/g-style): slider + accent color, immediate effect,
// keyboard-operable like a native checkbox.
function Switch({
  on,
  onChange,
  label,
  disabled,
}: {
  on: boolean
  onChange: (on: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => void onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-40 ${
        on ? 'bg-rascal-accent' : 'bg-rascal-el hover:bg-rascal-el'
      }`}
    >
      <span
        className={`absolute start-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform duration-200 ${on ? 'translate-x-[22px] rtl:-translate-x-[22px]' : ''}`}
      />
    </button>
  )
}

// One setting row: label + note on the left, control on the right.
function Row({ label, note, control }: { label: string; note?: string; control: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-rascal-el">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{label}</div>
        {note && <div className="mt-0.5 text-xs leading-relaxed text-rascal-dim">{note}</div>}
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  )
}

// Card section with icon heading.
function Section({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: LucideIcon
  title: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div>
      <div className="flex items-center gap-2">
        <Icon size={15} className="text-rascal-accent-text" />
        <h3 className="text-sm font-semibold">{title}</h3>
      </div>
      {hint && <p className="mt-1 text-xs leading-relaxed text-rascal-dim">{hint}</p>}
      <div className="mt-2 rounded-xl border border-rascal-line bg-rascal-bg/50 p-1.5">{children}</div>
    </div>
  )
}

export default function SettingsModal({ onClose }: { onClose: () => void }) {
  const settings = useApp((s) => s.settings)
  const setSettings = useApp((s) => s.setSettings)
  const setTenorKey = useApp((s) => s.setTenorKey)
  const [section, setSection] = useState<SectionId>('profile')
  const [keyInput, setKeyInput] = useState(settings.tenorKey)
  const [saved, setSaved] = useState(false)
  // App-lock PIN flow (Security section).
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [curPin, setCurPin] = useState('')
  const [lockMsg, setLockMsg] = useState<string | null>(null)
  const [mics, setMics] = useState<DeviceOption[]>([])
  const [speakers, setSpeakers] = useState<DeviceOption[]>([])
  const [turnUrl, setTurnUrl] = useState(settings.turnUrl)
  const [turnUser, setTurnUser] = useState(settings.turnUser)
  const [turnPass, setTurnPass] = useState(settings.turnPass)
  const [soundFor, setSoundFor] = useState<SoundEvent | null>(null)
  const [soundBusy, setSoundBusy] = useState(false)
  const [soundErr, setSoundErr] = useState<string | null>(null)
  const [updateState, setUpdateState] = useState<string | null>(null)
  const [appVersion, setAppVersion] = useState<string>('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let live = true
    void navigator.mediaDevices
      ?.enumerateDevices()
      .then((devs) => {
        if (!live) return
        const m: DeviceOption[] = []
        const sp: DeviceOption[] = []
        for (const d of devs) {
          const label = d.label || `${d.kind} ${m.length + sp.length + 1}`
          if (d.kind === 'audioinput') m.push({ id: d.deviceId, label })
          else if (d.kind === 'audiooutput') sp.push({ id: d.deviceId, label })
        }
        setMics(m)
        setSpeakers(sp)
      })
      .catch(() => {})
    void import('@tauri-apps/api/app')
      .then(async ({ getVersion }) => {
        try {
          const v = await getVersion()
          if (live) setAppVersion(v)
        } catch {
          // browser dev — no version
        }
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])

  function flashSaved() {
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  async function toggleAutostart(on: boolean) {
    setSettings({ autostart: on })
    try {
      const plugin = await import('@tauri-apps/plugin-autostart')
      if (on) await plugin.enable()
      else await plugin.disable()
    } catch {
      // desktop-only; the preference is still stored
    }
  }

  async function checkUpdates() {
    setUpdateState('Checking...')
    setUpdateState(await checkForUpdates(true))
  }

  async function onSoundFile(files: FileList | null) {
    if (!files || files.length === 0 || !soundFor) return
    setSoundBusy(true)
    setSoundErr(null)
    try {
      await importCustomSound(soundFor, files[0])
      flashSaved()
    } catch (e) {
      setSoundErr(e instanceof Error ? e.message : 'Import failed.')
    } finally {
      setSoundBusy(false)
      setSoundFor(null)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const sel =
    'w-full rounded-md border border-rascal-line bg-rascal-bg px-3 py-1.5 text-sm outline-none focus:border-rascal-primary'

  const activeSection = SECTIONS.find((s) => s.id === section)

  function saveVoice() {
    setSettings({ turnUrl: turnUrl.trim(), turnUser: turnUser.trim(), turnPass })
    getVoice()?.setSpeaker(useApp.getState().settings.speakerId)
    flashSaved()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="card-pop flex h-[100dvh] max-h-none w-full max-w-5xl flex-col overflow-hidden rounded-none border border-rascal-line bg-rascal-panel shadow-raised sm:h-auto sm:max-h-[88vh] sm:flex-row sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <nav className="flex w-full shrink-0 gap-2 overflow-x-auto border-b border-rascal-line p-3 scroll-thin sm:w-60 sm:flex-col sm:overflow-y-auto sm:gap-0 sm:border-b-0 sm:border-r">
          {NAV_GROUPS.map(({ heading, items }) => (
            <div key={heading} className="contents sm:mb-3 sm:block">
              <p className="hidden px-3 pb-1 pt-2 text-[11px] text-rascal-dim sm:block">
                {heading}
              </p>
              {items.map(({ id, label, icon: Icon }) => {
                const active = section === id
                return (
                  <button
                    key={id}
                    onClick={() => setSection(id)}
                    className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-start text-sm transition-colors sm:w-full sm:gap-3 sm:rounded-xl sm:px-3 sm:py-2.5 sm:whitespace-normal ${
                      active
                        ? 'bg-rascal-accent-soft font-semibold text-rascal-accent-text'
                        : 'text-rascal-dim hover:bg-rascal-side hover:text-rascal-text'
                    }`}
                  >
                    <Icon size={16} className={active ? '' : 'text-rascal-dim'} />
                    {label}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center gap-2 border-b border-rascal-line px-5 py-3">
            <h2 className="text-base font-semibold">Settings</h2>
            {activeSection && (
              <span className="flex items-center gap-1.5 rounded-md bg-rascal-el px-2 py-1 text-xs text-rascal-dim">
                <activeSection.icon size={13} className="text-rascal-accent-text" />
                {activeSection.label}
              </span>
            )}
            <span className="flex-1" />
            {appVersion && (
              <span className="rounded bg-rascal-el px-1.5 py-0.5 font-mono text-[11px] text-rascal-dim">
                v{appVersion} beta
              </span>
            )}
            <button
              onClick={onClose}
              title="Close"
              aria-label="Close settings"
              className="rounded-md p-1.5 text-rascal-dim hover:bg-rascal-el hover:text-rascal-text"
            >
              <X size={16} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-6 scroll-thin">
            <div className="mx-auto w-full max-w-2xl space-y-6">
            {section === 'profile' && (
              <Section icon={User} title="Profile">
                <ProfileSection />
              </Section>
            )}

            {section === 'sounds' && (
              <Section icon={Volume2} title="Sounds" hint="Import your own wav/mp3/ogg clips (2 MB max) per event.">
                <div className="flex gap-2 p-1.5">
                  {(['default', 'silent'] as const).map((p) => (
                    <button
                      key={p}
                      onClick={() => setSettings({ soundPack: p })}
                      className={`flex-1 rounded-md border px-3 py-1.5 text-sm capitalize ${
                        settings.soundPack === p
                          ? 'border-rascal-accent bg-rascal-accent/15 font-semibold'
                          : 'border-rascal-line hover:border-rascal-dim'
                      }`}
                    >
                      {p === 'default' ? 'Default pack' : 'Silent'}
                    </button>
                  ))}
                </div>
                <input ref={fileRef} type="file" accept="audio/*,.wav,.mp3,.ogg" className="hidden" onChange={(e) => void onSoundFile(e.target.files)} />
                <div className="mt-1 space-y-0.5">
                  {SOUND_EVENTS.map((ev) => {
                    const custom = settings.customSounds[ev.id]
                    return (
                      <div key={ev.id} className="flex items-center gap-1 rounded-md px-2 py-1 hover:bg-rascal-el">
                        <span className="flex-1 text-xs">
                          {ev.label}
                          {custom && <span className="ms-2 text-[11px] text-rascal-accent-text">custom</span>}
                        </span>
                        <button
                          onClick={() => playSound(ev.id)}
                          title="Preview"
                          aria-label={`Preview ${ev.label}`}
                          className="rounded p-1.5 text-rascal-dim hover:bg-rascal-el hover:text-rascal-text"
                        >
                          <Play size={13} />
                        </button>
                        <button
                          onClick={() => {
                            setSoundFor(ev.id)
                            fileRef.current?.click()
                          }}
                          disabled={soundBusy}
                          title="Import your own sound (wav/mp3/ogg, 2 MB max)"
                          aria-label={`Import ${ev.label} sound`}
                          className="rounded p-1.5 text-rascal-dim hover:bg-rascal-el hover:text-rascal-text disabled:opacity-40"
                        >
                          <Upload size={13} />
                        </button>
                        {custom && (
                          <button
                            onClick={() => void clearCustomSound(ev.id).then(() => flashSaved())}
                            title="Back to default"
                            aria-label={`Reset ${ev.label} sound`}
                            className="rounded p-1.5 text-rascal-dim hover:bg-rascal-el hover:text-rascal-text"
                          >
                            <RotateCcw size={13} />
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
                {soundErr && <p className="mt-1 px-2 text-[11px] text-rascal-red">{soundErr}</p>}
              </Section>
            )}

            {section === 'notifications' && (
              <Section icon={Bell} title="Notifications">
                <Row
                  label="Message & call alerts"
                  note="Notify me about messages, requests, and missed calls."
                  control={
                    <Switch
                      on={settings.notifications}
                      onChange={(on) => {
                        setSettings({ notifications: on })
                        // Turning alerts on IS the user gesture browsers require
                        // before they will show the permission prompt.
                        if (on) void ensureNotifyPermission(true)
                      }}
                      label="Message and call alerts"
                    />
                  }
                />
              </Section>
            )}

            {section === 'language' && (
              <Section icon={Languages} title={translate(resolveLocale(settings.language), 'settings.language')}>
                <Row
                  label={translate(resolveLocale(settings.language), 'settings.language')}
                  note={translate(resolveLocale(settings.language), 'settings.languageHint')}
                  control={
                    <select
                      aria-label={translate(resolveLocale(settings.language), 'settings.language')}
                      data-testid="language-select"
                      value={settings.language}
                      onChange={(e) => setSettings({ language: e.target.value as LangSetting })}
                      className={sel}
                    >
                      <option value="system">{translate(resolveLocale(settings.language), 'settings.languageSystem')}</option>
                      <option value="en">{translate(resolveLocale(settings.language), 'settings.languageEn')}</option>
                      <option value="ar">{translate(resolveLocale(settings.language), 'settings.languageAr')}</option>
                    </select>
                  }
                />
              </Section>
            )}

            {section === 'startup' && (
              <Section icon={Power} title="Startup">
                <Row
                  label="Launch at login"
                  note="Start Rascals when I log in (desktop app)."
                  control={
                    <Switch
                      on={settings.autostart}
                      onChange={(on) => void toggleAutostart(on)}
                      label="Launch at login"
                    />
                  }
                />
              </Section>
            )}

            {section === 'voice' && (
              <Section icon={Mic} title="Voice and calls">
                <div className="space-y-2 p-1.5">
                  <div>
                    <label className="block text-xs text-rascal-dim">Microphone</label>
                    <select
                      value={settings.micId}
                      onChange={(e) => setSettings({ micId: e.target.value })}
                      className={`mt-1 ${sel}`}
                    >
                      <option value="">System default</option>
                      {mics.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-rascal-dim">Speaker</label>
                    <select
                      value={settings.speakerId}
                      onChange={(e) => {
                        setSettings({ speakerId: e.target.value })
                        getVoice()?.setSpeaker(e.target.value)
                      }}
                      className={`mt-1 ${sel}`}
                    >
                      <option value="">System default</option>
                      {speakers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </Section>
            )}

            {section === 'network' && (
              <Section
                icon={Globe}
                title="TURN relay (optional)"
                hint="Direct connections work for most networks. If calls never connect (strict NAT), add a TURN server - media stays end-to-end encrypted through it."
              >
                <div className="space-y-2 p-1.5">
                  <input
                    value={turnUrl}
                    onChange={(e) => setTurnUrl(e.target.value)}
                    placeholder="turn:host:3478"
                    className="w-full rounded-md border border-rascal-line bg-rascal-bg px-3 py-1.5 font-mono text-xs outline-none focus:border-rascal-primary"
                  />
                  <div className="flex gap-2">
                    <input
                      value={turnUser}
                      onChange={(e) => setTurnUser(e.target.value)}
                      placeholder="username"
                      className="flex-1 rounded-md border border-rascal-line bg-rascal-bg px-3 py-1.5 font-mono text-xs outline-none focus:border-rascal-primary"
                    />
                    <input
                      value={turnPass}
                      onChange={(e) => setTurnPass(e.target.value)}
                      type="password"
                      placeholder="credential"
                      className="flex-1 rounded-md border border-rascal-line bg-rascal-bg px-3 py-1.5 font-mono text-xs outline-none focus:border-rascal-primary"
                    />
                  </div>
                  <div className="rounded-xl px-1 py-1 hover:bg-rascal-el">
                    <Row
                      label="Built-in TURN relay"
                      note="Fallback TURN for strict NAT/firewalls, and what makes Hide-my-IP work with zero setup. It's a free public service (metered.ca Open Relay) - media stays end-to-end encrypted, but a third party could see connection metadata. Turn off if you want no third parties at all."
                      control={
                        <Switch
                          on={settings.defaultTurn}
                          onChange={(on) => setSettings({ defaultTurn: on })}
                          label="Built-in TURN relay"
                          disabled={!!settings.turnUrl.trim() || !!turnUrl.trim()}
                        />
                      }
                    />
                  </div>
                  <div className="rounded-xl px-1 py-1 hover:bg-rascal-el">
                    <Row
                      label="Hide my IP from peers"
                      note="Relay everything through TURN. Without this, anyone you connect to can see your IP address - normal for calls and P2P apps, but good to know. Works with your own TURN above or the built-in relay."
                      control={
                        <Switch
                          on={settings.hideIp}
                          onChange={(on) => setSettings({ hideIp: on })}
                          label="Hide my IP from peers"
                          disabled={
                            !settings.defaultTurn && !turnUrl.trim() && !settings.turnUrl.trim()
                          }
                        />
                      }
                    />
                  </div>
                  <button
                    onClick={saveVoice}
                    className="w-full rounded-md bg-rascal-el px-3 py-1.5 text-sm font-semibold hover:bg-rascal-el"
                  >
                    {saved ? 'Saved' : 'Save voice settings'}
                  </button>
                </div>
              </Section>
            )}

            {section === 'security' && (
              <Section
                icon={ShieldCheck}
                title="Security"
                hint="Local-only protections, configured and stored on this PC."
              >
                <div className="space-y-2 p-1.5">
                  {settings.lockEnabled && settings.lockHash && settings.lockSalt ? (
                    <>
                      <div className="rounded-xl px-1 py-1 hover:bg-rascal-el">
                        <Row
                          label="App lock is on"
                          note="A PIN is required every time Rascals starts."
                          control={
                            <Switch
                              on={settings.lockEnabled}
                              onChange={(on) => setSettings({ lockEnabled: on })}
                              label="App lock"
                            />
                          }
                        />
                      </div>
                      <input
                        type="password"
                        value={curPin}
                        onChange={(e) => setCurPin(e.target.value)}
                        placeholder="Current PIN"
                        className={`mt-1 ${sel}`}
                        aria-label="Current PIN"
                      />
                      <div className="flex gap-2">
                        <input
                          type="password"
                          value={pin}
                          onChange={(e) => setPin(e.target.value)}
                          placeholder="New PIN (4-16 chars)"
                          className="flex-1 rounded-md border border-rascal-line bg-rascal-bg px-3 py-1.5 text-sm outline-none focus:border-rascal-primary"
                          aria-label="New PIN"
                        />
                        <button
                          onClick={() => {
                            setLockMsg(null)
                            if (!pinValid(pin)) {
                              setLockMsg('PIN must be 4-16 characters, no spaces.')
                              return
                            }
                            if (pin !== pin2) {
                              setLockMsg('PINs do not match.')
                              return
                            }
                            void (async () => {
                              const ok = await verifyPin(curPin, settings.lockSalt!, settings.lockHash!)
                              if (!ok) {
                                setLockMsg('Current PIN is wrong.')
                                return
                              }
                              const salt = randomSalt()
                              const hash = await hashPin(pin, salt)
                              setSettings({ lockHash: hash, lockSalt: salt })
                              setPin('')
                              setPin2('')
                              setCurPin('')
                              setLockMsg('PIN changed.')
                            })()
                          }}
                          className="rounded-md bg-rascal-el px-3 py-1.5 text-xs font-semibold hover:bg-rascal-el"
                        >
                          Change PIN
                        </button>
                        <input
                          type="password"
                          value={pin2}
                          onChange={(e) => setPin2(e.target.value)}
                          placeholder="Repeat"
                          className="flex-1 rounded-md border border-rascal-line bg-rascal-bg px-3 py-1.5 text-sm outline-none focus:border-rascal-primary"
                          aria-label="Repeat new PIN"
                        />
                        <button
                          onClick={() => {
                            setLockMsg(null)
                            void (async () => {
                              const ok = await verifyPin(curPin, settings.lockSalt!, settings.lockHash!)
                              if (!ok) {
                                setLockMsg('Current PIN is wrong.')
                                return
                              }
                              setSettings({ lockEnabled: false, lockHash: null, lockSalt: null })
                              setPin('')
                              setPin2('')
                              setCurPin('')
                              setLockMsg('App lock removed.')
                            })()
                          }}
                          className="rounded-md bg-rascal-el px-3 py-1.5 text-xs font-semibold hover:bg-rascal-el"
                        >
                          Remove PIN
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <input
                        type="password"
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        placeholder="Choose a PIN (4-16 chars)"
                        className={`${sel}`}
                        aria-label="Choose a PIN"
                      />
                      <input
                        type="password"
                        value={pin2}
                        onChange={(e) => setPin2(e.target.value)}
                        placeholder="Repeat the PIN"
                        className={`${sel}`}
                        aria-label="Repeat the PIN"
                      />
                      <button
                        onClick={() => {
                          setLockMsg(null)
                          if (!pinValid(pin)) {
                            setLockMsg('PIN must be 4-16 characters, no spaces.')
                            return
                          }
                          if (pin !== pin2) {
                            setLockMsg('PINs do not match.')
                            return
                          }
                          void (async () => {
                            const salt = randomSalt()
                            const hash = await hashPin(pin, salt)
                            setSettings({ lockEnabled: true, lockHash: hash, lockSalt: salt })
                            setPin('')
                            setPin2('')
                            setLockMsg('App lock is on — Rascals will ask for this PIN on start.')
                          })()
                        }}
                        className="w-full rounded-md bg-rascal-accent px-3 py-1.5 text-sm font-semibold text-white"
                      >
                        Enable app lock
                      </button>
                    </>
                  )}
                  {lockMsg && <p className="px-1 text-[11px] text-rascal-dim">{lockMsg}</p>}
                  <p className="px-1 text-[11px] text-rascal-dim">
                    The PIN is stored as a salted hash on this machine only. There is no
                    recovery — losing the PIN means reinstalling Rascals (use Full backup
                    from Profile to keep your data).
                  </p>
                </div>
              </Section>
            )}

            {section === 'gifs' && (
              <Section
                icon={ImageIcon}
                title="GIFs"
                hint="GIF search needs a free Tenor key (developers.google.com/tenor). Stored only on this PC."
              >
                <div className="flex gap-2 p-1.5">
                  <input
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                    placeholder="Paste key or leave empty to disable GIFs"
                    className="flex-1 rounded-md border border-rascal-line bg-rascal-bg px-3 py-1.5 font-mono text-xs outline-none focus:border-rascal-primary"
                  />
                  <button
                    onClick={() => {
                      setTenorKey(keyInput.trim())
                      flashSaved()
                    }}
                    className="rounded-md bg-rascal-accent px-3 py-1.5 text-sm font-semibold text-white"
                  >
                    {saved ? 'Saved' : 'Save'}
                  </button>
                </div>
              </Section>
            )}

            {section === 'updates' && (
              <Section icon={RefreshCw} title="Updates">
                <div className="p-1.5">
                  <p className="px-1 text-xs text-rascal-dim">
                    {appVersion ? `Rascals v${appVersion}` : 'Rascals (browser preview - updates arrive by reloading the page)'}
                  </p>
                  <button
                    onClick={() => void checkUpdates()}
                    className="mt-2 w-full rounded-md bg-rascal-el px-3 py-1.5 text-sm font-semibold hover:bg-rascal-el"
                  >
                    Check for updates
                  </button>
                  {updateState && <p className="mt-1 px-1 text-[11px] text-rascal-dim">{updateState}</p>}
                </div>
              </Section>
            )}

            {section === 'connection' && <ConnectionSection />}

            <p className="border-t border-rascal-line pt-3 text-xs text-rascal-dim">
              Attachments are stored encrypted in transit and at rest in this PC's IndexedDB.
            </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

type Diag = ReturnType<typeof import('../lib/session').diagnostics>

// ── App background ────────────────────────────────────────────────────────
// Four looks behind the whole window. Acrylic is the real Windows/macOS
// effect: the window goes truly transparent and the desktop shows through,
// blurred by the OS — no dim layer. Browsers and Linux (no compositor blur)
// fall back to CSS blobs. Panels stay readable in every mode (App.tsx
// applies the glass classes; the canvas modes render in AppBackground).

function PhonePairCard() {
  const [qrSvg, setQrSvg] = useState<string | null>(null)
  const [url, setUrl] = useState('')
  // Desktop app: URL of its own built-in phone server (null = not running).
  const [phoneUrl, setPhoneUrl] = useState<string | null>(null)
  const [phoneBusy, setPhoneBusy] = useState(false)
  const [phoneErr, setPhoneErr] = useState<string | null>(null)
  const isDesktopApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
  const [pairing, setPairing] = useState(false)
  const [status, setStatus] = useState<{ phase: 'waiting' | 'sending' | 'done' | 'error'; progress?: number; detail?: string } | null>(null)
  // The URL the phone should open: our built-in server (desktop app) or the
  // address this webapp is already hosted at (plain browser).
  const [appUrl, setAppUrl] = useState('')
  // ONE pairing code per card lifetime: the QR never switches under the
  // user (0.1.54 and before swapped the code the moment "Pair" was pressed,
  // so a phone that had just scanned the plain URL had to start over).
  const linkKeyRef = useRef<string | null>(null)
  const stopSenderRef = useRef<(() => void) | null>(null)
  // Every transport event lands here: server-side IP sightings (the phone
  // server reports who is knocking), direct-line arm/claims, P2P states.
  const [logs, setLogs] = useState<string[]>([])

  const addLog = useCallback((line: string) => {
    setLogs((l) => [...l.slice(-6), `${new Date().toLocaleTimeString()} ${line}`])
  }, [])

  useEffect(() => () => stopSenderRef.current?.(), [])

  async function armDirectLine(urlOverride?: string) {
    const key = linkKeyRef.current
    // Callers pass the URL explicitly: right after starting the server the
    // appUrl state has not updated yet, and arming silently skipped meant
    // the phone polled /pair/status forever with armed:false.
    const url = urlOverride ?? appUrl
    if (!key || !isDesktopApp || !url) {
      addLog('direct line not armed — pairing code or server URL missing')
      return
    }
    try {
      const payload = await exportBackup()
      if (!payload) throw new Error('could not serialize your data')
      await (await import('@tauri-apps/api/core')).invoke('phone_pair_arm', { key, payload })
      addLog('direct line armed — the QR now also carries the account')
    } catch (e) {
      addLog(`direct line unavailable (${e instanceof Error ? e.message : String(e)}) — P2P only`)
    }
  }

  async function ensurePairingQr(base: string) {
    const { createPairingLink, runPairingSender } = await import('../lib/pairing')
    const link = createPairingLink(base || undefined, linkKeyRef.current ?? undefined)
    linkKeyRef.current = link.key
    setUrl(link.url)
    try {
      setQrSvg(await renderQrSvg(link.url))
    } catch {
      // QR is decorative — the URL text below always carries the link.
    }
    if (!stopSenderRef.current) {
      // Arm immediately: the code on screen is live from the start, and it
      // STAYS the same across re-arms ("Pair again" reuses this exact key).
      stopSenderRef.current = runPairingSender(link.key, (s) => {
        setStatus(s)
        if (s.phase === 'done' || s.phase === 'error') setPairing(false)
      })
      setPairing(true)
      setStatus(null)
    }
    await armDirectLine(base || undefined)
  }

  useEffect(() => {
    if (!isDesktopApp) return
    let unlisten: (() => void) | null = null
    void import('@tauri-apps/api/event')
      .then(({ listen }) =>
        listen<{ ip: string; msg: string; ts: number }>('phone-pair-log', (e) => {
          addLog(`${e.payload.msg} (${e.payload.ip})`)
          if (e.payload.msg.includes('claim served')) {
            // The served copy of the backup is now stale — re-arm quietly
            // with fresh data so a second phone gets the latest state.
            window.setTimeout(() => void armDirectLine(), 3000)
          }
        }),
      )
      .then((fn) => {
        unlisten = fn
      })
      .catch(() => {})
    return () => unlisten?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDesktopApp, addLog])

  useEffect(() => {
    if (isDesktopApp) {
      // The server keeps running across settings sessions — restore its URL.
      void import('@tauri-apps/api/core')
        .then(({ invoke }) => invoke<string | null>('phone_server_status'))
        .then((u) => {
          if (u) {
            setAppUrl(u)
            void ensurePairingQr(u)
          }
        })
        .catch(() => {})
      return
    }
    const origin = window.location.origin + window.location.pathname
    setAppUrl(origin)
    void ensurePairingQr(origin)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDesktopApp])

  async function togglePhoneServer() {
    setPhoneBusy(true)
    setPhoneErr(null)
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      if (phoneUrl) {
        stopSenderRef.current?.()
        stopSenderRef.current = null
        setPairing(false)
        setStatus(null)
        await invoke('phone_server_stop')
        setPhoneUrl(null)
      } else {
        const u = await invoke<string>('phone_server_start')
        setPhoneUrl(u)
        setAppUrl(u)
        await ensurePairingQr(u)
      }
    } catch (e) {
      setPhoneErr(e instanceof Error ? e.message : String(e))
    } finally {
      setPhoneBusy(false)
    }
  }

  async function startPairing() {
    // Re-arm with the SAME code — the QR on screen never changes.
    stopSenderRef.current?.()
    stopSenderRef.current = null
    setStatus(null)
    setPairing(true)
    const { createPairingLink, runPairingSender } = await import('../lib/pairing')
    const link = createPairingLink(appUrl || undefined, linkKeyRef.current ?? undefined)
    linkKeyRef.current = link.key
    stopSenderRef.current = runPairingSender(link.key, (s) => {
      setStatus(s)
      if (s.phase === 'done' || s.phase === 'error') setPairing(false)
    })
    await armDirectLine(appUrl || undefined)
  }

  const pairUi = (
    <>
      <div className="mt-2 flex items-start gap-3">
            <div
              className="h-[120px] w-[120px] shrink-0 rounded-md bg-white p-2 [&>svg]:h-full [&>svg]:w-full"
              // QR generated locally from the one-time pairing link — no
              // network call, and it never changes while this card lives.
              dangerouslySetInnerHTML={{ __html: qrSvg ?? '' }}
              aria-label="QR code with one-time pairing link"
              role="img"
            />
            {pairing ? (
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-rascal-dim">
                  This one code stays live. Scan it with the phone camera — the
                  app opens and receives your whole account from this device:
                  identity, friends, servers and chats. Nothing goes through a
                  server.
                </p>
                {status && (
                  <p
                    data-testid="pairing-status"
                    className={`mt-2 text-xs font-semibold ${
                      status.phase === 'error' ? 'text-rascal-amber' : status.phase === 'done' ? 'text-rascal-green' : 'text-rascal-text'
                    }`}
                  >
                    {status.phase === 'waiting' && 'Waiting for your phone…'}
                    {status.phase === 'sending' && `Sending — ${Math.round((status.progress ?? 0) * 100)}%`}
                    {status.phase === 'done' && 'Done — account copied to your phone.'}
                    {status.phase === 'error' && status.detail}
                  </p>
                )}
                {status?.phase === 'sending' && (
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-rascal-el">
                    <div
                      className="h-full rounded-full bg-rascal-accent transition-colors duration-200"
                      style={{ width: `${Math.round((status.progress ?? 0) * 100)}%` }}
                    />
                  </div>
                )}
                <p className="mt-2 truncate font-mono text-[11px] text-rascal-dim">{url}</p>
              </div>
            ) : (
              <div className="min-w-0 flex-1">
                {/* Final pairing states must stay visible after pairing ends —
                    the v0.1.48 give-up message used to vanish instantly here
                    because setPairing(false) unmounted the status line. */}
                {status?.phase === 'error' && (
                  <p data-testid="pairing-status" className="mb-2 text-xs font-semibold text-rascal-amber">
                    {status.detail}
                  </p>
                )}
                {status?.phase === 'done' && (
                  <p data-testid="pairing-status" className="mb-2 text-xs font-semibold text-rascal-green">
                    Done — account copied to your phone.
                  </p>
                )}
                <ol className="list-decimal space-y-1 ps-4 text-[11px] text-rascal-dim">
                  <li>Point your phone's camera at the QR — pairing arms itself.</li>
                  <li>
                    The phone chooses: take this computer's account, or set up
                    as new. Identity, friends, servers and chats stream straight
                    from this PC — no backup file, no server.
                  </li>
                  <li>Same Tailscale/LAN network required — pairing travels P2P.</li>
                </ol>
                <button
                  data-testid="pair-phone-button"
                  onClick={() => void startPairing()}
                  className="mt-2 rounded-md bg-rascal-accent px-3 py-1.5 text-xs font-semibold text-white shadow-panel transition-colors duration-150 ease-smooth hover:brightness-110"
                >
                  {status?.phase === 'error' ? 'Pair again — same QR' : 'Pair my phone'}
                </button>
              </div>
            )}
          </div>
          {!pairing && url && (
            <p className="mt-2 truncate font-mono text-[11px] text-rascal-dim">{url}</p>
          )}
  </>
  )

  return (
    <div data-testid="phone-pair" className="rounded-md border border-rascal-line p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">Open on your phone</p>
        {isDesktopApp && (
          <button
            data-testid="phone-server-toggle"
            onClick={() => void togglePhoneServer()}
            disabled={phoneBusy}
            className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ease-smooth disabled:opacity-50 ${
              phoneUrl
                ? 'bg-rascal-el text-rascal-text hover:bg-rascal-el'
                : 'bg-rascal-accent text-white shadow-panel hover:brightness-110'
            }`}
          >
            {phoneBusy ? 'Working…' : phoneUrl ? 'Stop phone server' : 'Start phone server'}
          </button>
        )}
      </div>
      {isDesktopApp ? (
        <>
          <p className="mt-1 text-[11px] text-rascal-dim">
            {phoneUrl
              ? 'Serving the web app from this PC — over your tailnet (100.x…) or LAN. One responsive app: phones get the mobile layout, desktops the desktop layout. Scan the QR, then choose “this computer’s account” to pair the same account.'
              : 'Runs a tiny built-in web server on this PC and points the QR at it over Tailscale/LAN — one responsive web app (mobile layout on phones, desktop on desktops), no manual hosting. The phone must be on the same tailnet or Wi-Fi.'}
          </p>
          {phoneErr && (
            <p data-testid="phone-server-error" className="mt-1 text-[11px] text-rascal-amber">
              {phoneErr}
            </p>
          )}
          {phoneUrl && pairUi}
          {logs.length > 0 && (
            <div
              data-testid="pair-log"
              className="mt-2 rounded-md bg-black/30 p-2 font-mono text-[11px] leading-relaxed text-rascal-dim"
            >
              {logs.map((line, i) => (
                <div key={i} className="truncate">{line}</div>
              ))}
            </div>
          )}
        </>
      ) : (
        pairUi
      )}
    </div>
  )
}

function ConnectionSection() {
  const hideConnectionInfo = useApp((s) => s.settings.hideConnectionInfo)
  const setSettings = useApp((s) => s.setSettings)
  const [diag, setDiag] = useState<Diag>(null)
  const [copied, setCopied] = useState(false)
  const [reconnectMsg, setReconnectMsg] = useState<string | null>(null)
  const [reconnecting, setReconnecting] = useState(false)

  function refresh() {
    void import('../lib/session').then(({ diagnostics }) => {
      try {
        setDiag(diagnostics())
      } catch {
        setDiag(null)
      }
    })
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(refresh, [])

  const connected = diag?.relays.filter((r) => r.state === 'connected').length ?? 0
  const total = diag?.relays.length ?? 0

  async function copy() {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify({ when: new Date().toISOString(), ...diag }, null, 2),
      )
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard unavailable
    }
  }

  async function reconnect() {
    if (reconnecting) return
    setReconnecting(true)
    setReconnectMsg(null)
    try {
      const { resetConnection } = await import('../lib/session')
      setReconnectMsg(await resetConnection())
      refresh()
    } catch {
      setReconnectMsg('Reconnect hit a snag — try again.')
    } finally {
      setReconnecting(false)
    }
  }

  return (
    <Section
      icon={Activity}
      title="Connection"
      hint={
        diag
          ? `Signaling: ${connected}/${total} relays connected. ` +
            `Lobby peers: ${diag.lobbyPeers}. DM rooms: ${diag.dmRooms} (${diag.dmPeers} peers). ` +
            `Groups: ${diag.groupRooms} (${diag.groupPeers}). Servers: ${diag.serverRooms}.`
          : 'Gathering connection info...'
      }
    >
      <div className="space-y-2 p-1.5">
        <Row
          label="Hide connection help"
          note="Hide Connection doctor and hints like relay/firewall problems."
          control={
            <Switch
              on={hideConnectionInfo}
              onChange={(on) => setSettings({ hideConnectionInfo: on })}
              label="Hide connection help"
            />
          }
        />
        {!hideConnectionInfo && <ConnectionDoctor />}
        <PhonePairCard />
        {diag && diag.relays.length > 0 && (
          <div className="max-h-32 space-y-0.5 overflow-y-auto rounded-md border border-rascal-line p-2 scroll-thin">
            {diag.relays.map((r) => (
              <div key={r.url} className="flex items-center gap-2 font-mono text-[11px]">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    r.state === 'connected' ? 'bg-rascal-green' : r.state === 'connecting' ? 'bg-rascal-amber' : 'bg-rascal-red'
                  }`}
                />
                <span className="truncate text-rascal-dim">{r.url}</span>
              </div>
            ))}
          </div>
        )}
        {diag && connected === 0 && (
          <p className="text-[11px] text-rascal-amber">
            No signaling relays reachable. Friend requests and calls cannot connect until at
            least one turns green — check your internet/firewall/VPN, then press Refresh.
          </p>
        )}
        <div className="flex gap-2">
          <button
            onClick={refresh}
            className="flex-1 rounded-md bg-rascal-el px-3 py-1.5 text-sm font-semibold hover:bg-rascal-el"
          >
            Refresh
          </button>
          <button
            onClick={() => void reconnect()}
            disabled={reconnecting}
            title="Rejoin lobby + all chat rooms and re-announce (fixes stuck invites/presence without restarting)"
            className="flex-1 rounded-md bg-rascal-accent/20 px-3 py-1.5 text-sm font-semibold text-rascal-accent-text hover:bg-rascal-accent/30 disabled:opacity-40"
          >
            {reconnecting ? 'Reconnecting…' : 'Reconnect'}
          </button>
          <button
            onClick={() => void copy()}
            disabled={!diag}
            className="flex-1 rounded-md bg-rascal-el px-3 py-1.5 text-sm font-semibold hover:bg-rascal-el disabled:opacity-40"
          >
            {copied ? 'Copied' : 'Copy diagnostics'}
          </button>
        </div>
        {reconnectMsg && <p className="text-[11px] text-rascal-dim">{reconnectMsg}</p>}
      </div>
    </Section>
  )
}

function ProfileSection() {
  const identity = useApp((s) => s.identity)
  const setIdentity = useApp((s) => s.setIdentity)
  const [name, setName] = useState(identity?.name ?? '')
  const [msg, setMsg] = useState<string | null>(null)
  const [backup, setBackup] = useState<string | null>(null)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  if (!identity) return null

  async function saveName() {
    setMsg(null)
    const updated = await renameIdentity(name).catch(() => null)
    if (!updated) {
      setMsg('Name cannot be empty.')
      return
    }
    setIdentity(updated)
    setMsg('Name updated everywhere (your keys never change).')
  }

  async function showBackup() {
    setMsg(null)
    const text = await exportIdentity().catch(() => null)
    if (!text) {
      setMsg('No identity to back up.')
      return
    }
    setBackup(text)
  }

  async function doImport(files: FileList | null) {
    if (!files || files.length === 0) return
    setMsg(null)
    setBackup(null)
    try {
      const text = await files[0].text()
      // Accepts both identity-only exports and full backups.
      const res = await importBackup(text)
      if (!res.ok) {
        setMsg(res.error ?? 'That file is not a valid Rascals backup.')
        return
      }
      if (res.summary?.startsWith('Identity')) {
        const id = await importIdentity(text).catch(() => null)
        if (id) setIdentity(id)
      }
      setMsg(res.summary ?? 'Backup restored.')
    } catch {
      setMsg('Could not read that file.')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function downloadFullBackup() {
    setMsg(null)
    const text = await exportBackup().catch(() => null)
    if (!text) {
      setMsg('No identity to back up.')
      return
    }
    try {
      const blob = new Blob([text], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `rascals-backup-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      setMsg('Full backup saved (identity, contacts, servers, chats, keys). Keep it private!')
      toastSuccess('Backup downloaded', 'Keep the file private — it contains your secret key.')
    } catch {
      setMsg('Download failed — use "Back up identity" instead.')
    }
  }

  async function copyBackup() {
    if (!backup) return
    try {
      await navigator.clipboard.writeText(backup)
      setMsg('Backup copied - paste it somewhere safe (it holds your secret key).')
    } catch {
      setMsg('Clipboard unavailable - select the text manually.')
    }
  }

  return (
    <div className="space-y-2 p-1.5">
      <div>
        <label className="block text-xs text-rascal-dim" htmlFor="rascals-display-name-settings">
          Display name (change anytime)
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="rascals-display-name-settings"
            name="displayName"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void saveName()}
            autoComplete="name"
            spellCheck={false}
            type="text"
            className="flex-1 rounded-md border border-rascal-line bg-rascal-bg px-3 py-1.5 text-sm outline-none focus:border-rascal-primary"
          />
          <button
            onClick={() => void saveName()}
            className="rounded-md bg-rascal-accent px-3 py-1.5 text-sm font-semibold text-white"
          >
            Save
          </button>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          onClick={() => void showBackup()}
          title="Show your identity backup text (contains your secret key - keep it private)"
          className="flex-1 rounded-md bg-rascal-el px-3 py-1.5 text-xs font-semibold hover:bg-rascal-el"
        >
          Back up identity
        </button>
        <button
          onClick={() => void downloadFullBackup()}
          title="Download everything: identity, contacts, servers, chats, keys"
          className="flex-1 rounded-md bg-rascal-accent px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
        >
          Full backup
        </button>
        <button
          onClick={() => fileRef.current?.click()}
          title="Restore from a backup file (identity or full)"
          className="flex-1 rounded-md bg-rascal-el px-3 py-1.5 text-xs font-semibold hover:bg-rascal-el"
        >
          Restore backup
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void doImport(e.target.files)} />
      </div>
      <button
        onClick={() => setFeedbackOpen(true)}
        className="mt-3 flex w-full items-center gap-2 rounded-lg border border-rascal-line px-3 py-2.5 text-start text-xs font-semibold text-rascal-text transition-colors hover:bg-rascal-el"
      >
        <MessageSquare size={14} strokeWidth={1.75} />
        Send feedback
        <span className="flex-1 text-end text-[11px] font-normal text-rascal-muted">Copy or download a report</span>
      </button>
      {feedbackOpen && <FeedbackModal onClose={() => setFeedbackOpen(false)} />}      {backup && (
        <div>
          <textarea
            readOnly
            value={backup}
            rows={4}
            onFocus={(e) => e.target.select()}
            className="w-full rounded-md border border-rascal-line bg-rascal-bg p-2 font-mono text-[11px] outline-none"
          />
          <button onClick={() => void copyBackup()} className="mt-1 text-xs text-rascal-dim underline underline-offset-2 hover:text-rascal-text">
            copy to clipboard
          </button>
        </div>
      )}
      {msg && <p className="text-[11px] text-rascal-dim">{msg}</p>}
    </div>
  )
}
