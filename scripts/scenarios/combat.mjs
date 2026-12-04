import { walkTo, tap, toCam, setMove } from './lib.mjs'
export default async (ctx) => {
  const { adv, state, key, canvasShot, page } = ctx
  await page.evaluate(() => { const g = window.__game; g.spawner.paused = true; g.spawnPack(['slime', 'slime', 'slime']) })
  await adv(1800)
  let s = await state()
  console.log('pack', s.enemies)
  await canvasShot('c01_wave')
  // chase nearest enemy and swing
  let shots = 0
  for (let round = 0; round < 40 && shots < 6; round++) {
    s = await state()
    const es = s.enemies.filter(e => e.state !== 'spawn')
    if (!es.length) { await adv(300); continue }
    es.sort((a, b) => Math.hypot(a.x - s.hero.x, a.y - s.hero.y) - Math.hypot(b.x - s.hero.x, b.y - s.hero.y))
    const e = es[0]
    const d = Math.hypot(e.x - s.hero.x, e.y - s.hero.y)
    if (d > 20) { await walkTo(ctx, e.x, e.y, 18, 400); continue }
    // face it
    const [cx, cy] = toCam(s, (e.x - s.hero.x) / d, (e.y - s.hero.y) / d)
    await setMove(key, cx, cy)
    await adv(16)
    await setMove(key, 0, 0)
    await tap(ctx, 'attack')
    for (let i = 0; i < 8; i++) {
      await adv(16)
      const st = await state()
      if (st.feel.hitStopMs > 0 || st.feel.impactFrame) {
        await canvasShot(`c1${shots}_${st.feel.impactFrame ? 'impact' : 'stop'}`)
        shots++
        break
      }
    }
    await adv(60)
    await tap(ctx, 'attack')
    await adv(200)
    await tap(ctx, 'attack')
    await adv(120)
    if (round % 3 === 0) await canvasShot(`c2${round}_fight`)
  }
  s = await state()
  console.log(JSON.stringify(s.feel), 'kills', s.kills, 'hp', s.hero.hp)
}
