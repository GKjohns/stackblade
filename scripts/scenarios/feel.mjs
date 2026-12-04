import { walkTo, tap, toBank } from './lib.mjs'
// Assertions for the feel toggles: coyote 0 vs 100, hit stop off, impact cap, game over + restart.
export default async (ctx) => {
  const { adv, state, page, canvasShot } = ctx
  const set = o => page.evaluate(o2 => Object.assign(window.__game.s, o2), o)
  // isolate the coyote test from wave combat (enemy hits would drain hp mid-test)
  // and start every trial from the same dry spot on the west bank (walking back off a mid-stream
  // stone with coyote=0 would otherwise drown the hero before the trial starts)
  // (the river now has wadeable margins: he wades in, and the deep channel is where he drops)
  const calm = async () => {
    await page.evaluate(() => { const g = window.__game; g.enemies = []; g.spawner.paused = true; g.hero.hp = g.hero.maxHp; g.hero.z = 0; g.hero.state = 'idle' })
    await toBank(ctx)
  }
  const tryLateHop = async (lateMs) => {
    await calm()
    await ctx.key('right', true)
    let s
    for (let i = 0; i < 80; i++) {
      await adv(16)
      s = await state()
      if (s.hero.overWater && !s.hero.onStone) break
    }
    await adv(lateMs)
    await tap(ctx, 'hop')
    await adv(16)
    s = await state()
    await ctx.key('right', false)
    await adv(900)
    return s.hero.state
  }
  await set({ coyoteMs: 100 })
  console.log('coyote=100, hop 60ms late ->', await tryLateHop(60))
  await set({ coyoteMs: 0 })
  console.log('coyote=0,   hop 60ms late ->', await tryLateHop(60))
  await set({ coyoteMs: 100 })
  // hit stop off: hits should not stop time
  await set({ hitStop: false })
  const before = (await state()).feel.stopsFired
  await page.evaluate(() => { const g = window.__game; g.enemies = []; g.teleport('start'); g.hero.hp = g.hero.maxHp; g.spawner.paused = true; g.spawnPack(['slime', 'slime', 'slime']) })
  await adv(1200)
  for (let i = 0; i < 30; i++) {
    const s = await state()
    const e = s.enemies[0]
    if (!e) break
    await walkTo(ctx, e.x, e.y, 16, 300)
    await tap(ctx, 'attack')
    await adv(200)
  }
  console.log('hitStop off: stops fired delta =', (await state()).feel.stopsFired - before)
  await set({ hitStop: true, reduceFlashing: true })
  // game over
  await page.evaluate(() => { const g = window.__game; g.hero.hp = 1; g.hc.iframes = 0; g.hurtHero(g.hero, 1) })
  await adv(1200)
  let s = await state()
  console.log('after lethal hit:', s.mode, s.hero.state)
  await canvasShot('f01_gameover')
  await tap(ctx, 'restart')
  await adv(100)
  s = await state()
  console.log('after R:', s.mode, s.hero.hp, s.kills)
  await set({ reduceFlashing: false })
}
