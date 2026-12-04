// Functional checks for the gear abilities + charge rules, with a few captures.
import { setMove } from './lib.mjs'
export default async (ctx) => {
  const { adv, state, key, canvasShot, page } = ctx
  const tag = process.env.TAG || 'gp'
  const stage = () => page.evaluate(() => {
    const g = window.__game, x = 340, y = 505 // open ground well away from every shrine
    g.world.props = g.world.props.filter(p => Math.hypot(p.x - x, p.y - y) > 125 || p.type === 'tuft' || p.type === 'flower')
    g.hero.x = x; g.hero.y = y; g.camX = x; g.camY = y; g.hc.safeX = x; g.hc.safeY = y; g.hero.z = 0; g.hero.state = 'idle'
    g.enemies = []; g.waveTimer = 99; g.hero.hp = g.hero.maxHp; g.legend.equipT = 9
  })
  await stage()
  // 1. no greaves: a second hop press in the air does nothing
  await key('hop', true); await adv(16); await key('hop', false); await adv(180)
  await key('hop', true); await adv(16); await key('hop', false); await adv(60)
  let s = await state()
  console.log('no greaves: airHops =', s.charge.airHops, 'z', s.hero.z)
  await adv(700)
  // 2. charge time without / with the crown
  const timeToL3 = async () => {
    await key('attack', true)
    let t = 0
    for (; t < 4000; t += 16) { await adv(16); if ((await state()).charge.tier === 3) break }
    await key('attack', false); await adv(1500)
    return t
  }
  console.log('L3 after', await timeToL3(), 'ms (no crown)')
  await page.evaluate(() => { const g = window.__game; g.legend.grantAll(); g.legend.equipWeapon(0); g.legend.equipT = 9 })
  await adv(600)
  await canvasShot(`${tag}_all_gear_idle`)
  console.log('L3 after', await timeToL3(), 'ms (Stagcrown)')
  // 3. greaves: air hop
  await stage()
  await setMove(key, 1, 0)
  await key('hop', true); await adv(16); await key('hop', false); await adv(200)
  const z1 = (await state()).hero.z
  await key('hop', true); await adv(16); await key('hop', false); await adv(34)
  await canvasShot(`${tag}_airhop`)
  await adv(120)
  s = await state()
  console.log('greaves: airHops =', s.charge.airHops, 'z before', z1, 'z after', s.hero.z, s.hero.state)
  await setMove(key, 0, 0)
  await adv(900)
  // 4. mantle: glide through a pack
  await stage()
  await page.evaluate(() => { const g = window.__game; g.wave = 0; g.waveTimer = 0 })
  await adv(1400)
  await page.evaluate(() => {
    const g = window.__game, h = g.hero
    g.waveTimer = 99; g.hurtHero = () => {}
    g.enemies.forEach((e, i) => { e.x = h.x - 26 - i * 16; e.y = h.y + (i % 2 ? 5 : -5); e.hp = 9; e.spawnT = 1; e.state = 'idle'; e.stunT = 5 })
  })
  await setMove(key, -1, 0); await adv(32)
  await key('dodge', true); await adv(16); await key('dodge', false)
  await adv(130); await canvasShot(`${tag}_glide_a`)
  await adv(100); await canvasShot(`${tag}_glide_b`)
  await setMove(key, 0, 0); await adv(400)
  s = await state()
  console.log('glide: enemy hp', s.enemies.map(e => e.hp), 'hero', s.hero.state)
  await stage()
  await adv(300)
  // 5. feel lab: charge off -> holding never winds up; tap still swings
  await page.evaluate(() => { window.__game.s.charge = false })
  await key('attack', true); await adv(1200)
  s = await state()
  console.log('charge off: state', s.hero.state, 'tier', s.charge.tier)
  await key('attack', false)
  await page.evaluate(() => { window.__game.s.charge = true; window.__game.s.chargeScale = 0.5 })
  console.log('L3 after', await timeToL3(), 'ms (crown + scale 0.5)')
  await page.evaluate(() => { window.__game.s.chargeScale = 1 })
  // 6. mashing attack never produces a release
  for (let i = 0; i < 9; i++) { await key('attack', true); await adv(50); await key('attack', false); await adv(50) }
  await adv(500)
  s = await state()
  console.log('after mash: releases', JSON.stringify(s.charge.releases), 'state', s.hero.state)
  // 7. weapon keys
  for (const k of ['2', '3', '4', '1']) { await page.keyboard.press(k); await adv(200); console.log('key', k, '->', (await state()).gear.weapon) }
}
