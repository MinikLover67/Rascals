// Renders docs/branding/social-preview-1920x560.png (GitHub social preview)
// from banner-social.html at exactly 1920x560, palette-quantized via ffmpeg
// to land at ~50 KB. Run: node scripts/brag/make-social-preview.mjs
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..')
const out = join(root, 'docs', 'branding', 'social-preview-1920x560.png')
mkdirSync(dirname(out), { recursive: true })
const rawShot = join(tmpdir(), 'rascals-social-raw.png')

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1920, height: 560 }, deviceScaleFactor: 1 })
await page.goto(pathToFileURL(join(here, 'banner-social.html')).href)
await page.waitForTimeout(2500)
// Never screenshot straight onto the committed banner: a failed quantize
// step would otherwise replace the good ~50 KB file with a ~400 KB raw one.
await page.screenshot({ path: rawShot })
await browser.close()

// Palette-quantize (20 colors, no dither) — the photo cards make a raw
// screenshot ~400 KB; this lands ≈50 KB at 1920x560 with mild banding only
// in the soft glows. Needs a FULL ffmpeg (palettegen/paletteuse): the binary
// Playwright bundles is a minimal screencast build without those filters, so
// it is NOT a fallback — point FFMPEG_PATH at a real one, or keep the
// committed PNG (the fallback below deliberately never overwrites a
// previously quantized file with a 400 KB raw one).
function ffmpegPath() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH
  try {
    const base = join(process.env.LOCALAPPDATA ?? join(tmpdir(), '..', 'Local'), 'ms-playwright')
    for (const dir of readdirSync(base)) {
      if (!dir.startsWith('ffmpeg-')) continue
      const win = join(base, dir, 'ffmpeg-win64.exe')
      const lin = join(base, dir, 'ffmpeg-linux')
      for (const cand of process.platform === 'win32' ? [win, lin] : [lin, win]) {
        try {
          if (statSync(cand).isFile()) return cand
        } catch {
          /* try next */
        }
      }
    }
  } catch {
    /* no playwright cache — give up */
  }
  return 'ffmpeg'
}
let quantizedOk = false
try {
  const pal = join(tmpdir(), 'rascals-social-pal.png')
  const quantized = join(tmpdir(), 'rascals-social-pal-out.png')
  const bin = ffmpegPath()
  execFileSync(bin, ['-y', '-i', rawShot, '-vf', 'palettegen=max_colors=20:stats_mode=diff', pal], { stdio: 'ignore' })
  execFileSync(
    bin,
    ['-y', '-i', rawShot, '-i', pal, '-filter_complex', 'paletteuse=dither=none', '-compression_level', '9', quantized],
    { stdio: 'ignore' },
  )
  // Sanity: a quantized file must actually be much smaller; a stripped
  // ffmpeg that "succeeds" but can't quantize would otherwise replace a
  // good 50 KB banner with a 400 KB one.
  if (statSync(quantized).size < statSync(rawShot).size * 0.5) {
    quantizedOk = true
    copyFileSync(quantized, out)
  }
} catch {
  /* fall through to the raw screenshot */
}
if (!quantizedOk) {
  if (existsSync(out)) {
    console.warn(
      'ffmpeg with palettegen/paletteuse unavailable (set FFMPEG_PATH) — ' +
        'kept the existing committed banner instead of a ~400 KB raw screenshot',
    )
  } else {
    // First run with no committed banner: a raw PNG beats nothing.
    copyFileSync(rawShot, out)
    console.warn('wrote the RAW screenshot — install a full ffmpeg and re-run to quantize to ~50 KB')
  }
}
console.log('wrote', out)
