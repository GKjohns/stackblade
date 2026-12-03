// Steering helpers for scripted runs (camera angle is respected).
export async function setMove(key, dx, dy) {
  for (const k of ['up', 'down', 'left', 'right']) await key(k, false)
  if (dx > 0.3) await key('right', true)
  if (dx < -0.3) await key('left', true)
  if (dy > 0.3) await key('down', true)
  if (dy < -0.3) await key('up', true)
}
// world dir -> camera dir
export function toCam(s, dx, dy) {
  const c = Math.cos(-s.camera.angle), n = Math.sin(-s.camera.angle)
  return [dx * c - dy * n, dx * n + dy * c]
}
export async function walkTo(ctx, tx, ty, stopDist = 4, maxMs = 6000) {
  const { adv, state, key } = ctx
  for (let t = 0; t < maxMs; t += 50) {
    const s = await state()
    const dx = tx - s.hero.x, dy = ty - s.hero.y
    const d = Math.hypot(dx, dy)
    if (d < stopDist) break
    const [cx, cy] = toCam(s, dx / d, dy / d)
    await setMove(key, cx, cy)
    await adv(50)
  }
  await setMove(key, 0, 0)
}
export async function tap(ctx, k, ms = 16) {
  await ctx.key(k, true)
  await ctx.adv(ms)
  await ctx.key(k, false)
}
