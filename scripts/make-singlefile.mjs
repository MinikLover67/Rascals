// Builds rascals-web.html: the web beta as ONE self-contained file.
// Inlines the CSS (fonts as base64 data URIs) and the JS bundle into
// dist-single/index.html. Output: single-file/rascals-web.html — runs
// from file:// or any static host with zero server-side assets.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const dist = join(root, 'dist-single')
let html = readFileSync(join(dist, 'index.html'), 'utf8')

// CSS: find the stylesheet link, inline its content, embed fonts as data URIs.
html = html.replace(
  /<link rel="stylesheet"[^>]*href="\.\/assets\/([^"]+)"[^>]*>/,
  (_, cssFile) => {
    let css = readFileSync(join(dist, 'assets', cssFile), 'utf8')
    // Font urls come out as url(./Font-<hash>.woff2) — relative to the CSS
    // file, i.e. dist-single/assets/. Vite only rewrites the path, it does
    // not inline files this large, so we do it here. (This used to match
    // .ttf only; after the switch to .woff2 the web build silently fell
    // back to system fonts and looked nothing like the desktop app.)
    const FONT_MIME = { woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf' }
    css = css.replace(/url\(\.?\/?([^)]+\.(woff2|woff|ttf|otf))\)/g, (_, file, ext) => {
      const font = readFileSync(join(dist, 'assets', file))
      return `url(data:${FONT_MIME[ext]};base64,${font.toString('base64')})`
    })
    return `<style>\n${css}\n</style>`
  },
)

// JS: inline the module bundle.
html = html.replace(
  /<script type="module"[^>]*src="\.\/assets\/([^"]+)"[^>]*><\/script>/,
  (_, jsFile) => {
    const js = readFileSync(join(dist, 'assets', jsFile), 'utf8')
    // Guard against a literal </script> inside the bundle (would end the tag).
    return `<script type="module">\n${js.replace(/<\/script>/g, '<\\/script>')}\n</script>`
  },
)

// Favicon: inline it too, or the single file loses its icon off-host.
html = html.replace(/<link rel="icon"[^>]*href="[^"]*favicon\.svg"[^>]*>/, () => {
  const svg = readFileSync(join(dist, 'favicon.svg'))
  return `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${svg.toString('base64')}">`
})

if (
  /(?:src|href)="\.\/assets\//.test(html) ||
  /url\(\.\//.test(html) ||
  /\.(woff2|woff|ttf|otf)\)/.test(html)
) {
  throw new Error('unresolved asset/font reference left in HTML — aborting')
}

const outDir = join(root, 'single-file')
mkdirSync(outDir, { recursive: true })
const out = join(outDir, 'rascals-web.html')
writeFileSync(out, html)
console.log('wrote', out, `${(html.length / 1024 / 1024).toFixed(1)} MB`)
