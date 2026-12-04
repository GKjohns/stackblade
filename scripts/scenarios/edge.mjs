import { walkTo } from './lib.mjs'
import fs from 'node:fs'
// Walk to the clearing's west/south-west edge to inspect the forest wall.
export default async (ctx) => {
  const { page, adv, out } = ctx
  const R = process.env.ROUND || 'r00'
  await page.evaluate(() => { const g = window.__game; g.spawner.paused = true })
  await walkTo(ctx, 384 - 215, 384 + 120, 6, 9000)
  await adv(600)
  await page.locator('canvas').screenshot({ path: `${out}/${R}_edge.png` })
  const url = await page.evaluate(() => window.__game.renderer.low.toDataURL('image/png'))
  fs.writeFileSync(`${out}/${R}_edge_native.png`, Buffer.from(url.split(',')[1], 'base64'))
}
