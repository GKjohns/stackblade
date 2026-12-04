import { tap, toBank, calm } from './lib.mjs'
// Wade in off the west bank, hop the deep channel pressing late (coyote), rotate the camera.
export default async (ctx) => {
  const { adv, state, canvasShot } = ctx
  await calm(ctx)
  await toBank(ctx)
  await adv(300)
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
