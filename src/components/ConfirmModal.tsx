import { useApp } from '../store/app'
import { resolveLocale, translate } from '../lib/i18n'

// Shared app-styled confirm (replaces window.confirm, which looks native,
// blocks rendering, and breaks the app's visual language).
export default function ConfirmModal({
  title,
  body,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
}: {
  title: string
  body?: string
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const lang = useApp((s) => s.settings.language)
  const l = resolveLocale(lang)
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="card-pop w-full max-w-sm rounded-2xl border border-rascal-line bg-rascal-panel p-5 shadow-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-[15px] font-semibold text-rascal-text">{title}</h2>
        {body && <p className="mt-2 text-sm leading-relaxed text-rascal-dim">{body}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-rascal-el px-3.5 py-2 text-xs font-semibold text-rascal-text transition-[background-color,transform] duration-150 hover:bg-rascal-line active:scale-[0.97]"
          >
            {translate(l, 'common.cancel')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-[background-color,transform] duration-150 active:scale-[0.97] ${
              danger ? 'bg-rascal-red text-white' : 'bg-rascal-accent text-white hover:bg-rascal-primary hover:text-rascal-text'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
