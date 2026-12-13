import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, MessageSquare, Phone, X } from 'lucide-react'
import { useApp, type Toast } from '../store/app'

// In-app arrival toasts: fixed bottom-end stack, always visible (OS
// notifications can be suppressed, denied, or missed while focused).
// Each card owns its 6 s timer; hovering/focusing or hiding the window
// pauses it so a toast never expires unseen. Click opens the chat.
function KindIcon({ kind }: { kind?: Toast['kind'] }) {
  const cls = 'shrink-0'
  switch (kind) {
    case 'success':
      return <CheckCircle2 size={13} className={`${cls} text-rascal-accent-text`} aria-hidden="true" />
    case 'error':
      return <AlertTriangle size={13} className={`${cls} text-rascal-red`} aria-hidden="true" />
    case 'call':
      return <Phone size={13} className={`${cls} text-rascal-accent-text`} aria-hidden="true" />
    case 'message':
      return <MessageSquare size={13} className={`${cls} text-rascal-muted`} aria-hidden="true" />
    case 'info':
      return <Info size={13} className={`${cls} text-rascal-muted`} aria-hidden="true" />
    default:
      return null
  }
}

function ToastCard({ t, onOpen }: { t: Toast; onOpen: (t: Toast) => void }) {
  const dismissToast = useApp((s) => s.dismissToast)
  const [paused, setPaused] = useState(false)
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden)

  useEffect(() => {
    const onVis = (): void => setHidden(document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    if (paused || hidden) return
    const timer = window.setTimeout(() => dismissToast(t.id), 6000)
    return () => window.clearTimeout(timer)
    // `at` changes when a repeat arrival merges into this card — the timer
    // must re-arm then, or the card can expire while messages are still
    // arriving and the count is still climbing.
  }, [paused, hidden, t.id, t.at, dismissToast])

  return (
    <div
      data-testid="toast"
      data-kind={t.kind ?? 'message'}
      className="toast-in pointer-events-auto relative flex items-start gap-2 rounded-xl border border-rascal-line bg-rascal-panel p-3 text-start shadow-panel transition-colors hover:border-rascal-accent"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <button type="button" onClick={() => onOpen(t)} className="min-w-0 flex-1 text-start">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <KindIcon kind={t.kind} />
          <span className="min-w-0 truncate">{t.title}</span>
          {(t.count ?? 1) > 1 && (
            <span className="shrink-0 rounded-full bg-rascal-accent px-1.5 py-px text-[10px] font-bold text-white num">
              ×{t.count}
            </span>
          )}
        </div>
        {t.body && <div className="mt-0.5 line-clamp-2 break-words text-xs text-rascal-dim">{t.body}</div>}
      </button>
      {t.actionLabel && (
        <button
          type="button"
          className="shrink-0 rounded-md bg-rascal-accent-soft px-2 py-1 text-[11px] font-semibold text-rascal-accent-text transition-colors hover:brightness-95"
          onClick={() => {
            t.onAction?.()
            dismissToast(t.id)
          }}
        >
          {t.actionLabel}
        </button>
      )}
      <button
        type="button"
        aria-label="Dismiss notification"
        className="-me-1 -mt-1 shrink-0 rounded p-0.5 text-rascal-muted transition-colors hover:text-rascal-text"
        onClick={() => dismissToast(t.id)}
      >
        <X size={12} />
      </button>
    </div>
  )
}

export default function Toasts() {
  const toasts = useApp((s) => s.toasts)
  const dismissToast = useApp((s) => s.dismissToast)
  const selectFriend = useApp((s) => s.selectFriend)
  const selectGroup = useApp((s) => s.selectGroup)

  if (toasts.length === 0) return null

  function open(t: Toast) {
    const same = t.chatKey ? toasts.filter((x) => x.chatKey === t.chatKey) : [t]
    for (const x of same) dismissToast(x.id)
    if (!t.chatKey) return
    if (t.chatKey.startsWith('g:')) selectGroup(t.chatKey.slice(2))
    else selectFriend(t.chatKey)
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed end-4 bottom-[calc(7rem+env(safe-area-inset-bottom,0px))] z-[90] flex w-[min(20rem,calc(100vw-2rem))] flex-col gap-2 sm:bottom-[max(1rem,env(safe-area-inset-bottom,0px))]"
    >
      {toasts.map((t) => (
        <ToastCard key={t.id} t={t} onOpen={open} />
      ))}
    </div>
  )
}
