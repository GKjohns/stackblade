import fs from 'node:fs'
import { tap } from './lib.mjs'
// ms/frame (sim step + render) at a few stops, incl. a busy one with a live pack, plus HUD
// captures: the compass after a 45 degree turn and the whole page.
export default async ({ page, adv, state, out, key }) => {
  const R = process.env.ROUND || 'r1'
  const native = async (name) => {
    const url = await page.evaluate(() => window.__game.renderer.low.toDataURL('image/png'))
    fs.writeFileSync(`${out}/${R}_${name}.png`, Buffer.from(url.split(',')[1], 'base64'))
  }
  const time = () => page.evaluate(() => {
    const g = window.__game
    for (let i = 0; i < 40; i++) { g.step(1 / 60); g.render() }
    const t0 = performance.now()
    for (let i = 0; i < 120; i++) { g.step(1 / 60); g.render() }
    return (performance.now() - t0) / 120
  })
  const s = await state()
  console.log('worldGen', JSON.stringify(s.worldGen))
  for (const id of ['start', 'gloamhollow', 'elderstone', 'larksward', 'oldplank', '505,800']) {
    await page.evaluate((i) => { const g = window.__game; g.spawner.paused = true; g.enemies = []; g.teleport(i) }, id)
    await adv(400)
    console.log(id.padEnd(12), (await time()).toFixed(2), 'ms/frame')
  }
  // busy: Gloamhollow under the pines with six enemies hunting
  await page.evaluate(() => { const g = window.__game; g.hurtHero = () => {}; g.teleport('1470,330'); g.spawnPack(['wolf', 'wolf', 'goblin', 'goblin', 'slime', 'wolf']) })
  await adv(1500)
  console.log('busy (Gloamhollow + 6 enemies)', (await time()).toFixed(2), 'ms/frame')
  await native('busy_gloamhollow')
  await page.evaluate(() => { const g = window.__game; g.enemies = []; g.teleport('start') })
  await adv(300)
  await tap({ key, adv }, 'rotR')
  await adv(600)
  await native('hud_compass_rot45')
  await tap({ key, adv }, 'rotR')
  await adv(600)
  await native('hud_compass_rot90')
  await page.screenshot({ path: `${out}/${R}_page.png` })
}
