// Preload: the ONLY bridge between the sandboxed app:// page and the
// shell. Exposes a minimal updater surface via contextBridge — nothing
// else (no node, no fs, no arbitrary IPC channels from the page).
'use strict'

const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('rascalsUpdater', {
  // Resolves { version: string | null, notes: string }.
  check: () => ipcRenderer.invoke('updater:check'),
  // Downloads the pending update, then quits into the installer.
  install: () => ipcRenderer.invoke('updater:install'),
  // Live download percentage while an install is running.
  onProgress: (cb) => {
    const listener = (_e, p) => cb(p)
    ipcRenderer.on('updater:progress', listener)
    return () => ipcRenderer.removeListener('updater:progress', listener)
  },
})
