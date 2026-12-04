import fs from 'node:fs'
// Tour: a canvas shot at every teleport target (regions, shrines, crossings) plus the HUD.
// ROUND prefixes the files. ONLY=id1,id2 limits the stops.
export default async (ctx) => {
  const { adv, page, out, state } = ctx
  const R = process.env.ROUND || 'r0'
  const only = (process.env.ONLY || '').split(',').filter(Boolean)
  const native = async (name) => {
    const url = await page.evaluate(() => window.__game.renderer.low.toDataURL('image/png'))
    fs.writeFileSync(`${out}/${R}_${name}.png`, Buffer.from(url.split(',')[1], 'base64'))
  }
  await page.evaluate(() => { window.__game.spawner.paused = true })
  const t = await page.evaluate(() => window.__game.teleportTargets())
  const stops = [...t.regions.map(r => ['region', r.id]), ...t.shrines.map(r => ['shrine', r.id]), ...t.crossings.map(r => ['crossing', r.id])]
  for (const [kind, id] of stops) {
    if (only.length && !only.includes(id)) continue
    const ok = await page.evaluate(i => window.teleport(i), id)
    await adv(700)
    const s = await state()
    console.log(kind, id, ok, s.hero.x, s.hero.y, 'region', s.region, 'blocked', s.hero.blocked, 'state', s.hero.state)
    await native(`${kind}_${id}`)
  }
  for (const e of (process.env.EXTRA || '').split(';').filter(Boolean)) {
    const [name, xy] = e.split('=')
    await page.evaluate(i => window.teleport(i), xy)
    await adv(700)
    await native(name)
  }
}
