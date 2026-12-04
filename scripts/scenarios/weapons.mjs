// Each weapon's 3-hit combo against tough dummies, then its L3 finisher. WEAPON=0..3, GEAR=mask.
import { setMove } from './lib.mjs'
export default async (ctx) => {
  const { adv, state, key, canvasShot, page } = ctx
  const w = Number(process.env.WEAPON || 0), gear = Number(process.env.GEAR || 0)
  const tag = process.env.TAG || `w${w}`
  await page.evaluate(([w, gear]) => {
    const g = window.__game, x = 348, y = 424
    g.legend.grantAll(); g.legend.equipWeapon(w)
    for (let i = 0; i < 3; i++) if (!(gear & (1 << i))) g.legend.toggleGear(i)
    g.legend.equipT = 9
    g.world.props = g.world.props.filter(p => Math.hypot(p.x - x, p.y - y) > 125 || p.type === 'tuft' || p.type === 'flower')
    g.hero.x = x - 30; g.hero.y = y; g.camX = x; g.camY = y; g.hc.safeX = x; g.hc.safeY = y
    g.enemies = []; g.wave = 0; g.waveTimer = 0
    g.hurtHero = () => {} // dummies only: nothing interrupts the study
  }, [w, gear])
  await adv(1400)
  const dummies = (hp) => page.evaluate((hp) => {
    const g = window.__game, h = g.hero
    g.waveTimer = 99
    g.enemies.forEach((e, i) => { e.x = h.x + 30 + i * 30; e.y = h.y + (i % 2 ? 9 : -7); e.hp = hp; e.maxHp = hp; e.spawnT = 1; e.state = 'idle'; e.stateT = 0; e.stunT = 5; e.kx = e.ky = 0 })
    h.hp = h.maxHp
  }, hp)
  await dummies(60)
  await setMove(key, 1, 0); await adv(32); await setMove(key, 0, 0)
  const info = () => page.evaluate(() => { const g = window.__game; return { st: g.hero.state, t: g.hero.stateT, c: g.hc.combo } })
  for (let hit = 0; hit < 3; hit++) {
    await key('attack', true); await adv(16); await key('attack', false)
    let shot = 0
    for (let i = 0; i < 60; i++) {
      await adv(16)
      const st = await info()
      const sw = await page.evaluate(() => { const g = window.__game; const s = g.legend.weapon().swings[Math.max(0, g.hc.combo)]; return [s.windup, s.active, s.recover] })
      if (st.st === 'attack' && st.c === hit && st.t > sw[0] + sw[1] * 0.45 && shot === 0) { await canvasShot(`${tag}_a${hit + 1}`); shot = 1 }
      if (st.st === 'attack' && st.c === hit && st.t > sw[0] + sw[1] + 0.03 && shot === 1) { if (hit === 2) await canvasShot(`${tag}_a3_after`); shot = 2 }
      if (st.st === 'attack' && st.c === hit && st.t > sw[0] + sw[1] + sw[2] * 0.6) break
    }
    await dummies(60)
  }
  await adv(900)
  await dummies(60)
  await page.evaluate(() => { const g = window.__game; g.legend.fx = []; g.hero.x = 318; g.hero.y = 424 })
  await dummies(60)
  await setMove(key, 1, 0); await adv(32); await setMove(key, 0, 0)
  // L3: with the crown the hold is half as long
  await key('attack', true)
  for (let i = 0; i < 6; i++) { await adv(600); const q = await state(); if (process.env.DEBUG) console.log(q.hero.state, q.hero.hp, JSON.stringify(q.charge), q.enemies.map(e => e.state)) }
  await canvasShot(`${tag}_L3_hold`); await key('attack', false)
  const beats = [[130, 'L3_a'], [50, 'L3_b'], [34, 'L3_c'], [34, 'L3_d'], [34, 'L3_e'], [50, 'L3_f'], [250, 'L3_g'], [120, 'L3_h'], [150, 'L3_i'], [250, 'L3_j']]
  for (const [ms, n] of beats) { await adv(ms); await canvasShot(`${tag}_${n}`) }
  const s = await state()
  console.log(tag, 'enemy hp', s.enemies.map(e => e.hp), JSON.stringify(s.charge.releases), JSON.stringify(s.feel))
}
