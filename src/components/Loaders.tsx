import { Check } from 'lucide-react'

// Loader set inspired by 21st @xevrion/xevrion-loader-set: leapfrog dots and
// a ring that closes into a check. Colors follow Rascals tokens.

export function DotsLoader({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${className}`} role="status" aria-label="Loading">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="loader-dot h-1.5 w-1.5 rounded-full bg-rascal-accent"
          style={{ animationDelay: `${i * 0.18}s` }}
          aria-hidden="true"
        />
      ))}
    </span>
  )
}

export function RingLoader({ done = false, className = '' }: { done?: boolean; className?: string }) {
  if (done) {
    return (
      <span
        className={`loader-check grid h-5 w-5 shrink-0 place-items-center rounded-full bg-rascal-accent text-white ${className}`}
        role="status"
        aria-label="Done"
      >
        <Check size={12} strokeWidth={3} />
      </span>
    )
  }
  return (
    <span
      className={`inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-rascal-el border-t-rascal-accent ${className}`}
      role="status"
      aria-label="Loading"
    />
  )
}
