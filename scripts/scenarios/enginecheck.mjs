import fs from 'node:fs'
// Engine-pass checks: light pools under a fight (and held steady with reduce-flashing), the
// firefly trail, ambient air, the M map toggle. Captures go to <out>/<ROUND>_*.png.
export default async ({ page, adv, out, key }) => {
  const R = process.env.ROUND || 'e0'
  let fails = 0
  const check = (name, ok, info = '') => { console.log(ok ? 'PASS ' : 'FAIL ', name, info); if (!ok) fails++ }
  const native = async (name) => {
    const url = await page.evaluate(() => window.__game.renderer.low.toDataURL('image/png'))
    fs.writeFileSync(`${out}/${R}_${name}.png`, Buffer.from(url.split(',')[1], 'base64'))
  }
  // total light energy in the frame (the renderer's additive buffer)
  const glow = () => page.evaluate(() => { const g = window.__game; g.render(); let s = 0; for (const v of g.renderer.glow) s += v; return Math.round(s) })
  const w = await page.evaluate(() => { const g = window.__game; g.spawner.paused = true; return { lights: g.world.lights.length, flies: g.world.fireflies.length, ambient: g.world.regions.filter(r => r.def.ambient).map(r => r.def.id) } })
  check('regions placed light pools', w.lights >= 10, `${w.lights} lights, ${w.flies} firefly drifts`)
  check('ambient air in Palewood, Owl\'s Hush, Larksward', ['palewood', 'owlshush', 'larksward'].every(id => w.ambient.includes(id)), w.ambient.join(','))

  // ---- a fight in the Gloamhollow moon pool
  await page.evaluate(() => { const g = window.__game; g.hurtHero = () => {}; g.teleport('1545,452'); g.spawnPack(['wolf', 'goblin', 'goblin', 'slime']) })
  await adv(1600)
  check('the moon pool lights the frame', await glow() > 0)
  await native('fight_moonpool')

  // ---- reduce-flashing: pools hold steady (no flicker, pulse at half depth and slow)
  await page.evaluate(() => { const g = window.__game; g.enemies = []; g.teleport('1640,935') })
  await adv(300)
  const sample = async (n) => { const v = []; for (let i = 0; i < n; i++) { await adv(50); v.push(await glow()) } return v }
  const swing = v => (Math.max(...v) - Math.min(...v)) / Math.max(...v)
  const live = await sample(40)
  await page.evaluate(() => { window.__game.s.reduceFlashing = true })
  const calm = await sample(40)
  await page.evaluate(() => { window.__game.s.reduceFlashing = false })
  // largest frame-to-frame step at 20 fps sampling: a strobe would be tens of percent
  const step = v => Math.max(...v.slice(1).map((x, i) => Math.abs(x - v[i]) / Math.max(...v)))
  check('Cold Hearth embers waver', swing(live) > 0.03, `swing ${(swing(live) * 100).toFixed(1)}%`)
  check('never a strobe (largest 50 ms step under 8%)', step(live) < 0.08, `${(step(live) * 100).toFixed(1)}%`)
  check('reduce-flashing steadies them', swing(calm) < swing(live) * 0.6 && step(calm) < 0.02, `swing ${(swing(calm) * 100).toFixed(1)}%, step ${(step(calm) * 100).toFixed(2)}%`)
  await native('hearth_embers')

  // ---- the firefly trail to Owl's Hush, the hush itself, Mooncove's caps
  for (const [name, at] of [['firefly_trail', '1722,566'], ['owlshush_moonlight', '1850,676'], ['mooncove_caps', '1004,1652'], ['palewood_petals', '330,424'], ['larksward_pollen', '1420,1440']]) {
    await page.evaluate(i => window.__game.teleport(i), at)
    await adv(700)
    await native(name)
  }

  // ---- M hides and shows the minimap
  const ui = () => page.evaluate(() => { const g = window.__game; g.render(); const r = g.renderer; let n = 0; for (let y = 8; y < 50; y++) for (let x = r.low.width - 56; x < r.low.width - 8; x++) if (r.ui[y * r.low.width + x] !== 255) n++; return n })
  const on = await ui()
  await key('map', true); await adv(32); await key('map', false)
  const off = await ui()
  check('M hides the minimap', off < on * 0.4 && await page.evaluate(() => window.__game.nav.mapOff === true), `${on} -> ${off} HUD px`)
  await native('hud_map_off')
  await key('map', true); await adv(32); await key('map', false)
  check('M shows it again', await ui() === on)
  await native('hud_map_on')
  console.log(fails ? `ENGINE: ${fails} FAILED` : 'ENGINE: all checks passed')
}
