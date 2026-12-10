/** Dot colours for the shared ping chip. Kept out of the component so the
 *  component file stays fast-refresh friendly. */
export const PING_COLORS: Record<string, string> = {
  good: 'bg-rascal-green',
  ok: 'bg-rascal-amber',
  bad: 'bg-rascal-red',
  none: 'bg-rascal-dim/40',
}
