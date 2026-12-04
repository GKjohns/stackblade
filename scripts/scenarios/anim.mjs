import { walkTo, tap, setMove, toCam } from './lib.mjs'
// In-game animation captures: idle, run, the 3-hit combo's smear frames, roll, hop over the stream.
export default async (ctx) => {
  const { adv, state, key, canvasShot, page } = ctx
  const calm = () => page.evaluate(() => { const g = window.__game; g.enemies = []; g.spawner.paused = true; g.hero.hp = g.hero.maxHp })
  await calm()
  await adv(400)
  await key('down', true); await adv(16); await key('down', false); await adv(500)
  await canvasShot('g01_idle')
  // run toward the camera-right, then down
  await key('right', true); await adv(16 * 26); await canvasShot('g02_run_east')
  await key('down', true); await adv(16 * 23); await canvasShot('g03_run_southeast')
  await key('right', false); await key('down', false)
  await adv(300)
  // combo against a slime dropped in front of him
  const s0 = await state()
  await page.evaluate(([x, y]) => {
    const g = window.__game
    g.spawner.paused = true; g.spawnPack(['slime', 'slime', 'slime'])
  }, [s0.hero.x, s0.hero.y])
  await adv(1300)
  await page.evaluate(() => { const g = window.__game; g.spawner.paused = true; for (const e of g.enemies) { e.hp = 9; e.maxHp = 9 } })
  let s = await state()
  const e = s.enemies.sort((a, b) => Math.hypot(a.x - s.hero.x, a.y - s.hero.y) - Math.hypot(b.x - s.hero.x, b.y - s.hero.y))[0]
  if (e) {
    await walkTo(ctx, e.x, e.y, 24, 3000)
    s = await state()
    const e2 = s.enemies.sort((a, b) => Math.hypot(a.x - s.hero.x, a.y - s.hero.y) - Math.hypot(b.x - s.hero.x, b.y - s.hero.y))[0]
    const d = Math.hypot(e2.x - s.hero.x, e2.y - s.hero.y)
    const [cx, cy] = toCam(s, (e2.x - s.hero.x) / d, (e2.y - s.hero.y) / d)
    await setMove(key, cx, cy); await adv(16); await setMove(key, 0, 0)
    for (let hit = 0; hit < 3; hit++) {
      await tap(ctx, 'attack')
      // step until this swing's active phase, then shoot the smear frame
      for (let i = 0; i < 40; i++) {
        await adv(16)
        const st = await page.evaluate(() => { const g = window.__game; return { st: g.hero.state, t: g.hero.stateT, c: g.hc.combo } })
        const windup = hit === 2 ? 0.1 : 0.05
        if (st.st === 'attack' && st.c === hit && st.t > windup + 0.02) break
      }
      await canvasShot(`g1${hit}_combo${hit + 1}`)
      await adv(hit === 2 ? 130 : 60)
      if (hit === 2) await canvasShot('g13_combo3_impact')
    }
    await adv(600)
  }
  await calm()
  // roll
  await key('left', true); await adv(200)
  await tap(ctx, 'dodge'); await adv(16 * 7); await canvasShot('g20_roll_a')
  await adv(16 * 8); await canvasShot('g21_roll_b')
  await key('left', false); await adv(500)
  // hop over the stream at the ford
  const sx = 448 + 26 * Math.sin(302 / 74) + 10 * Math.sin(302 / 23 + 1.3)
  await page.evaluate(x => { const g = window.__game; g.hero.x = x; g.hero.y = 301; g.camX = x; g.camY = 301 }, sx - 50)
  await adv(300)
  await key('right', true)
  let shots = 0
  for (let i = 0; i < 160; i++) {
    await adv(16)
    s = await state()
    if (s.hero.state === 'hop' && shots < 3 && ((shots === 0 && s.hero.z > 4) || (shots === 1 && s.hero.z > 14) || (shots === 2 && s.hero.z < 8 && s.hero.z > 0.5))) {
      await canvasShot(`g3${shots}_hop`)
      shots++
    }
    if (s.hero.state !== 'hop' && s.hero.overWater && !s.hero.onStone) await tap(ctx, 'hop')
    if (s.hero.side === 'east' && !s.hero.overWater && s.hero.state !== 'hop') break
  }
  await key('right', false)
  await adv(30); await canvasShot('g33_land')
  console.log('end', JSON.stringify((await state()).hero))
}
