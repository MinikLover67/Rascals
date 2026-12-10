// The Rascals logo mark — two overlapping speech bubbles (you + your
// friend) on a flat rounded tile. Tile and ink colors come from CSS vars
// (--mark-tile-a/b, --mark-ink, see index.css): a quiet tile in dark theme,
// a light tile with dark ink in light theme, so the mark never reads as a
// blob on light surfaces.

export default function LogoMark({ size = 20, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 256 256"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="Rascals logo"
    >
      <title>Rascals</title>
      <rect width="256" height="256" rx="56" fill="var(--mark-tile-a)" />
      {/* friend's bubble, behind */}
      <g fill="var(--color-rascal-accent, #7c6cff)">
        <rect x="126" y="106" width="96" height="74" rx="26" />
        <path d="M180 176 L180 212 L212 176 Z" />
      </g>
      {/* your bubble, front */}
      <g fill="var(--mark-ink, #ffffff)">
        <rect x="34" y="50" width="126" height="94" rx="32" />
        <path d="M76 138 L76 186 L130 138 Z" />
      </g>
      {/* typing dots */}
      <circle cx="74" cy="97" r="9" fill="var(--mark-tile-b, #141413)" />
      <circle cx="100" cy="97" r="9" fill="var(--mark-tile-b, #141413)" />
      <circle cx="126" cy="97" r="9" fill="var(--mark-tile-b, #141413)" />
    </svg>
  )
}
