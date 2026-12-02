// Update flow, three providers behind one door:
//  - Electron (Linux app): IPC to electron-updater (sha512-verified feed
//    latest-linux.yml from the GitHub releases, over HTTPS).
//  - Tauri (Windows app): plugin-updater (minisign-verified latest.json).
//  - Plain browser: no updater — the page IS the app, reload gets updates.
// Silent auto-check runs at most once a day; manual checks always run.

import { useApp } from '../store/app'

const STAMP_KEY = 'rascals.last-update-check'
const DAY_MS = 24 * 3600 * 1000

/** Electron exposes window.rascalsUpdater via the preload bridge. */
interface ElectronUpdater {
  check(): Promise<{ version: string | null; notes: string }>
  install(): Promise<string>
  onProgress(cb: (p: { percent: number }) => void): () => void
}

function electronUpdater(): ElectronUpdater | null {
  const w = window as unknown as { rascalsUpdater?: ElectronUpdater }
  return w.rascalsUpdater ?? null
}

function stamp(): void {
  try {
    localStorage.setItem(STAMP_KEY, String(Date.now()))
  } catch {
    // storage unavailable — will just check again next launch
  }
}

/** Gate for the silent check (manual checks bypass it). */
function checkedRecently(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(STAMP_KEY) ?? 0) < DAY_MS
  } catch {
    return false
  }
}

/** Check for updates. Sets the update banner when one is found. Never throws. */
export async function checkForUpdates(manual: boolean): Promise<string> {
  try {
    const electron = electronUpdater()
    if (electron) {
      if (!manual && checkedRecently()) return 'checked recently'
      const res = await electron.check()
      stamp()
      if (!res.version) {
        useApp.getState().dismissUpdate()
        return 'You are up to date.'
      }
      useApp.getState().setAvailableUpdate({ version: res.version, notes: res.notes })
      return `Version ${res.version} available.`
    }
    const { check } = await import('@tauri-apps/plugin-updater')
    if (!manual && checkedRecently()) return 'checked recently'
    const update = await check()
    stamp()
    if (!update) {
      useApp.getState().dismissUpdate()
      return 'You are up to date.'
    }
    useApp.getState().setAvailableUpdate({
      version: update.version,
      notes: typeof update.body === 'string' ? update.body : '',
    })
    return `Version ${update.version} available.`
  } catch (e) {
    return e instanceof Error ? `Update check failed: ${e.message}` : 'Update check failed.'
  }
}

/** Download + install the pending update, then restart. Never throws. */
export async function installUpdate(onProgress?: (percent: number) => void): Promise<string> {
  try {
    const electron = electronUpdater()
    if (electron) {
      const off = electron.onProgress((p) => onProgress?.(p.percent))
      try {
        await electron.install()
      } finally {
        off()
      }
      return 'Restarting...'
    }
    const { check } = await import('@tauri-apps/plugin-updater')
    const update = await check()
    if (!update) {
      useApp.getState().dismissUpdate()
      return 'Already up to date.'
    }
    await update.downloadAndInstall()
    const { relaunch } = await import('@tauri-apps/plugin-process')
    await relaunch()
    return 'Restarting...'
  } catch (e) {
    return e instanceof Error ? `Install failed: ${e.message}` : 'Install failed.'
  }
}
