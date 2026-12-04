import fs from 'node:fs'
import { calm, setMove, tap, walkTo } from './lib.mjs'
// The open world, end to end: teleport to every region and shrine, walk every crossing without a
// hop, take a dunk (half a heart, never lethal, back on the bank), reach both hidden shrines
// through their gaps, check the walk mask, the guard encounter and a region's residents.
// Captures land in the out dir with the ROUND prefix.
export default async (ctx) => {
  const { adv, state, page, out, key } = ctx
  const R = process.env.ROUND || 'r1'
  const shots = !process.env.NOSHOTS
  const fails = []
  const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); if (!ok) fails.push(name) }
  const native = async (name) => {
    if (!shots) return
    const url = await page.evaluate(() => window.__game.renderer.low.toDataURL('image/png'))
    fs.writeFileSync(`${out}/${R}_${name}.png`, Buffer.from(url.split(',')[1], 'base64'))
  }
  const tp = id => page.evaluate(i => window.teleport(i), id)
  const G = fn => page.evaluate(fn)
  await calm(ctx)
  const s0 = await state()
  console.log('worldGen', JSON.stringify(s0.worldGen))
  check('world generation under 1.5 s', s0.worldGen.ms < 1500, `${s0.worldGen.ms} ms`)
  check('starts in the Waking Glade', s0.region === 'wakeglade')
  await native('hud_start')
  const hid = s0.gear.shrines.filter(x => x.hidden)
  check('two hidden shrines, undiscovered at first', hid.length === 2 && hid.every(x => !x.discovered), hid.map(x => x.item).join(','))

  // ---- 1. every region
  const t = await G(() => window.__game.teleportTargets())
  for (const r of t.regions) {
    const ok = await tp(r.id)
    await adv(900)
    const s = await state()
    check(`teleport region ${r.id}`, ok && s.region === r.id && !s.hero.blocked && s.hero.state === 'idle', `at ${s.hero.x},${s.hero.y} toast ${s.toast}`)
    await native(`region_${r.id}`)
  }
  check('all regions explored on the map', (await state()).explored.length === t.regions.length)
  await native('hud_explored')

  // ---- 2. every shrine: stands beside it, not claiming, on open ground
  for (const sh of t.shrines) {
    const ok = await tp(sh.id)
    await adv(500)
    const s = await state()
    const me = s.gear.shrines.find(x => x.item === sh.id)
    const d = Math.hypot(me.x - s.hero.x, me.y - s.hero.y)
    check(`teleport shrine ${sh.id}`, ok && d < 75 && !s.gear.claiming && !s.hero.blocked, `d ${d.toFixed(0)} hidden ${me.hidden} sealed ${me.sealed}`)
    await native(`shrine_${sh.id}`)
  }

  // ---- 3. every crossing, west to east, holding one direction, never pressing hop
  for (const c of t.crossings) {
    await G(() => { const g = window.__game; g.hero.hp = g.hero.maxHp })
    await tp(c.id)
    await adv(300)
    await native(`crossing_${c.id}`)
    const before = await state()
    await key('right', true)
    let s, mid = false
    for (let i = 0; i < 400; i++) {
      await adv(33)
      s = await state()
      if (!mid && Math.abs(s.hero.x - (before.hero.x + 44)) < 6) { mid = true; await native(`crossing_${c.id}_mid`) }
      if (s.hero.side === 'east' && !s.hero.wading && !s.hero.overWater && s.hero.x > before.hero.x + 70) break
    }
    await key('right', false)
    await adv(100)
    s = await state()
    check(`cross ${c.id} without a hop`, s.hero.side === 'east' && s.hero.dunks === before.hero.dunks && s.hero.hp === 5 && !s.hero.wading, `x ${before.hero.x} -> ${s.hero.x}, dunks ${s.hero.dunks - before.hero.dunks}`)
  }

  // ---- 4. a dunk: walk into the deep channel on a plain stretch
  const dunk = async (y) => {
    const b = await G(`(() => { const g = window.__game, y = ${y}; g.teleport(Math.round(g.river.x(y) - g.river.half(y) - 14) + ',' + y); return { x: g.hero.x, y: g.hero.y, hp: g.hero.hp, dunks: g.hc.dunks } })()`)
    await adv(100)
    await key('right', true)
    let s, fell = false
    for (let i = 0; i < 200; i++) {
      await adv(16)
      s = await state()
      if (s.hero.state === 'fall' && !fell) { fell = true; await adv(120); await native('dunk_a_sinking') }
      if (fell && s.hero.state !== 'fall') break
    }
    await key('right', false)
    await native('dunk_b_back')
    s = await state()
    return { b, s, fell }
  }
  await G(() => { const g = window.__game; g.hero.hp = g.hero.maxHp })
  let d = await dunk(900)
  check('dunk costs half a heart', d.fell && d.s.hero.hp === 4.5 && d.s.hero.dunks === d.b.dunks + 1, `hp ${d.s.hero.hp}`)
  check('dunk respawns on the bank he left', d.s.mode === 'playing' && !d.s.hero.overWater && !d.s.hero.wading && d.s.hero.side === 'west' && Math.hypot(d.s.hero.x - d.b.x, d.s.hero.y - d.b.y) < 40 && d.s.hero.iframes > 0.5, `at ${d.s.hero.x},${d.s.hero.y} (left ${d.b.x},${d.b.y})`)
  await adv(500)
  await native('hud_half_heart')
  // never lethal: down to the last half heart, then two more dunks
  await G(() => { window.__game.hero.hp = 1 })
  d = await dunk(900)
  await adv(1200)
  d = await dunk(900)
  check('dunk is never lethal', d.fell && d.s.mode === 'playing' && d.s.hero.hp === 0.5 && d.s.hero.state !== 'dead', `hp ${d.s.hero.hp} mode ${d.s.mode}`)
  await G(() => { const g = window.__game; g.hero.hp = g.hero.maxHp })
  await adv(1000)

  // ---- 5. the walk mask: the Deepwood stops him, gaps let him through
  await tp('start')
  await G(() => { const g = window.__game; g.teleport('300,1000') }) // west rim of the glade
  await key('left', true)
  await adv(4000)
  await key('left', false)
  let s = await state()
  check('Deepwood blocks (west rim of the glade)', s.hero.x > 235 && !s.hero.blocked, `stopped at x ${s.hero.x}`)

  // ---- 6. Owl's Hush through the gap in the pine ring
  const layout = await G(() => {
    const g = window.__game
    return { hush: g.world.regionById('owlshush'), cove: g.world.regionById('mooncove'), stones: g.world.stones }
  })
  await G(() => window.__game.teleport('1795,548')) // where the firefly trail meets Gloamhollow's rim
  await adv(300)
  await native('hush_gap_outside')
  for (const [x, y] of [[1802, 580], [1812, 612], [1826, 630]]) await walkTo(ctx, x, y, 3, 4000)
  await native('hush_gap_inside')
  s = await state()
  check('gap in the pine ring leads into Owl\'s Hush', s.region === 'owlshush' && !s.hero.blocked, `at ${s.hero.x},${s.hero.y} region ${s.region}`)
  await walkTo(ctx, 1850 - 16, 640 + 4, 3, 4000)
  await adv(200)
  s = await state()
  check('Owlwing shrine reached and claimed on foot', s.gear.claiming?.item === 'owlwing' || s.gear.claimed.includes('owlwing'), JSON.stringify(s.gear.claiming))
  await adv(3500)
  await native('hush_lawn')
  // the ring holds everywhere else: push at the lawn's east side
  await key('right', true)
  await adv(3000)
  await key('right', false)
  s = await state()
  check('pine ring holds (east side)', s.hero.x < 1850 + 66 + 14 && (s.region === 'owlshush' || s.region === null), `x ${s.hero.x}`)

  // ---- 7. Mooncove through the gap in the hedge, then the stones out to Thorn Eyot
  await G(() => { const g = window.__game; g.hero.hp = g.hero.maxHp; g.teleport('806,1596') })
  await adv(300)
  await native('cove_gap_hedge')
  for (const [x, y] of [[812, 1600], [850, 1618], [892, 1632], [930, 1640]]) await walkTo(ctx, x, y, 3, 5000)
  s = await state()
  check('gap in the hedge leads into Mooncove', s.region === 'mooncove' && !s.hero.blocked, `at ${s.hero.x},${s.hero.y} region ${s.region}`)
  await native('cove_bank')
  const moon0 = s.gear.shrines.find(x => x.item === 'moonthorn')
  // shore -> stone -> stone -> island. The two short gaps are standing hops (hop, then lean
  // toward the stone); the long one to the island is a running hop off the last stone.
  const dunks0 = s.hero.dunks
  const [st1, st2] = layout.stones.filter(q => q.y > 1600)
  const standHop = async (tx, ty) => {
    for (let tries = 0; tries < 4; tries++) {
      const q = await state()
      const dx = tx - q.hero.x, dy = ty - q.hero.y, dd = Math.hypot(dx, dy)
      await setMove(key, 0, 0)
      await adv(60)
      await key('hop', true); await adv(16); await key('hop', false)
      await setMove(key, dx / dd, dy / dd)
      for (let i = 0; i < 40; i++) {
        await adv(16)
        const z = await state()
        if (Math.hypot(tx - z.hero.x, ty - z.hero.y) < 3) await setMove(key, 0, 0)
        if (z.hero.state !== 'hop') break
      }
      await setMove(key, 0, 0)
      await adv(700)
      const z = await state()
      if (Math.hypot(tx - z.hero.x, ty - z.hero.y) < 9) return true
    }
    return false
  }
  // walk to the water's edge of the cove, in line with the first stone
  await key('right', true)
  for (let i = 0; i < 200; i++) { await adv(16); const q = await state(); if (q.hero.x > st1.x - 22 || q.hero.wading || q.hero.overWater) break }
  await key('right', false)
  await walkTo(ctx, (await state()).hero.x, st1.y, 2, 1500)
  check('shore to first stone (standing hop)', await standHop(st1.x, st1.y))
  await native('eyot_stone1')
  check('stone to stone (standing hop)', await standHop(st2.x, st2.y))
  await native('eyot_stone2')
  // running hop: start at the stone's west edge, run east, hop as the stone ends
  await walkTo(ctx, st2.x - 4, st2.y, 1.5, 1500)
  const ang = Math.atan2(moon0.y - st2.y, moon0.x - st2.x)
  await setMove(key, Math.cos(ang), Math.sin(ang))
  for (let i = 0; i < 120; i++) {
    await adv(16)
    const q = await state()
    if (q.gear.claiming) break
    if (q.hero.state !== 'hop' && q.hero.state !== 'fall' && Math.hypot(q.hero.x - st2.x, q.hero.y - st2.y) > 4.5 && q.hero.x < 1090) await tap(ctx, 'hop')
  }
  await setMove(key, 0, 0)
  await adv(300)
  s = await state()
  check('Thorn Eyot reached over the two stones', (s.gear.claiming?.item === 'moonthorn' || s.gear.claimed.includes('moonthorn')), `dunks on the way ${s.hero.dunks - dunks0}, at ${s.hero.x},${s.hero.y}`)
  await adv(600)
  await native('eyot_claim')
  await adv(3500)

  // ---- 8. the Cold Hearth: sealed until the guard is dead
  await G(() => { const g = window.__game; g.spawner.paused = false; g.hero.hp = g.hero.maxHp; g.teleport('1560,905') })
  await adv(1200)
  s = await state()
  const camp = s.enemies.filter(e => e.type === 'goblin').length
  check('guard camp stands at the Cold Hearth', s.encounter === 'camp' && camp === 4, `encounter ${s.encounter} goblins ${camp}`)
  await native('hearth_camp')
  await G(() => { const g = window.__game; g.hurtHero = () => {}; g.teleport('1652,902') })
  await adv(400)
  s = await state()
  check('stepping into the ring wakes the guard; shrine stays sealed', s.encounter === 'active' && !s.gear.claiming && s.gear.shrines.find(x => x.item === 'cinderwake').sealed, `encounter ${s.encounter}`)
  await adv(2600)
  await native('hearth_fight')
  s = await state()
  check('a wolf joins', s.enemies.some(e => e.type === 'wolf'), s.enemies.map(e => e.type).join(','))
  await G(() => { const g = window.__game; for (const e of g.enemies) { e.hp = 0; e.state = 'dying'; e.stateT = 0 } })
  await adv(1200)
  s = await state()
  check('clearing the guard unseals the shrine', s.encounter === 'cleared' && !s.gear.shrines.find(x => x.item === 'cinderwake').sealed, `encounter ${s.encounter}`)
  await native('hearth_cleared')

  // ---- 9. residents: a region fills from its own table, off screen, and never in deep water
  await G(() => { const g = window.__game; g.enemies = []; g.teleport('gloamhollow') })
  await adv(9000)
  s = await state()
  const types = [...new Set(s.enemies.map(e => e.type))]
  const far = s.enemies.every(e => Math.hypot(e.x - s.hero.x, e.y - s.hero.y) > 120)
  check('Gloamhollow fills with wolves / goblins', s.enemies.length >= 2 && s.enemies.length <= 4 && types.every(x => x === 'wolf' || x === 'goblin'), `${s.enemies.length}: ${types.join(',')}`)
  check('residents spawn away from the hero', far)
  // enemies and deep water: a pack on the far bank must not come through the channel
  await G(() => {
    const g = window.__game
    g.enemies = []; g.spawner.paused = true
    const y = 900
    g.teleport(Math.round(g.river.x(y) - g.river.half(y) - 14) + ',' + y)
    g.spawnPack(['goblin', 'wolf', 'slime'])
    g.enemies.forEach((e, i) => { e.x = g.river.x(y) + g.river.half(y) + 20 + i * 12; e.y = y - 10 + i * 10; e.spawnT = 1; e.state = 'idle' })
  })
  let wet = 0
  for (let i = 0; i < 60; i++) {
    await adv(100)
    wet += await G(() => { const g = window.__game; return g.enemies.filter(e => g.world.isWater(e.x, e.y) && e.z <= 0).length })
  }
  s = await state()
  check('enemies never stand in deep water', wet === 0, `wet samples ${wet}, sides ${s.enemies.map(e => e.x > 1000 ? 'E' : 'W').join('')}`)
  await native('river_standoff')

  console.log(fails.length ? `WORLD: ${fails.length} FAILED: ${fails.join(' | ')}` : 'WORLD: all checks passed')
}
