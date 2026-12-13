import { useRef, useState, type ReactNode } from 'react'
import {
  AlignLeft,
  Check,
  CircleUser,
  Palette,
  RectangleHorizontal,
  Type,
  Upload,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  BANNER_PRESETS,
  NAME_STYLES,
  nameStyleProps,
} from '../lib/namestyles'
import {
  dropAvatar,
  dropBanner,
  storeAvatar,
  storeBanner,
  type StoredImage,
} from '../lib/profile'
import { toastSuccess } from '../lib/feedback'
import { useApp } from '../store/app'
import Avatar from './Avatar'
import ProfileCard from './ProfileCard'
import { useStoredImage } from './useStoredImage'

/** Mild, preset-only customization: a few calm pairs, no pickers. */
const THEME_PRESETS = [
  { label: 'Meadow', from: '#255a41', to: '#80c776' },
  { label: 'Forest', from: '#3c4d3e', to: '#6b8f6e' },
  { label: 'Ocean', from: '#324e90', to: '#53a2c7' },
  { label: 'Rose', from: '#713b4b', to: '#c48a98' },
  { label: 'Sand', from: '#b45309', to: '#f2c14e' },
  { label: 'Grape', from: '#5b4a8a', to: '#9d8fd0' },
]
const NAME_STYLE_IDS = ['default', 'sunset', 'ocean', 'forest', 'gold', 'rose']

/** Same section pattern as SettingsModal: inline icon, hint, tinted box. */
function Section({ icon: Icon, title, hint, children }: { icon: LucideIcon; title: string; hint?: string; children: ReactNode }) {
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


export default function CustomizeModal({ onClose }: { onClose: () => void }) {
  const identity = useApp((s) => s.identity)
  const profile = useApp((s) => s.profile)
  const setProfile = useApp((s) => s.setProfile)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [savedFlash, setSavedFlash] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const avatarRef = useRef<HTMLInputElement>(null)
  const bannerRef = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState(() => profile)
  const sessionBlobs = useRef<Set<string>>(new Set())
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile)

  const avatarUrl = useStoredImage('avatar', draft.avatar?.id ?? null)
  const bannerUrl = useStoredImage(
    'banner',
    draft.banner?.kind === 'image' ? draft.banner.id : null,
  )

  function reapOrphans(keep: Set<string>) {
    const known = new Set<string>(sessionBlobs.current)
    const old = profile.avatar ? [profile.avatar.id] : []
    if (profile.banner?.kind === 'image') old.push(profile.banner.id)
    for (const id of [...known, ...old]) {
      if (keep.has(id)) continue
      if (id.startsWith('av-')) void dropAvatar(id)
      else if (id.startsWith('bn-')) void dropBanner(id)
    }
    sessionBlobs.current.clear()
  }
  function collectIds(p: typeof draft): Set<string> {
    const s = new Set<string>()
    if (p.avatar) s.add(p.avatar.id)
    if (p.banner?.kind === 'image') s.add(p.banner.id)
    return s
  }
  function save() {
    setProfile(draft)
    setDraft(useApp.getState().profile)
    reapOrphans(collectIds(useApp.getState().profile))
    setConfirmDiscard(false)
    setSavedFlash(true)
    toastSuccess('Profile saved', 'Friends will see the new look.')
    void import('../lib/session').then((m) => m.broadcastOwnProfile()).catch(() => {})
    setTimeout(() => setSavedFlash(false), 2000)
  }
  function discard() {
    reapOrphans(collectIds(profile))
    setDraft(profile)
    setConfirmDiscard(false)
    setErr(null)
  }
  function handleClose() {
    if (dirty && !confirmDiscard) { setConfirmDiscard(true); return }
    if (dirty) discard()
    onClose()
  }
  async function onAvatarFile(files: FileList | null) {
    if (!files || files.length === 0) return
    setErr(null); setBusy(true)
    try {
      const stored: StoredImage = await storeAvatar(files[0])
      sessionBlobs.current.add(stored.id)
      setDraft((d) => ({ ...d, avatar: stored }))
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not use that image.')
    } finally {
      setBusy(false)
      if (avatarRef.current) avatarRef.current.value = ''
    }
  }
  async function onBannerFile(files: FileList | null) {
    if (!files || files.length === 0) return
    setErr(null); setBusy(true)
    try {
      const stored: StoredImage = await storeBanner(files[0])
      sessionBlobs.current.add(stored.id)
      setDraft((d) => ({ ...d, banner: { kind: 'image', id: stored.id, mime: stored.mime } }))
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not use that image.')
    } finally {
      setBusy(false)
      if (bannerRef.current) bannerRef.current.value = ''
    }
  }
  function removeAvatar() { setDraft((d) => ({ ...d, avatar: null })) }
  function removeBanner() { setDraft((d) => ({ ...d, banner: null })) }

  const bannerStyle =
    draft.banner?.kind === 'image' && bannerUrl
      ? { backgroundImage: `url(${bannerUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
      : draft.banner?.kind === 'gradient'
        ? { background: draft.banner.value }
        : undefined

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-0 sm:p-3" onClick={handleClose}>
      <div className="card-pop relative flex h-[100dvh] w-full max-w-[640px] flex-col overflow-hidden rounded-none border border-rascal-line bg-rascal-panel sm:h-[88vh] sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-center gap-2 border-b border-rascal-line px-5 py-3">
          <h2 className="text-base font-semibold">Customize profile</h2>
          <span className="flex-1" />
          <button onClick={handleClose} title="Close" aria-label="Close customize" className="rounded-md p-1.5 text-rascal-dim hover:bg-rascal-el hover:text-rascal-text"><X size={16} /></button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-6 scroll-thin">
          <div className="mx-auto w-full max-w-2xl space-y-6">
            {/* Live preview — fixed height so editing never shifts the layout */}
            <ProfileCard
              testId="customize-preview"
              name={identity?.name ?? '?'}
              styleId={draft.nameStyle}
              avatarUrl={avatarUrl}
              mine
              bannerStyle={bannerStyle}
              primary={draft.themePrimary}
              accent={draft.themeAccent}
              bio={draft.bio}
            />

            <Section icon={AlignLeft} title="Bio" hint="Shows under your name on the profile card.">
              <div className="rounded-xl px-3 py-2.5">
                <label className="sr-only" htmlFor="rascals-customize-bio">Bio</label>
                <textarea
                  id="rascals-customize-bio"
                  value={draft.bio}
                  onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value.slice(0, 200) }))}
                  rows={3}
                  placeholder="A few words about you"
                  className="w-full resize-none rounded-md border border-rascal-line bg-rascal-bg px-3 py-1.5 text-sm outline-none focus:border-rascal-primary"
                />
                <div className="mt-1 flex justify-end">
                  <span className="num text-[11px] text-rascal-muted">{draft.bio.length}/200</span>
                </div>
              </div>
            </Section>

            <Section icon={CircleUser} title="Avatar" hint="Clipped to a circle everywhere it appears. GIFs animate. JPEG/PNG/WebP resize automatically; GIFs up to 4 MB.">
              <input ref={avatarRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden" onChange={(e) => void onAvatarFile(e.target.files)} />
              <div className="flex items-center gap-3 rounded-xl px-3 py-2.5">
                <Avatar url={avatarUrl} name={identity?.name ?? '?'} size={48} mine />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{identity?.name ?? 'You'}</div>
                  <div className="mt-0.5 text-xs leading-relaxed text-rascal-dim">Shown next to your messages and on your card.</div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button onClick={() => avatarRef.current?.click()} disabled={busy} className="flex items-center gap-1.5 rounded-md bg-rascal-el px-3 py-1.5 text-xs font-semibold text-rascal-text hover:bg-rascal-el disabled:opacity-40"><Upload size={14} /> Upload</button>
                  {draft.avatar && <button onClick={removeAvatar} className="rounded-md bg-rascal-el px-3 py-1.5 text-xs font-semibold text-rascal-dim hover:text-rascal-text">Remove</button>}
                </div>
              </div>
            </Section>

            <Section icon={RectangleHorizontal} title="Banner" hint="The wide strip behind your avatar. Images resize automatically; GIFs stay animated (up to 8 MB).">
              <div className="grid grid-cols-4 gap-2 px-3 py-2.5 sm:grid-cols-7">
                {BANNER_PRESETS.map((p) => (
                  <button key={p.id} onClick={() => setDraft((d) => ({ ...d, banner: { kind: 'gradient', value: p.css } }))} title={p.label} aria-label={`Banner ${p.label}`} aria-pressed={draft.banner?.kind === 'gradient' && draft.banner.value === p.css} className={`h-10 rounded-md transition-shadow ${draft.banner?.kind === 'gradient' && draft.banner.value === p.css ? 'ring-2 ring-rascal-accent' : 'hover:ring-2 hover:ring-rascal-line'}`} style={{ background: p.css }} />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3 rounded-xl px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">Your own image</div>
                  <div className="mt-0.5 text-xs leading-relaxed text-rascal-dim">PNG, JPG, GIF or WebP.</div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <input ref={bannerRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden" onChange={(e) => void onBannerFile(e.target.files)} />
                  <button onClick={() => bannerRef.current?.click()} disabled={busy} className="flex items-center gap-1.5 rounded-md bg-rascal-el px-3 py-1.5 text-xs font-semibold text-rascal-text disabled:opacity-40"><Upload size={14} /> Upload</button>
                  {draft.banner && <button onClick={removeBanner} className="rounded-md bg-rascal-el px-3 py-1.5 text-xs font-semibold text-rascal-dim hover:text-rascal-text">Remove</button>}
                </div>
              </div>
            </Section>

            <Section icon={Palette} title="Theme" hint="A gentle colour wash for your card.">
              <div className="grid grid-cols-3 gap-2 px-3 py-2.5 sm:grid-cols-6">
                {THEME_PRESETS.map((t) => {
                  const active = draft.themePrimary.toLowerCase() === t.from && draft.themeAccent.toLowerCase() === t.to
                  return (
                    <button key={t.label} onClick={() => setDraft((d) => ({ ...d, themePrimary: t.from, themeAccent: t.to }))} aria-label={`Theme ${t.label}`} aria-pressed={active} className="group text-start">
                      <span className={`block h-10 rounded-md transition-shadow ${active ? 'ring-2 ring-rascal-accent' : 'group-hover:ring-2 group-hover:ring-rascal-line'}`} style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})` }} />
                      <span className="mt-1.5 block text-xs text-rascal-dim">{t.label}</span>
                    </button>
                  )
                })}
              </div>
            </Section>

            <Section icon={Type} title="Name style" hint="How your name renders everywhere.">
              <div className="grid grid-cols-3 gap-1 px-2 py-2">
                {NAME_STYLES.filter((s) => NAME_STYLE_IDS.includes(s.id)).map((s) => (
                  <button key={s.id} onClick={() => setDraft((d) => ({ ...d, nameStyle: s.id }))} title={s.label} aria-pressed={draft.nameStyle === s.id} className={`rounded-md px-3 py-2.5 text-start transition-colors ${draft.nameStyle === s.id ? 'bg-rascal-accent-soft font-semibold text-rascal-accent-text' : 'text-rascal-dim hover:bg-rascal-panel hover:text-rascal-text'}`}>
                    <span style={nameStyleProps(s.id)} className="block text-base font-semibold leading-tight">Aa</span>
                    <span className="mt-0.5 block text-xs">{s.label}</span>
                  </button>
                ))}
              </div>
            </Section>
          </div>
        </div>

        {err && <p className="shrink-0 px-5 pt-2 text-xs text-rascal-red">{err}</p>}
        <div className="flex shrink-0 items-center gap-2 border-t border-rascal-line bg-rascal-panel px-5 py-3">
          {dirty ? (
            <>
              <span className="flex flex-1 items-center gap-1.5 text-xs text-rascal-dim">
                <span className="h-1.5 w-1.5 rounded-full bg-rascal-amber" aria-hidden="true" />
                Unsaved changes{confirmDiscard ? ' — tap ✕ once more to discard' : ''}
              </span>
              <button onClick={discard} className="rounded-md bg-rascal-el px-3 py-1.5 text-sm font-semibold text-rascal-text">Reset</button>
            </>
          ) : (
            <span className="flex-1 text-xs text-rascal-dim">All changes saved</span>
          )}
          <button onClick={save} disabled={busy || !dirty} data-testid="customize-save" className="rounded-md bg-rascal-accent px-3 py-1.5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-40">{savedFlash ? 'Saved' : 'Save'}</button>
        </div>
        {savedFlash && !dirty && (
          <div className="pointer-events-none absolute bottom-16 end-4 z-10 flex items-center gap-1.5 rounded-md bg-rascal-accent px-3 py-1.5 text-xs font-semibold text-white">
            <Check size={13} strokeWidth={2.5} /> Saved
          </div>
        )}
      </div>
    </div>
  )
}
