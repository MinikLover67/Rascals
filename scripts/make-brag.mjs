// Brag banner generator: captures fresh app screenshots, records the
// animated 1920x480 banner scene (scripts/brag/banner.html, designed at
// 1280x320 and scaled 1.5x) to video, and converts it to docs/brag.mp4 +
// docs/brag.gif + docs/branding/brag-poster.jpg.
//
// Usage: node scripts/make-brag.mjs
// Needs: dev server reachable at http://localhost:1420/ (starts one if not),
//        ffmpeg (PATH, $FFMPEG_PATH, or @ffmpeg-installer/ffmpeg if installed).
import { spawn, spawnSync } from 'node:child_process'

const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts })
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.status})`)
}

let vite = null
async function ensureDevServer() {
  try { if ((await fetch('http://localhost:1420/')).ok) return } catch {}
  console.log('starting dev server...')
  vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js'], { stdio: 'ignore' })
  for (let i = 0; i < 45; i++) {
    try { if ((await fetch('http://localhost:1420/')).ok) return } catch {}
    await new Promise((r) => setTimeout(r, 1000))
  }
  throw new Error('dev server did not come up')
}

function ffmpegPath() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH
  return spawnSync('ffmpeg', ['-version']).status === 0 ? 'ffmpeg' : null
}

await ensureDevServer()
run(process.execPath, ['scripts/brag/capture-assets.mjs'])
run(process.execPath, ['scripts/brag/record-banner.mjs'])
if (vite) vite.kill()

const ff = ffmpegPath()
if (!ff) {
  console.log('recorded scripts/brag/banner.webm — install ffmpeg (or set FFMPEG_PATH) and re-run conversion manually:')
  console.log('  ffmpeg -i scripts/brag/banner.webm -c:v libx264 -pix_fmt yuv420p docs/brag.mp4')
  process.exit(0)
}
const src = 'scripts/brag/banner.webm'
run(ff, ['-y', '-i', src, '-t', '7', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'docs/brag.mp4'])
run(ff, ['-y', '-i', src, '-t', '7', '-vf', 'fps=8,scale=960:-1:flags=lanczos,palettegen=stats_mode=diff', 'scripts/brag/palette.png'])
run(ff, ['-y', '-i', src, '-t', '7', '-i', 'scripts/brag/palette.png', '-filter_complex', '[0:v]fps=8,scale=960:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4', 'docs/brag.gif'])
run(ff, ['-y', '-ss', '3.5', '-i', src, '-frames:v', '1', '-q:v', '3', 'docs/branding/brag-poster.jpg'])
console.log('brag assets written: docs/brag.mp4, docs/brag.gif, docs/branding/brag-poster.jpg')
