import { chromium } from 'playwright'
import { copyFileSync, mkdirSync } from 'node:fs'
const OUT = process.env.BRAG_OUT || 'scripts/brag'
mkdirSync(`${OUT}/video`, { recursive: true })
const b = await chromium.launch()
const ctx = await b.newContext({
  viewport: { width: 1920, height: 480 },
  recordVideo: { dir: `${OUT}/video`, size: { width: 1920, height: 480 } },
})
const p = await ctx.newPage()
await p.goto(`file:///C:/Users/Minik/Rascals/${OUT}/banner.html`)
await p.waitForTimeout(7200)
const videoPath = await p.video().path()
await p.screenshot({ path: `${OUT}/banner-still.png` })
await ctx.close()
await b.close()
copyFileSync(videoPath, `${OUT}/banner.webm`)
console.log('recorded:', videoPath)
