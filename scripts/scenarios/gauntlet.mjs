import { walkTo, tap, toCam, setMove } from './lib.mjs'
import fs from 'node:fs'
// Art-direction gauntlet captures. Prefix from env ROUND (e.g. r01). Saves the canvas shots plus
// native-resolution buffer dumps (*_native.png) for cheap 1:1 inspection.
export default async (ctx) => {
  const { adv, state, key, canvasShot, page, out } = ctx
  const R = process.env.ROUND || 'r00'
  const native = async name => {
    const url = await page.evaluate(() => window.__game.renderer.low.toDataURL('image/png'))
    fs.writeFileSync(`${out}/${R}_${name}_native.png`, Buffer.from(url.split(',')[1], 'base64'))
  }
  const both = async name => { await canvasShot(`${R}_${name}`); await native(name) }
  // 1. idle scene + full page
  await adv(1200)
  await page.screenshot({ path: `${out}/${R}_page.png` })
  await both('scene')
  // 2. mid-combat: wave 3 roster placed in a ring around the hero, then fight
  await page.evaluate(() => {
    const g = window.__game
    g.spawnPack(['slime', 'goblin', 'slime', 'goblin'])
    const h = g.hero
    g.enemies.forEach((e, i) => {
      const a = i / g.enemies.length * Math.PI * 2 + 0.4
      e.x = h.x + Math.cos(a) * (34 + (i % 2) * 14)
      e.y = h.y + Math.sin(a) * (30 + (i % 2) * 12)
    })
  })
  await adv(900)
  let got = { tele: false, swing: false }
  for (let round = 0; round < 40 && !(got.tele && got.swing); round++) {
    const s = await state()
    const es = s.enemies.filter(e => e.state !== 'spawn' && e.state !== 'dying')
    if (!es.length) break
    if (!got.tele && es.some(e => e.state === 'windup' || e.state === 'crouch')) { await both('telegraph'); got.tele = true }
    es.sort((a, b) => Math.hypot(a.x - s.hero.x, a.y - s.hero.y) - Math.hypot(b.x - s.hero.x, b.y - s.hero.y))
    const e = es[0]
    const d = Math.hypot(e.x - s.hero.x, e.y - s.hero.y)
    if (d > 22) { await walkTo(ctx, e.x, e.y, 20, 200); continue }
    const [cx, cy] = toCam(s, (e.x - s.hero.x) / d, (e.y - s.hero.y) / d)
    await setMove(key, cx, cy); await adv(16); await setMove(key, 0, 0)
    await tap(ctx, 'attack')
    await adv(70)
    const st = await state()
    if (!got.swing && st.hero.state === 'attack' && !st.feel.impactFrame) { await both('combat'); got.swing = true }
    await adv(250)
  }
  // 3. camera rotated, near the ford
  await page.evaluate(() => { const g = window.__game; g.enemies = []; g.spawner.paused = true })
  const sx = 448 + 26 * Math.sin(302 / 74) + 10 * Math.sin(302 / 23 + 1.3)
  await walkTo(ctx, sx - 40, 318, 4, 5000)
  await tap(ctx, 'rotR')
  await adv(500)
  await both('rot45')
  await tap(ctx, 'rotR')
  await tap(ctx, 'rotR')
  await adv(600)
  await both('rot135')
  console.log('state', JSON.stringify((await state()).hero))
}
