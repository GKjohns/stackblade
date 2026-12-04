// Contact sheets of the hero in a legendary loadout (via /anim?load=...).
// Usage: node scripts/gearsheet.mjs <outdir> <load> [clips] [angles] [scale]
//   load = weapon (0-3) | worn gear mask << 2   (29 = Rootbreaker + all three gear pieces)
import { chromium } from './pw.mjs'
import fs from 'node:fs'
const [out = 'verification/gear', load = '29', clips = 'idle', angles = '0,45,135,180', scale = '3'] = process.argv.slice(2)
const base = process.env.BASE_URL || `http://localhost:${process.env.PORT || 3190}`
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 2200, height: 1200 } })
const errs = []
page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
page.on('pageerror', e => errs.push(String(e)))
await page.goto(`${base}/anim?angles=${angles}&scale=${scale}&clip=${clips}&load=${load}`)
await page.waitForFunction(() => window.__animReady, null, { timeout: 90000 })
for (const el of await page.locator('canvas[data-clip]').all()) {
  const name = await el.getAttribute('data-clip')
  await el.screenshot({ path: `${out}/load${load}_${name}.png` })
}
console.log('errors:', errs)
await browser.close()
