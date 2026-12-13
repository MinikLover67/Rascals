// Renders docs/branding/social-preview-1920x560.png (GitHub social preview)
// from banner-social.html at exactly 1920x560, palette-quantized via ffmpeg
// to land at ~50 KB. Run: node scripts/brag/make-social-preview.mjs
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..')
const out = join(root, 'docs', 'branding', 'social-preview-1920x560.png')
mkdirSync(dirname(out), { recursive: true })

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1920, height: 560 }, deviceScaleFactor: 1 })
await page.goto(pathToFileURL(join(here, 'banner-social.html')).href)
await page.waitForTimeout(2500)
await page.screenshot({ path: out })
await browser.close()

// Palette-quantize (20 colors, no dither) — the photo cards make a raw
// screenshot ~400 KB; this lands ≈50 KB at 1920x560 with mild banding only
// in the soft glows. Skipped silently when ffmpeg is unavailable.
try {
  const pal = join(tmpdir(), 'rascals-social-pal.png')
  const quantized = join(tmpdir(), 'rascals-social-pal-out.png')
  execFileSync('ffmpeg', ['-y', '-i', out, '-vf', 'palettegen=max_colors=20:stats_mode=diff', pal], { stdio: 'ignore' })
  execFileSync(
    'ffmpeg',
    ['-y', '-i', out, '-i', pal, '-filter_complex', 'paletteuse=dither=none', '-compression_level', '9', quantized],
    { stdio: 'ignore' },
  )
  copyFileSync(quantized, out)
} catch {
  console.warn('ffmpeg unavailable — wrote full-size PNG instead of the ~50 KB quantized one')
}
console.log('wrote', out)
