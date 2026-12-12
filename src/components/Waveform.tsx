// Waveform bars (inspired by 21st @xevrion waveform + @ds-spec voice-note):
// deterministic bars from a seed, progress-aware, click-to-seek.

function seededHeights(seed: number, count: number): number[] {
  const out: number[] = []
  let x = seed >>> 0
  for (let i = 0; i < count; i++) {
    // mulberry32 — stable per seed so re-renders don't reshuffle the shape.
    x = (x + 0x6d2b79f5) >>> 0
    let t = x
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    const rnd = ((t ^ (t >>> 14)) >>> 0) / 4294967296
    out.push(0.25 + rnd * 0.75)
  }
  return out
}

export function Waveform({
  seed = 7,
  bars = 48,
  progress = 0,
  liveLevels,
  tone = 'dark',
  onSeek,
  label = 'Seek',
}: {
  seed?: number
  bars?: number
  /** 0..1 playback progress; ignored when liveLevels is set. */
  progress?: number
  /** Live amplitude history (0..1 per bar) while recording. */
  liveLevels?: number[]
  /** 'dark' = bars for light surfaces; 'light' = bars on dark green bubbles. */
  tone?: 'dark' | 'light'
  onSeek?: (ratio: number) => void
  label?: string
}) {
  const heights = liveLevels ?? seededHeights(seed, bars)
  const played = (i: number) => (i + 0.5) / heights.length <= progress

  function handleClick(e: React.MouseEvent<HTMLDivElement>) {
    if (!onSeek) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    onSeek(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)))
  }

  function handleKey(e: React.KeyboardEvent<HTMLDivElement>) {
    if (!onSeek) return
    if (e.key === 'ArrowRight') onSeek(Math.min(1, progress + 0.05))
    else if (e.key === 'ArrowLeft') onSeek(Math.max(0, progress - 0.05))
    else return
    e.preventDefault()
  }

  return (
    <div
      role={onSeek ? 'slider' : undefined}
      aria-label={onSeek ? label : undefined}
      aria-valuemin={onSeek ? 0 : undefined}
      aria-valuemax={onSeek ? 100 : undefined}
      aria-valuenow={onSeek ? Math.round(progress * 100) : undefined}
      tabIndex={onSeek ? 0 : undefined}
      onClick={handleClick}
      onKeyDown={handleKey}
      className={`flex h-8 min-w-0 flex-1 items-center gap-[3px] ${onSeek ? 'cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-rascal-primary' : ''}`}
    >
      {heights.map((h, i) => {
        const active = liveLevels ? true : played(i)
        const barTone = tone === 'light'
          ? active ? 'bg-white' : 'bg-white/35'
          : active ? 'bg-rascal-accent' : 'bg-rascal-el'
        return (
          <span
            key={i}
            className={`w-[3px] shrink-0 rounded-full ${barTone}`}
            style={{ height: `${Math.max(3, Math.round(h * 26))}px` }}
            aria-hidden="true"
          />
        )
      })}
    </div>
  )
}

export default Waveform
