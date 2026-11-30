// Which desktop platform is the app running on? Used only to pick between
// OS-provided window effects (Windows acrylic) and the in-app fallback —
// never for feature gating beyond looks.
//
// Detection reads navigator.userAgent: inside the Tauri shell the webview
// UA names the host OS (Windows NT / Mac OS X / X11; Linux), and plain
// browsers keep theirs. Tests pass an explicit agent so cases don't depend
// on the machine running them.

export type AppPlatform = 'windows' | 'mac' | 'linux' | 'web'

/** Map a user agent to the app platform. Never throws. */
export function platformFromAgent(ua: string): AppPlatform {
  const s = ua.toLowerCase()
  if (s.includes('windows')) return 'windows'
  // Android also says "Linux" — it is not a desktop target.
  if (s.includes('linux') || s.includes('x11')) {
    return s.includes('android') ? 'web' : 'linux'
  }
  if (s.includes('mac os') || s.includes('macintosh')) return 'mac'
  return 'web'
}

/** Best-effort platform of the current environment. Never throws. */
export function appPlatform(): AppPlatform {
  if (typeof navigator === 'undefined') return 'web'
  try {
    return platformFromAgent(navigator.userAgent)
  } catch {
    return 'web'
  }
}

/** True when the OS itself can blur what is behind the window — the acrylic
 *  background mode leans on this. Windows: yes (DWM acrylic via setEffects).
 *  macOS: yes (vibrancy). Linux/WebKitGTK: no compositor blur, so acrylic
 *  degrades to the CSS-blob fallback instead. */
export function supportsOsBlur(): boolean {
  const p = appPlatform()
  return p === 'windows' || p === 'mac'
}
