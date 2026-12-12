import { useEffect, useState } from 'react'

/** True only at true phone widths (below Tailwind's sm / 640px).
 *  Desktop windows narrowed by hand keep the three-pane layout — the
 *  sidebar (and the profile footer inside it) must not vanish at 1024px. */
export function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)')
    const onChange = () => setMobile(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return mobile
}
