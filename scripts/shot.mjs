// Load the game, drive scripted input via advanceTime, screenshot. Usage: node scripts/shot.mjs <outdir> [scenario]
import { chromium } from './pw.mjs'
import fs from 'node:fs'
const out = process.argv[2] || 'verification'
const scenario = process.argv[3] || 'basic'
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const errs = []
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()) })
page.on('pageerror', e => errs.push('pageerror: ' + String(e)))
await page.goto('http://localhost:3190/')
await page.waitForFunction(() => typeof window.advanceTime === 'function', null, { timeout: 60000 })
const adv = ms => page.evaluate(m => window.advanceTime(m), ms)
const state = () => page.evaluate(() => JSON.parse(window.render_game_to_text()))
const key = (k, down) => page.evaluate(([k, d]) => window.__game.input[d ? 'press' : 'release'](k), [k, down])
const canvasShot = name => page.locator('canvas').screenshot({ path: `${out}/${name}.png` })
await adv(100)
const mod = await import(`./scenarios/${scenario}.mjs`)
await mod.default({ page, adv, state, key, canvasShot, out })
console.log('console:', JSON.stringify(errs.slice(0, 20), null, 1))
await browser.close()
