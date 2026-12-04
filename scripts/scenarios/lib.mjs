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

// A dry spot on the west bank at world row y (default: a plain stretch with a deep channel and no
// crossing), plus the river there. Teleports the hero onto it.
export async function toBank(ctx, y = 900) {
  const r = await ctx.page.evaluate((y) => {
    const g = window.__game
    const sx = g.river.x(y), half = g.river.half(y), deep = g.river.deep(y)
    g.teleport(`${Math.round(sx - half - 14)},${y}`)
    g.hero.facing = 0
    return { sx, half, deep, x: g.hero.x, y: g.hero.y }
  }, y)
  await ctx.adv(50)
  return r
}
// Quiet world for a scripted test: no ambient spawns, nothing alive, full health.
export const calm = ctx => ctx.page.evaluate(() => { const g = window.__game; g.spawner.paused = true; g.enemies = []; g.corpses = []; g.hero.hp = g.hero.maxHp; g.hc.iframes = 0 })
// An open stage in the Waking Glade, well away from every shrine.
export const STAGE = [640, 1090]
