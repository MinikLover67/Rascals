// Rascals logo in the UI: just the two chat bubbles (exact FRONTEND-RASCALS
// HTML paths, no tile). File assets (exe/favicon/branding) keep the white tile.
export default function LogoMark({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="Rascals logo"
      style={{ overflow: 'visible' }}
    >
      <title>Rascals</title>
      <path d="M3 4h8a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-3l-3 3v-3h-2a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3z" fill="var(--color-rascal-accent)" />
      <path d="M11 8h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-2l-3 3v-3h-1a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3z" fill="var(--color-rascal-primary)" opacity="0.8" />
    </svg>
  )
}
