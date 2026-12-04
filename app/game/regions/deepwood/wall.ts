// The Deepwood's tree wall. Same job as the engine's poisson mode (dart-thrown trunks, darker
// with depth) plus: forest "types" that drift across the map (pine stands, oak stands, birch
// groves), blocked clearings you can see into, rock outcrops, and a canopy test so no trunk
// stands where its crown would roof a trail, a crossing or the water.
import { LAYOUT } from '../../layout'
import { streamHalf, streamX } from '../../river'
import type { Mix, PlaceCtx, PropType } from '../types'
import { vn } from './noise'

const MIXES: Record<string, Mix> = {
  pine: { pine: 0.66, oak: 0.22, birch: 0.12 },
  oak: { oak: 0.78, birch: 0.1, pine: 0.12 },
  birch: { birch: 0.55, oak: 0.3, pine: 0.15 },
  mixed: { oak: 0.5, pine: 0.3, birch: 0.2 }
}
function pick(mix: Mix, r: number): PropType {
  let total = 0
  for (const k in mix) total += mix[k as PropType]!
  r *= total
  for (const k in mix) {
    r -= mix[k as PropType]!
    if (r <= 0) return k as PropType
  }
  return 'oak'
}

const CROSSINGS = LAYOUT.crossings.map(k => [k.x, k.y] as const)
const nearCrossing = (x: number, y: number, r: number) => CROSSINGS.some(([cx, cy]) => Math.abs(cx - x) < r && Math.abs(cy - y) < r)
const nearRiver = (x: number, y: number, pad: number) => Math.abs(x - streamX(y)) < streamHalf(y) + pad

// would a crown planted at (x, y) cover walkable ground that matters?
// Crowns reach ~38 px up the screen and ~14 px to each side of the trunk.
function roofs(c: PlaceCtx, x: number, y: number): boolean {
  const strict = nearCrossing(x, y, 150) || nearRiver(x, y - 20, 70) || c.pathDist(x, y - 20) < 70
  const reach = strict ? 40 : 16
  const side = strict ? 14 : 8
  for (let d = 8; d <= reach; d += 8) {
    for (let dx = -side; dx <= side; dx += side) {
      if (c.ground(x + dx, y - d) !== 'floor') return true
    }
  }
  return false
}

export function wall(c: PlaceCtx, o: { onlyWithin: number, minDepth: number, shadeByDepth: [number, number] }) {
  const tries = Math.round(c.area / (22 * 22) * 9)
  for (let t = 0; t < tries; t++) {
    const [x, y] = c.samplePoint()
    const depth = c.walkDepth(x, y)
    if (depth > o.onlyWithin || depth < o.minDepth) continue

    // ---- large-scale variety
    const f = vn(x, y, 150, 11), g = vn(x, y, 85, 12), cl = vn(x, y, 120, 13), rk = vn(x, y, 55, 14)
    const clearing = cl > 0.8 && depth > 60
    const outcrop = rk > 0.78 && depth > 26 && depth < 150
    if (clearing) {
      // a blocked glade: floor, ferns, a stump or a fallen log, a pale flower, no crowns
      const r = c.rng()
      if (r < 0.1) c.place('fern', x, y, 0, undefined, { shade: 1 })
      else if (r < 0.125) c.place('stump', x, y, 10, undefined, { shade: 1 })
      else if (r < 0.14) c.place('log', x, y, 0, undefined, { shade: 1 })
      else if (r < 0.15) c.place('shroom', x, y, 0, undefined, { shade: 1 })
      continue
    }
    if (outcrop && c.rng() < 0.2) {
      // a rock outcrop: a tall slab or two with boulders round it, mossy ferns in the gaps
      const n = 2 + Math.floor(c.rng() * 3)
      for (let k = 0; k < n; k++) {
        const a = c.rng() * 6.28, r = k === 0 ? 0 : 9 + c.rng() * 8
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 0.8
        if (!roofs(c, px, py)) c.place(k === 0 ? 'rockB' : 'rock', px, py, 4, undefined, { shade: depth > 50 ? 1 : 0 })
      }
      if (c.rng() < 0.7) c.place('fern', x + 12, y + 8, 0, undefined, { shade: 1 })
      continue
    }

    // ---- a trunk
    if (roofs(c, x, y)) continue
    const mix = g > 0.74 && depth > 30 ? MIXES.birch! : f > 0.62 ? MIXES.pine! : f < 0.36 ? MIXES.oak! : MIXES.mixed!
    const d = depth + (c.rng() - 0.5) * 30
    const shade = d > o.shadeByDepth[1] ? 2 : d > o.shadeByDepth[0] ? 1 : 0
    const sep = 19 + c.rng() * 6
    if (depth > 70 && c.rng() < 0.06) c.place('bush', x, y, sep, undefined, { shade })
    else c.place(pick(mix, c.rng()), x, y, sep, undefined, { shade })
  }
}
