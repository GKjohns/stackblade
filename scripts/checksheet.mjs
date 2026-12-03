// Renders /check (8-angle stack sweep of every model) to a PNG.
import { chromium } from './pw.mjs'
const out = process.argv[2] || 'verification/checksheet.png'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1800, height: 1000 } })
const errs = []
page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
page.on('pageerror', e => errs.push(String(e)))
await page.goto('http://localhost:3190/check?scale=' + (process.argv[3] || 2))
await page.waitForFunction(() => window.__checkReady, null, { timeout: 60000 })
await page.locator('canvas').screenshot({ path: out })
console.log('errors:', errs)
await browser.close()
