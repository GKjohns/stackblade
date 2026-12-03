import { walkTo, tap } from './lib.mjs'
// Walk to the main ford (stones near y=302), hop stone to stone pressing late (coyote), rotate camera.
export default async (ctx) => {
  const { adv, state, canvasShot } = ctx
  const sx = 448 + 26 * Math.sin(302 / 74) + 10 * Math.sin(302 / 23 + 1.3)
  await walkTo(ctx, sx - 44, 301, 3)
  await canvasShot('h01_bank')
  let s
  await ctx.key('right', true)
  let shotAir = false
  for (let i = 0; i < 120; i++) {
    await adv(16)
    s = await state()
    if (s.hero.state === 'hop' && s.hero.z > 12 && !shotAir) { await canvasShot('h02_air'); shotAir = true }
    if (s.hero.state !== 'hop' && s.hero.overWater && !s.hero.onStone) await tap(ctx, 'hop')
    if (s.hero.side === 'east' && !s.hero.overWater && s.hero.state !== 'hop') break
  }
  await ctx.key('right', false)
  await adv(300)
  s = await state()
  console.log('after crossing', JSON.stringify(s.hero))
  await canvasShot('h03_across')
  await tap(ctx, 'rotR')
  await adv(120)
  await canvasShot('h04_rotating')
  await adv(300)
  await canvasShot('h05_rot45')
  await tap(ctx, 'rotR')
  await adv(400)
  await canvasShot('h06_rot90')
  console.log(JSON.stringify((await state()).camera))
}
