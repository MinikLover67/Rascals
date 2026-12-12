import type { CSSProperties, ReactNode } from 'react'
import Avatar from './Avatar'
import StyledName from './StyledName'
import { inkOnGradient } from '../lib/color'

/** The profile card exactly as friends see it — shared by ProfileModal and
 *  the Customize preview so both always match. */
export default function ProfileCard({
  name,
  styleId,
  avatarUrl,
  mine = false,
  bannerStyle,
  primary,
  accent,
  bio,
  sub,
  footer,
  headerAction,
  testId,
}: {
  name: string
  styleId?: string
  avatarUrl?: string | null
  mine?: boolean
  bannerStyle?: CSSProperties
  primary: string
  accent: string
  bio: string
  sub?: ReactNode
  footer?: ReactNode
  headerAction?: ReactNode
  testId?: string
}) {
  return (
    <div data-testid={testId} className="relative overflow-hidden rounded-2xl border border-rascal-line bg-rascal-panel shadow-panel">
      <div className="h-24 w-full bg-rascal-rail" style={bannerStyle} />
      {headerAction && <div className="absolute right-2 top-2">{headerAction}</div>}
      <div
        className="px-4 pb-4"
        style={{ background: `linear-gradient(180deg, ${primary}, ${accent})`, color: inkOnGradient(primary, accent) }}
      >
        <span className="-mt-9 mb-2 block w-fit rounded-full ring-4 ring-white/70">
          <Avatar url={avatarUrl} name={name} size={72} mine={mine} />
        </span>
        <StyledName name={name} styleId={styleId} className="block truncate text-lg font-semibold" />
        {sub}
        <div className="mt-1 min-h-[54px]">
          {bio.trim() !== '' ? (
            <p className="line-clamp-3 whitespace-pre-wrap break-words text-[13px] leading-snug opacity-90">{bio}</p>
          ) : (
            <p className="text-[13px] opacity-60">No bio yet</p>
          )}
        </div>
        {footer ?? (
          <div className="mt-3 flex items-center gap-1.5 text-[11px] opacity-80">
            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
            Online
          </div>
        )}
      </div>
    </div>
  )
}
