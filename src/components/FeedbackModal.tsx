import { useState } from 'react'
import { Check, Copy, Download, X } from 'lucide-react'
import { toastError, toastSuccess } from '../lib/feedback'
import { connectionReport } from '../lib/report'

type Category = 'Bug' | 'Suggestion' | 'Other'
const CATEGORIES: Category[] = ['Bug', 'Suggestion', 'Other']

/** Send-feedback flow. Rascals has no server, so feedback is a structured
 *  JSON report the user copies or downloads (like the connection doctor
 *  report) — never sent anywhere automatically. */
export default function FeedbackModal({ onClose }: { onClose: () => void }) {
  const [category, setCategory] = useState<Category>('Bug')
  const [message, setMessage] = useState('')
  const [includeDiag, setIncludeDiag] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function buildFeedback(): string {
    return JSON.stringify(
      {
        app: 'rascals-feedback',
        v: 1,
        created: new Date().toISOString(),
        appVersion: __APP_VERSION__,
        category,
        message: message.trim(),
        diagnostics: includeDiag ? connectionReport() : null,
      },
      null,
      2,
    )
  }

  function validate(): boolean {
    if (!message.trim()) {
      setError('Describe what happened first.')
      return false
    }
    setError(null)
    return true
  }

  async function copyFeedback() {
    if (!validate()) return
    try {
      await navigator.clipboard.writeText(buildFeedback())
      setCopied(true)
      toastSuccess('Feedback copied', 'Paste it anywhere to send it to us.')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Clipboard unavailable — use Download instead.')
      toastError('Could not copy feedback', 'Use Download instead.')
    }
  }

  function downloadFeedback() {
    if (!validate()) return
    try {
      const blob = new Blob([buildFeedback()], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `rascals-feedback-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      toastSuccess('Feedback downloaded', 'Attach the file wherever you send feedback.')
    } catch {
      setError('Download failed — use Copy instead.')
      toastError('Could not download feedback', 'Use Copy instead.')
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        data-testid="feedback-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Send feedback"
        className="card-pop w-full max-w-md rounded-[18px] border border-rascal-line bg-rascal-panel p-5 shadow-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight">Send feedback</h2>
            <p className="mt-0.5 text-[11px] leading-relaxed text-rascal-muted">
              Rascals has no server, so feedback is a report file you copy or download — nothing is sent automatically.
            </p>
          </div>
          <button onClick={onClose} className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-rascal-muted transition-colors hover:bg-rascal-el hover:text-rascal-text" aria-label="Close feedback">
            <X size={16} />
          </button>
        </div>

        <div className="mt-4 flex gap-1" role="group" aria-label="Feedback type">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              aria-pressed={category === c}
              className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${category === c ? 'bg-rascal-accent-soft text-rascal-accent-text' : 'text-rascal-muted hover:bg-rascal-el hover:text-rascal-text'}`}
            >
              {c}
            </button>
          ))}
        </div>

        <label className="mt-4 block text-xs font-medium text-rascal-dim" htmlFor="rascals-feedback-message">
          What happened?
        </label>
        <textarea
          id="rascals-feedback-message"
          value={message}
          onChange={(e) => setMessage(e.target.value.slice(0, 1000))}
          rows={5}
          placeholder="Describe the problem or idea"
          aria-invalid={error ? true : undefined}
          data-testid="feedback-message"
          className="mt-1.5 w-full resize-none rounded-xl border border-rascal-line bg-rascal-bg px-3 py-2.5 text-sm outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-rascal-muted focus:border-rascal-primary focus:shadow-[0_0_0_3px_var(--color-rascal-accent-soft)]"
        />
        <div className="mt-1 flex items-center justify-between">
          <span className="text-[11px] text-rascal-red">{error ?? ''}</span>
          <span className="num text-[11px] text-rascal-muted">{message.length}/1000</span>
        </div>

        <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm text-rascal-dim">
          <input
            type="checkbox"
            checked={includeDiag}
            onChange={(e) => setIncludeDiag(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-rascal-accent"
          />
          <span>
            Include connection diagnostics
            <span className="block text-[11px] text-rascal-muted">Relay/peer state only — no messages, chats, or keys.</span>
          </span>
        </label>

        <div className="mt-5 flex gap-2">
          <button
            onClick={() => void copyFeedback()}
            data-testid="feedback-copy"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-rascal-accent px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rascal-primary hover:text-rascal-text"
          >
            {copied ? <Check size={14} strokeWidth={2.5} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy feedback'}
          </button>
          <button
            onClick={downloadFeedback}
            data-testid="feedback-download"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-rascal-line px-4 py-2 text-xs font-semibold text-rascal-text transition-colors hover:bg-rascal-el"
          >
            <Download size={14} />
            Download
          </button>
        </div>
      </div>
    </div>
  )
}
