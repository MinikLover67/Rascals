// Electron shell for the Linux desktop build.
//
// Why Electron on Linux: the Tauri build renders in WebKitGTK, and no distro
// ships a WebKitGTK with a working WebRTC backend (see README "Important for
// Linux desktop") — so the Tauri shell can never do friends, chats or calls.
// Chromium has full WebRTC, so this build runs the exact same single-file web
// app the phones and the browser build use, inside a real Chromium window.
// The frontend needs no changes: it already ships a web build and degrades
// gracefully without Tauri APIs (native window frame instead of the custom
// title bar, Web Notifications instead of the Tauri plugin, no autostart).
'use strict'

const { app, BrowserWindow, protocol, session, shell } = require('electron')
const path = require('node:path')
const { readFileSync } = require('node:fs')

// A real (standard, secure) origin instead of file:// — IndexedDB, WebRTC,
// getUserMedia and Notification all require a secure context to behave.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
])

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  // Software rendering only: avoids the whole class of GPU-driver crashes
  // on odd Linux setups (the WebKitGTK build runs software-rendered too).
  app.disableHardwareAcceleration()

  let win = null

  app.on('second-instance', () => {
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })

  app.whenReady().then(() => {
    app.setName('Rascals')

    // Voice calls need mic/display capture; alerts need notifications.
    // Grant those up front — the app has no permission UI of its own here.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
      cb(['notifications', 'media', 'audioCapture', 'videoCapture', 'clipboard-sanitized-write'].includes(permission))
    })

    const htmlPath = path.join(__dirname, '..', 'single-file', 'rascals-web.html')
    protocol.handle('app', () => {
      return new Response(readFileSync(htmlPath), {
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })
    })

    win = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 940,
      minHeight: 600,
      title: 'Rascals',
      backgroundColor: '#1a1d21',
      // The custom in-app title bar drives Tauri window controls; without
      // them a frameless window would have no min/max/close at all.
      frame: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    })
    win.loadURL('app://rascals/index.html')

    // One diagnostic line per launch — makes support trivial to reason about.
    win.webContents.on('did-finish-load', () => {
      win.webContents
        .executeJavaScript('JSON.stringify({webrtc: typeof RTCPeerConnection, idb: !!indexedDB})')
        .then((caps) => console.log('[rascals] renderer capabilities:', caps))
        .catch(() => {})
    })

    // External links open in the default browser, never inside the app window.
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/.test(url)) shell.openExternal(url)
      return { action: 'deny' }
    })

    win.on('closed', () => {
      win = null
    })
  })

  app.on('window-all-closed', () => app.quit())
}
