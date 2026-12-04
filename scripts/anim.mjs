// Screenshots /anim contact sheets, one PNG per clip.
// Usage: [WHO=slime|goblin|wolf|treant] [PORT=3191] node scripts/anim.mjs [outdir] [clips,comma] [angles] [scale]
import { BASE, chromium } from './pw.mjs'
import fs from 'node:fs'
const out = process.argv[2] || 'verification/anim'
const clips = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3] : ''
const angles = process.argv[4] || '0,45,135'
const scale = process.argv[5] || 3
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1800, height: 1000 } })
const errs = []
page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
page.on('pageerror', e => errs.push(String(e)))
await page.goto(`${BASE}/anim?angles=${angles}&scale=${scale}${clips ? '&clip=' + clips : ''}${process.env.WHO ? '&who=' + process.env.WHO : ''}`)
await page.waitForFunction(() => window.__animReady, null, { timeout: 90000 })
const t0 = Date.now()
for (const el of await page.locator('canvas[data-clip]').all()) {
  const name = await el.getAttribute('data-clip')
  await el.screenshot({ path: `${out}/${process.env.TAG ? process.env.TAG + '_' : ''}${name}.png` })
}
if (process.env.PREVIEW) await page.locator('canvas[data-preview]').screenshot({ path: `${out}/preview.png` })
console.log('errors:', errs, 'ms', Date.now() - t0)
await browser.close()
