import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { useApp } from '../store/app'

// In-app arrival toasts: bottom-right stack, always visible (OS
// notifications can be suppressed, denied, or missed while focused).
// Click opens the chat; each auto-dismisses after a few seconds.
export default function Toasts() {
  const toasts = useApp((s) => s.toasts)
  const dismissToast = useApp((s) => s.dismissToast)
  const selectFriend = useApp((s) => s.selectFriend)
  const selectGroup = useApp((s) => s.selectGroup)
  const [tick, setTick] = useState(0)

  // Re-arm timers when the window visibility changes: toasts that arrive
  // while hidden (tray) must WAIT for the user instead of expiring unseen.
  useEffect(() => {
    const onVis = (): void => {
      setTick((t) => t + 1)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    if (toasts.length === 0) return
    if (typeof document !== 'undefined' && document.hidden) return
    const timer = window.setTimeout(() => {
      const first = useApp.getState().toasts[0]
      if (first) useApp.getState().dismissToast(first.id)
    }, 6000)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toasts, tick])

  if (toasts.length === 0) return null

  function open(t: (typeof toasts)[number]) {
    // Clear every queued notification for this person/chat, not just the
    // one that was clicked.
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
      className="pointer-events-none absolute bottom-4 right-4 z-50 flex w-80 flex-col gap-2"
    >
      {toasts.map((t) => (
        <button
          key={t.id}
          onClick={() => open(t)}
          className="pointer-events-auto rounded-xl border border-rascal-line bg-rascal-panel p-3 text-left shadow-panel hover:border-rascal-accent"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">{t.kind === 'success' ? <CheckCircle2 size={13} className="shrink-0 text-rascal-accent-text" aria-hidden="true" /> : t.kind === 'error' ? <AlertTriangle size={13} className="shrink-0 text-rascal-red" aria-hidden="true" /> : t.kind === 'info' ? <Info size={13} className="shrink-0 text-rascal-muted" aria-hidden="true" /> : null}<span className="min-w-0 truncate">{t.title}</span></div>
          <div className="mt-0.5 line-clamp-2 break-words text-xs text-rascal-dim">{t.body}</div>
        </button>
      ))}
    </div>
  )
}
