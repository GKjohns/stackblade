// Dev probe: find the most open ground in the clearing and list the shrine positions.
export default async ({ page }) => {
  const r = await page.evaluate(() => {
    const g = window.__game, W = g.world
    const big = W.props.filter(p => ['oak', 'birch', 'pine', 'bush', 'rockB', 'rock', 'log'].includes(p.type))
    const out = []
    for (let y = 150; y < 620; y += 6) for (let x = 150; x < 620; x += 6) {
      if (Math.hypot(x - 384, y - 384) > 230) continue
      if (W.kindAt(x, y) !== 0 && W.kindAt(x, y) !== 1) continue
      let d = 1e9
      for (const p of big) d = Math.min(d, Math.hypot(p.x - x, p.y - y))
      for (const s of g.legend.shrines) d = Math.min(d, Math.hypot(s.x - x, s.y - y))
      for (let a = 0; a < 16; a++) for (const rr of [30, 60]) { const k = W.kindAt(x + Math.cos(a * Math.PI / 8) * rr, y + Math.sin(a * Math.PI / 8) * rr); if (k === 2 || k === 3) d = Math.min(d, rr) }
      out.push([Math.round(d), x, y])
    }
    out.sort((a, b) => b[0] - a[0])
    return { open: out.slice(0, 8), shrines: g.legend.shrines.map(s => [s.item.id, s.x, s.y]), spawn: [g.hero.x, g.hero.y] }
  })
  console.log(JSON.stringify(r))
}
