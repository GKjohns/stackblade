// Mud flats with soft edges: a two-pass repaint (record, then dither) over the region's own
// ground. The engine's mud patches are hard-edged noise blobs; this adds a drying crust on the
// rim, spatter on the grass beside it and the odd wet glint in the middle of a flat.
import { hash2 } from '../../rng'
import { C } from '../../palette'
import type { PlaceCtx } from '../types'

const isMud = (col: number) => col === C.brownD || col === C.brown || col === C.brownL
const NB: [number, number][] = [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1], [-2, -1], [2, 1], [-1, 2], [1, -2]]

export function softenMud(c: PlaceCtx) {
  const s = c.shape
  if (!s) return
  const x0 = Math.floor(s.cx - s.rx) - 2, y0 = Math.floor(s.cy - s.ry) - 2
  const W = Math.ceil(s.rx * 2) + 5, H = Math.ceil(s.ry * 2) + 5
  const cur = new Int16Array(W * H).fill(-1)
  c.paint(s.cx, s.cy, s.rx, s.ry, (x, y, _d, col) => {
    cur[(y - y0) * W + (x - x0)] = col
    return -1
  })
  c.paint(s.cx, s.cy, s.rx, s.ry, (x, y, _d, col) => {
    if (c.pathDist(x, y) < 3) return -1
    let known = 0, mud = 0
    for (const [dx, dy] of NB) {
      const v = cur[(y + dy - y0) * W + (x + dx - x0)]!
      if (v < 0) continue
      known++
      if (isMud(v)) mud++
    }
    if (!known) return -1
    const h = hash2(x, y, 4411)
    if (isMud(col)) {
      const f = 1 - mud / known // share of non-mud around this mud pixel
      if (f === 0) return h < 0.012 ? C.blue : -1
      if (f <= 0.35) return h < 0.5 ? C.brownL : -1
      return h < 0.5 ? C.greenD : C.brownL
    }
    const m = mud / known
    if (m > 0) return h < m * 1.1 ? C.brown : -1
    return -1
  })
}
