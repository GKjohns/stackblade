import fs from 'node:fs'
import { tap } from './lib.mjs'
// Enemy + environment captures: a staged fight (every enemy type around the hero), the forest
// edge under the canopy (x-ray window), the stream ford, and a rotated view. Prefix from env
// ROUND. Saves canvas shots plus native 1:1 buffer dumps (*_native.png).
export default async (ctx) => {
  const { adv, state, canvasShot, page, out } = ctx
  const R = process.env.ROUND || 'r0'
  const both = async (name) => {
    await canvasShot(`${R}_${name}`)
    const url = await page.evaluate(() => window.__game.renderer.low.toDataURL('image/png'))
    fs.writeFileSync(`${out}/${R}_${name}_native.png`, Buffer.from(url.split(',')[1], 'base64'))
  }
  const calm = () => page.evaluate(() => { const g = window.__game; g.enemies = []; g.corpses = []; g.spawner.paused = true; g.hero.hp = g.hero.maxHp; g.hc.iframes = 0 })
  const place = (x, y) => page.evaluate(([x, y]) => { const g = window.__game; g.hero.x = x; g.hero.y = y; g.hc.safeX = x; g.hc.safeY = y; g.camX = x; g.camY = y }, [x, y])
  await calm()
  await adv(600)
  await both('clearing')
  // staged fight: two of each around the hero, invulnerable hero so the poses play out
  await page.evaluate(() => {
    const g = window.__game
    g.spawnPack(['slime', 'goblin', 'wolf', 'slime', 'goblin', 'wolf'])
    const h = g.hero
    const types = ['slime', 'goblin', 'wolf', 'slime', 'goblin', 'wolf']
    g.enemies.length = Math.min(g.enemies.length, 6)
    g.enemies.forEach((e, i) => {
      const a = i / g.enemies.length * Math.PI * 2 + 0.5
      e.type = types[i % 6]
      e.r = e.type === 'wolf' ? 7 : 6
      e.x = h.x + Math.cos(a) * (46 + (i % 2) * 16)
      e.y = h.y + Math.sin(a) * (40 + (i % 2) * 12)
      e.hp = e.maxHp = 9
    })
    g.spawner.paused = true
  })
  await adv(250)
  await both('spawn')
  const seen = new Set()
  for (let i = 0; i < 260 && seen.size < 5; i++) {
    await page.evaluate(() => { const g = window.__game; g.hero.hp = g.hero.maxHp; g.hc.iframes = 1 })
    await adv(33)
    const s = await state()
    for (const e of s.enemies) {
      const k = `${e.type}_${e.state}`
      if (['goblin_windup', 'goblin_swing', 'wolf_crouch', 'wolf_lunge', 'slime_leap'].includes(k) && !seen.has(k)) {
        seen.add(k)
        await both(k)
      }
    }
  }
  // kill them all at once: death clips
  await page.evaluate(() => { const g = window.__game; for (const e of g.enemies) { e.hp = 0; e.state = 'dying'; e.stateT = 0 } })
  await adv(200)
  await both('deaths_a')
  await adv(250)
  await both('deaths_b')
  await calm()
  // forest edge: the hero under the canopy on the north rim
  await place(505, 800) // Palewood Trail, under the Deepwood's eaves
  await adv(500)
  await both('edge_north')
  await place(340, 1110) // the glade's south-west rim
  await adv(500)
  await both('edge_southwest')
  // the ford
  await page.evaluate(() => window.teleport('broadford'))
  await adv(500)
  await both('ford')
  await tap(ctx, 'rotR')
  await adv(500)
  await both('ford_rot45')
  console.log('seen', [...seen].join(','), 'props', await page.evaluate(() => window.__game.world.props.length))
}
