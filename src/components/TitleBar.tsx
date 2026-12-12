import { Minus, Square, X } from 'lucide-react'
import { getCurrentWindow } from '@tauri-apps/api/window'

function WinButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label={label === 'min' ? 'Minimize' : label === 'max' ? 'Maximize' : 'Close'}
      className="flex h-8 w-10 items-center justify-center text-rascal-dim transition-colors duration-150 hover:bg-rascal-el hover:text-rascal-text"
    >
      {label === 'min' && <Minus size={14} strokeWidth={1.75} />}
      {label === 'max' && <Square size={12} strokeWidth={1.75} />}
      {label === 'close' && <X size={15} strokeWidth={1.75} />}
    </button>
  )
}

export default function TitleBar() {
  // Window controls only make sense in the real desktop app. In a browser the
  // page is the whole window, so the strip would be a dead decoration.
  const isDesktopApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
  if (!isDesktopApp) return null
  async function withWindow(fn: (w: ReturnType<typeof getCurrentWindow>) => Promise<void>) {
    try {
      await fn(getCurrentWindow())
    } catch {
      // No window controls available (e.g. preview builds).
    }
  }

  return (
    <div
      data-tauri-drag-region
      className="flex h-8 shrink-0 items-stretch justify-end border-b border-rascal-line bg-rascal-panel"
    >
      <WinButton label="min" onClick={() => withWindow((w) => w.minimize())} />
      <WinButton label="max" onClick={() => withWindow((w) => w.toggleMaximize())} />
      <WinButton label="close" onClick={() => withWindow((w) => w.close())} />
    </div>
  )
}
