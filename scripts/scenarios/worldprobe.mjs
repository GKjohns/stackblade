import fs from 'node:fs'
// Dev probe for the open world: gen stats, a whole-map overview image (kind + props), and a
// native-buffer shot at each teleport target. OUT images go to the shot dir.
export default async ({ page, adv, state, out }) => {
  const s = await state()
  console.log('worldGen', JSON.stringify(s.worldGen), 'region', s.region, 'hero', s.hero.x, s.hero.y)
  const url = await page.evaluate(() => {
    const g = window.__game, w = g.world, W = w.w, H = w.h
    const c = document.createElement('canvas'); c.width = W / 2; c.height = H / 2
    const x = c.getContext('2d'), im = x.createImageData(W / 2, H / 2)
    const pal = g.renderer.graded
    for (let y = 0; y < H / 2; y++) for (let xx = 0; xx < W / 2; xx++) {
      const i = (y * 2) * W + xx * 2, k = w.kind[i]
      let v = w.ground[i]
      if (k === 2) v = 16; else if (k === 5) v = 17; else if (k === 6) v = 4; else if (k === 7) v = 26
      const o = (y * (W / 2) + xx) * 4
      im.data[o] = pal[v * 3]; im.data[o + 1] = pal[v * 3 + 1]; im.data[o + 2] = pal[v * 3 + 2]; im.data[o + 3] = 255
    }
    x.putImageData(im, 0, 0)
    const col = { oak: '#1d5', birch: '#dfd', pine: '#063', bush: '#383', rock: '#999', rockB: '#ccc', stump: '#a63', log: '#742', shroom: '#f8c', fern: '#4a4', flower: '#ff6', tuft: '#6c4', stone: '#fff' }
    for (const p of w.props) { x.fillStyle = col[p.type] || '#f0f'; const r = p.r > 0 ? 2 : 1; x.fillRect(p.x / 2 - r / 2, p.y / 2 - r / 2, r, r) }
    x.fillStyle = '#f0f'; for (const sh of g.legend.shrines) x.fillRect(sh.x / 2 - 2, sh.y / 2 - 2, 5, 5)
    return c.toDataURL('image/png')
  })
  fs.writeFileSync(`${out}/overview.png`, Buffer.from(url.split(',')[1], 'base64'))
  const counts = await page.evaluate(() => { const c = {}; for (const p of window.__game.world.props) c[p.type] = (c[p.type] || 0) + 1; return c })
  console.log('props', JSON.stringify(counts))
}
