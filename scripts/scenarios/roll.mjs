import { tap } from './lib.mjs'
import fs from 'node:fs'
// Capture the dodge roll mid-dash (afterimages) for the gauntlet.
export default async ({ page, adv, key, out }) => {
  const R = process.env.ROUND || 'r00'
  await adv(600)
  await key('right', true)
  await adv(200)
  await tap({ key, adv }, 'dodge')
  await adv(130)
  const url = await page.evaluate(() => window.__game.renderer.low.toDataURL('image/png'))
  fs.writeFileSync(`${out}/${R}_roll_native.png`, Buffer.from(url.split(',')[1], 'base64'))
  await key('right', false)
  console.log(JSON.parse(await page.evaluate(() => window.render_game_to_text())).hero.state)
}
