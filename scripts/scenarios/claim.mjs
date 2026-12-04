// Claim sequence beats for one shrine. ITEM=0..5 (tour order), TAG prefixes the files.
// CLEAR=1 removes nearby props for a clean study; default leaves the forest alone.
import { walkTo } from './lib.mjs'
export default async (ctx) => {
  const { adv, state, canvasShot, page } = ctx
  const i = Number(process.env.ITEM || 0)
  let s = await state()
  const sh = s.gear.shrines[i]
  const tag = process.env.TAG || sh.item
  await page.evaluate(([x, y, clear, pre]) => {
    const g = window.__game
    g.enemies = []; g.waveTimer = 99
    if (clear) g.world.props = g.world.props.filter(p => Math.hypot(p.x - x, p.y - y) > 110 || p.type === 'tuft' || p.type === 'flower')
    for (const k of pre) { const s2 = g.legend.shrines[k]; g.legend.claimed.add(s2.item.id); s2.claimed = true; if (s2.item.kind === 'weapon') g.legend.equipWeapon(s2.item.index); else g.legend.toggleGear(s2.item.index) }
    g.legend.equipT = 9
    g.hero.x = x - 48; g.hero.y = y + 8; g.camX = x - 30; g.camY = y + 8; g.hc.safeX = g.hero.x; g.hc.safeY = g.hero.y
  }, [sh.x, sh.y, !!process.env.CLEAR, (process.env.PRE || '').split(',').filter(Boolean).map(Number)])
  await adv(700)
  await canvasShot(`${tag}_00_shrine`)
  await ctx.key('right', true)
  for (let k = 0; k < 120; k++) {
    await adv(16)
    s = await state()
    if (s.gear.claiming) break
  }
  await ctx.key('right', false)
  console.log('claiming', JSON.stringify(s.gear.claiming), s.hero.state)
  const beats = [[130, '01_slow'], [170, '02_reach'], [130, '03_raise'], [116, '04_flash'], [34, '05_impact'], [130, '06_card'], [400, '07_hold'], [380, '08_hold2'], [200, '09_equip_a'], [130, '10_equip_b'], [130, '11_equip_c'], [100, '12_sky'], [300, '13_end'], [500, '14_after'], [1500, '15_play']]
  let t = 0
  for (const [ms, n] of beats) { await adv(ms); t += ms; await canvasShot(`${tag}_${n}`) }
  s = await state()
  console.log('after', JSON.stringify({ weapon: s.gear.weapon, worn: s.gear.worn, claimed: s.gear.claimed, state: s.hero.state, scale: s.gear.timeScale }))
}
