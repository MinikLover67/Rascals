// Provider selection in lib/updater.ts: the Electron bridge must win when
// present, Tauri is tried only without it, and a browser stays quiet.

import { describe, expect, it, vi, afterEach } from 'vitest'

// The store is imported by the module under test — stub it so banner state
// never leaks between assertions (and no real store is needed here).
vi.mock('../store/app', () => ({
  useApp: {
    getState: () => ({
      dismissUpdate: vi.fn(),
      setAvailableUpdate: vi.fn(),
    }),
  },
}))

describe('updater provider selection', () => {
  const origWindow = globalThis.window

  afterEach(() => {
    vi.resetModules()
    // @ts-expect-error test fixture restores the global
    delete globalThis.window
    if (origWindow !== undefined) globalThis.window = origWindow
    vi.unstubAllGlobals()
  })

  it('uses the Electron bridge when the preload exposed it', async () => {
    const check = vi.fn().mockResolvedValue({ version: '9.9.9', notes: 'notes here' })
    vi.stubGlobal('window', { rascalsUpdater: { check, install: vi.fn(), onProgress: vi.fn() } })
    const { checkForUpdates } = await import('./updater')
    const msg = await checkForUpdates(true)
    expect(check).toHaveBeenCalledOnce()
    expect(msg).toBe('Version 9.9.9 available.')
  })

  it('reports up-to-date when the Electron feed has nothing newer', async () => {
    const check = vi.fn().mockResolvedValue({ version: null, notes: '' })
    vi.stubGlobal('window', { rascalsUpdater: { check, install: vi.fn(), onProgress: vi.fn() } })
    const { checkForUpdates } = await import('./updater')
    const msg = await checkForUpdates(true)
    expect(msg).toBe('You are up to date.')
  })

  it('without any bridge the Tauri import path is used (fails outside Tauri, message stays friendly)', async () => {
    vi.stubGlobal('window', {})
    const { checkForUpdates } = await import('./updater')
    const msg = await checkForUpdates(true)
    expect(msg).toMatch(/Update check failed/)
  })

  it('silent checks are rate-limited to once a day, manual ones are not', async () => {
    const check = vi.fn().mockResolvedValue({ version: null, notes: '' })
    vi.stubGlobal('window', { rascalsUpdater: { check, install: vi.fn(), onProgress: vi.fn() } })
    const store: Record<string, string> = {}
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v
      },
    })
    store['rascals.last-update-check'] = String(Date.now())
    const { checkForUpdates } = await import('./updater')
    expect(await checkForUpdates(false)).toBe('checked recently')
    expect(check).not.toHaveBeenCalled()
    expect(await checkForUpdates(true)).toBe('You are up to date.')
    expect(check).toHaveBeenCalledOnce()
  })
})
