// Charge move captures: the wind-up at each tier and each release, for the equipped weapon.
// WEAPON=0..3 picks the weapon (grants everything first when > 0); TAG prefixes the files.
import { setMove } from './lib.mjs'
export default async (ctx) => {
  const { adv, state, key, canvasShot, page } = ctx
  const w = Number(process.env.WEAPON || 0)
  const tag = process.env.TAG || `w${w}`
  const calm = () => page.evaluate(() => { const g = window.__game; g.enemies = []; g.waveTimer = 99; g.hero.hp = g.hero.maxHp })
  await calm()
  await page.evaluate((w) => {
    const g = window.__game
    if (w > 0) { g.legend.grantAll(); g.legend.equipWeapon(w); g.legend.toggleGear(0); g.legend.toggleGear(1); g.legend.toggleGear(2) }
    g.legend.equipT = 9
    // open ground south of the spawn, facing east
    const [x, y] = [348, 424]
    // a clear stage: these are effect studies, the stopgap forest hides the hero's feet here
    if (!window.__keepProps) g.world.props = g.world.props.filter(p => Math.hypot(p.x - x, p.y - y) > 105 || p.type === 'tuft' || p.type === 'flower')
    g.hero.x = x; g.hero.y = y; g.camX = x; g.camY = y; g.hc.safeX = x; g.hc.safeY = y
  }, w)
  await setMove(key, 0.7, 0.7); await adv(60); await setMove(key, 0, 0)
  await adv(500)
  const dummies = () => page.evaluate(() => {
    const g = window.__game, h = g.hero
    const mk = (dx, dy) => { g.wave = 0; }
    return [h.x, h.y]
  })
  await dummies()
  const hold = async (ms, name) => {
    await key('attack', true)
    await adv(ms)
    if (name) await canvasShot(`${tag}_${name}`)
  }
  // wind-up stills
  await hold(480, 'c0_start')
  await adv(330); await canvasShot(`${tag}_c1_L1`)
  await adv(250); await canvasShot(`${tag}_c1b_L1hold`)
  await adv(560); await canvasShot(`${tag}_c2_L2`)
  await adv(600); await canvasShot(`${tag}_c2b_L2hold`)
  await adv(520); await canvasShot(`${tag}_c3_L3ding`)
  await adv(700); await canvasShot(`${tag}_c3b_L3hold`)
  await adv(900); await canvasShot(`${tag}_c3c_L3long`)
  console.log('charging', JSON.stringify((await state()).charge))
  await key('attack', false)
  // L3 release beats
  const beats = [[50, 'r3a_leap'], [100, 'r3b_hang'], [70, 'r3c_cut'], [34, 'r3d_impact'], [50, 'r3e_stop'], [280, 'r3f_after'], [200, 'r3g_pillar'], [300, 'r3h_settle']]
  for (const [ms, n] of beats) { await adv(ms); await canvasShot(`${tag}_${n}`) }
  await adv(900)
  // L1
  await calm()
  await key('attack', true); await adv(900); await key('attack', false)
  await adv(100); await canvasShot(`${tag}_r1a`)
  await adv(60); await canvasShot(`${tag}_r1b`)
  await adv(700)
  // L2
  await key('attack', true); await adv(1700); await key('attack', false)
  await adv(110); await canvasShot(`${tag}_r2a`)
  await adv(80); await canvasShot(`${tag}_r2b`)
  await adv(80); await canvasShot(`${tag}_r2c`)
  await adv(120); await canvasShot(`${tag}_r2d`)
  await adv(700)
  // a tap must still be a plain swing
  await key('attack', true); await adv(16); await key('attack', false); await adv(60)
  const s = await state()
  console.log('tap ->', s.hero.state, 'combo', s.hero.combo, 'releases', JSON.stringify(s.charge.releases))
}
