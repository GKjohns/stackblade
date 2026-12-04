import { walkTo, tap, toCam, setMove } from './lib.mjs'
// Jump to wave 3 (wolves + goblins + slimes), fight, capture telegraphs, hits and a kill.
export default async (ctx) => {
  const { adv, state, key, canvasShot, page } = ctx
  await page.evaluate(() => { const g = window.__game; g.spawnPack(['slime', 'goblin', 'slime', 'goblin']) })
  await adv(900)
  await canvasShot('s01_wave3')
  let shots = 0
  for (let round = 0; round < 60; round++) {
    const s = await state()
    if (s.mode !== 'playing') break
    const es = s.enemies.filter(e => e.state !== 'spawn' && e.state !== 'dying')
    if (!es.length) break
    es.sort((a, b) => Math.hypot(a.x - s.hero.x, a.y - s.hero.y) - Math.hypot(b.x - s.hero.x, b.y - s.hero.y))
    const e = es[0]
    const d = Math.hypot(e.x - s.hero.x, e.y - s.hero.y)
    if (d > 22) { await walkTo(ctx, e.x, e.y, 20, 250); continue }
    const [cx, cy] = toCam(s, (e.x - s.hero.x) / d, (e.y - s.hero.y) / d)
    await setMove(key, cx, cy); await adv(16); await setMove(key, 0, 0)
    for (let k = 0; k < 3; k++) {
      await tap(ctx, 'attack')
      for (let i = 0; i < 14; i++) {
        await adv(16)
        const st = await state()
        if (shots < 8 && (st.feel.hitStopMs > 0)) { await canvasShot(`s1${shots}_${st.feel.impactFrame ? 'impact' : 'hit'}`); shots++; break }
      }
    }
    if (round % 6 === 0) await canvasShot(`s2${String(round).padStart(2, '0')}_melee`)
  }
  const s = await state()
  console.log('kills', s.kills, 'hp', s.hero.hp, JSON.stringify(s.feel))
}
