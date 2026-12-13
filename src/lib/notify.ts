// Native notifications: Tauri plugin on desktop, Web API in browsers.
// Quietly no-ops wherever unsupported. Never throws.

import { useApp } from '../store/app'

export async function notifyUser(title: string, body: string): Promise<void> {
  try {
    if (!useApp.getState().settings.notifications) return
    // Tauri desktop first.
    try {
      const plugin = await import('@tauri-apps/plugin-notification')
      if (await plugin.isPermissionGranted()) {
        plugin.sendNotification({ title, body })
        return
      }
      const perm = await plugin.requestPermission()
      if (perm === 'granted') {
        plugin.sendNotification({ title, body })
        return
      }
    } catch {
      // not running under Tauri — fall through to Web API
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      // Only fire when already granted. Requesting here (outside any user
      // gesture) is auto-denied by Chrome AND burns the gestureless attempt,
      // leaving the permission stuck on 'denied' — asking happens from real
      // gestures instead (Settings toggle, call button).
      if (Notification.permission === 'granted') {
        new Notification(title, { body })
      }
    }
  } catch {
    // notifications are garnish, never errors
  }
}

/** Ask for notification permission. Desktop: up front at boot. Browser:
 * only from a user gesture (`fromGesture`), because Chrome ignores or
 * auto-denies permission prompts without user activation — the Settings
 * notifications toggle passes true. */
export async function ensureNotifyPermission(fromGesture = false): Promise<void> {
  try {
    if (!useApp.getState().settings.notifications) return
    const plugin = await import('@tauri-apps/plugin-notification')
    if (!(await plugin.isPermissionGranted())) {
      await plugin.requestPermission().catch(() => {})
    }
    return
  } catch {
    // not Tauri — fall through to the browser path
  }
  if (
    fromGesture &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'default'
  ) {
    await Notification.requestPermission().catch(() => 'denied' as const)
  }
}

/** Flash the taskbar/dock when a message lands while hidden. Best effort. */
export async function flashTaskbar(): Promise<void> {
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window')
    await getCurrentWindow().requestUserAttention(null)
  } catch {
    // browser preview or denied capability — ignore
  }
}

/** True when the window is hidden (tray/background tab). */
export function isHidden(): boolean {
  try {
    return typeof document !== 'undefined' && document.hidden
  } catch {
    return false
  }
}
