// Reed beds, shore reeds, lily pads and pool stones for Reedmere. Beds are cattails (the `reed`
// prop) placed where land meets water, with a lane kept open across the ford; lily pads drift
// on the pools.
import { mulberry32 } from '../../rng'
import type { PlaceCtx } from '../types'

const FORD_Y = 1342
export const wet = (c: PlaceCtx, x: number, y: number) => {
  const g = c.ground(x, y)
  return g === 'shallow' || g === 'water'
}
// shoreline: wet and dry both within r px
function shore(c: PlaceCtx, x: number, y: number, r: number) {
  let w = 0, d = 0
  for (let k = 0; k < 8; k++) {
    const a = k * 0.785
    if (wet(c, x + Math.cos(a) * r, y + Math.sin(a) * r)) w++
    else if (c.ground(x + Math.cos(a) * r, y + Math.sin(a) * r) === 'grass') d++
  }
  return w > 0 && d > 0
}

function bed(c: PlaceCtx, x: number, y: number, n: number, rad: number, tall = true) {
  let put = 0
  for (let m = 0; m < n; m++) {
    const a = c.rng() * 6.283, r = Math.sqrt(c.rng()) * rad
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 0.8
    // cattails standing out of a skirt of tussock grass: every third member is a reed
    if (!c.place(m % 3 === 0 ? 'reed' : 'tuft', px, py, 0, { on: ['grass', 'shallow'] })) continue
    put++
    if (tall && c.rng() < 0.65) {
      c.place(m % 3 === 1 ? 'reed' : 'tuft', px + (c.rng() - 0.5) * 9, py - 3 - c.rng() * 2, 0, { on: ['grass', 'shallow'] })
      if (rad > 9 && c.rng() < 0.5) c.place('tuft', px + (c.rng() - 0.5) * 3, py + 3, 0, { on: ['grass', 'shallow'] })
    }
  }
  return put
}

export function reedBeds(c: PlaceCtx) {
  const centres: [number, number][] = []
  const far = (x: number, y: number, d: number) => !centres.some(([ox, oy]) => Math.hypot(ox - x, oy - y) < d)
  // 1. shore beds: wherever grass meets water, thicker toward the water
  for (let t = 0; t < 9000 && centres.length < 150; t++) {
    const [x, y] = c.samplePoint()
    if (c.pathDist(x, y) < 6 || c.reserved(x, y, false)) continue
    if (Math.abs(y - FORD_Y) < 24 && wet(c, x, y)) continue // the ford lane stays open
    if (!shore(c, x, y, 6)) continue
    if (!far(x, y, 13)) continue
    centres.push([x, y])
    const big = c.rng() < 0.4
    bed(c, x, y, big ? 9 : 5, big ? 11 : 7)
    if (c.rng() < 0.18) c.place('fern', x + 4, y + 4, 0, { on: ['grass'] })
    if (c.rng() < 0.12) c.place('flower', x, y + 3, 0, { on: ['grass'] }, { variant: 0 }) // kingcup
  }
  // 2. reed islands out in the shallows
  let isl = 0
  for (let t = 0; t < 3000 && isl < 14; t++) {
    const [x, y] = c.samplePoint()
    if (c.ground(x, y) !== 'shallow' || Math.abs(y - FORD_Y) < 30 || !far(x, y, 40)) continue
    // only in properly wet places, not a one-pixel puddle
    let w = 0
    for (let k = 0; k < 8; k++) if (c.ground(x + Math.cos(k * 0.785) * 12, y + Math.sin(k * 0.785) * 12) === 'shallow') w++
    if (w < 8) continue
    centres.push([x, y])
    isl++
    bed(c, x, y, 8, 11)
    // a drift of blossoms and a stone or two
    if (c.rng() < 0.6) c.place('lily', x + 10, y + 5, 0, { on: ['shallow'] }, { variant: 2 })
    if (c.rng() < 0.5) c.place('lily', x - 11, y + 7, 0, { on: ['shallow'] }, { variant: 0 })
    if (c.rng() < 0.5) c.place('stone', x + 14, y - 6, 0, { on: ['shallow'] })
  }
  // 3. stones in the pools so they read as ground you can cross
  let st = 0
  for (let t = 0; t < 3000 && st < 30; t++) {
    const [x, y] = c.samplePoint()
    if (c.ground(x, y) !== 'shallow' || !shore(c, x, y, 9) || !far(x, y, 20)) continue
    centres.push([x, y])
    st++
    const n = 2 + (c.rng() < 0.5 ? 1 : 0)
    for (let k = 0; k < n; k++) c.place('stone', x + k * 12 - 8, y + (c.rng() - 0.5) * 6, 0, { on: ['shallow', 'grass'] })
  }
  // 4. lily pads: loose rafts on the pools and the wide shallows, off the ford lane. Their own
  // dice, so the rest of the marsh keeps its layout.
  const sh = c.shape
  if (!sh) return
  const rnd = mulberry32(9173)
  let rafts = 0
  for (let t = 0; t < 4000 && rafts < 46; t++) {
    const x = sh.cx + (rnd() * 2 - 1) * sh.rx, y = sh.cy + (rnd() * 2 - 1) * sh.ry
    if (!c.inside(x, y) || c.ground(x, y) !== 'shallow' || Math.abs(y - FORD_Y) < 20) continue
    let w = 0
    for (let k = 0; k < 8; k++) if (c.ground(x + Math.cos(k * 0.785) * 7, y + Math.sin(k * 0.785) * 7) === 'shallow') w++
    if (w < 7) continue
    rafts++
    const n = 2 + Math.floor(rnd() * 4)
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.283, r = k === 0 ? 0 : 5 + rnd() * 9
      const v = rnd()
      c.place('lily', x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, 0, { on: ['shallow'] }, { variant: v < 0.5 ? 0 : v < 0.82 ? 1 : 2, phase: 0 })
    }
  }
}
