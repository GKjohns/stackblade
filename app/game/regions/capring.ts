// Capring Dell: damp mushroom dell under old oaks. Dim loamy floor, spore-coloured flecks, fairy
// rings (the Grand Ring in the middle), rotting logs and stumps, ferns in drifts. The mushroom
// trail and the gap in the hedge lead on to Mooncove.
import { LAYOUT, landmark, layoutShrine } from '../layout'
import { C } from '../palette'
import type { RegionDef } from './types'

const ringAt = landmark('grand_ring')
const centre: [number, number, number] = [ringAt.x, ringAt.y, 70]
// the hedge along the south-east rim (bushes shoulder to shoulder) and the one-bush gap in it
const HEDGE: [[number, number], [number, number]] = [[770, 1640], [850, 1560]]

export const capring: RegionDef = {
  id: 'capring',
  name: 'Capring Dell',
  mapColor: C.plum,
  ground: {
    tones: [C.teal, C.greenD, C.green, C.greenL],
    bias: -0.12,
    sunPools: 1,
    sunPoolAt: [[ringAt.x, ringAt.y, 56, 44]],
    glyphDensity: 0.35,
    flecks: [[C.plum, 0.002], [C.pink, 0.0012], [C.salmon, 0.001]],
    patches: { kind: 'loam', colors: [C.brownD, C.brown], coverage: 0.15, scale: 50 }
  },
  propShade: 1,
  props: [
    { mode: 'clump', clumpsPer100k: 3.2, perClump: [2, 4], radius: 26, mix: { oak: 0.85, birch: 0.15 }, minSep: 95, understory: { fern: 4, shroom: 3, bush: 1 }, keepClearOf: [centre] },
    { mode: 'ring', prop: 'shroom', rings: 6, radius: [14, 22], count: [8, 12], keepClearOf: [centre] },
    { mode: 'scatter', prop: 'shroom', per10k: 1.2, minSep: 8 },
    { mode: 'scatter', prop: 'log', per10k: 0.35, minSep: 30 },
    { mode: 'scatter', prop: 'stump', per10k: 0.35, minSep: 26 },
    { mode: 'scatter', prop: 'fern', per10k: 1.6, minSep: 7 },
    { mode: 'scatter', prop: 'bush', per10k: 0.3, minSep: 28 }
  ],
  enemies: { maxAlive: 4, respawnS: 15, groupSize: [2, 4], table: { slime: 1 } },
  decorate(c) {
    // The Grand Ring: 24 mushrooms on a circle, a sun pool inside
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2
      c.add('shroom', ringAt.x + Math.cos(a) * 40, ringAt.y + Math.sin(a) * 40, { variant: k % 2, shade: 0 })
    }
    c.reserve(ringAt.x, ringAt.y, 52, true)
    // the mushroom trail from the ring to the gap
    const pts: [number, number][] = [[ringAt.x + 40, ringAt.y + 18], ...(layoutShrine('moonthorn').hintPoints ?? [])]
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i]!, [bx, by] = pts[i + 1]!
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 17))
      for (let k = 1; k <= n; k++) {
        c.add('shroom', ax + (bx - ax) * k / n + (c.rng() - 0.5) * 7, ay + (by - ay) * k / n + (c.rng() - 0.5) * 7, { shade: 0 })
      }
    }
    // the hedge, with one bush missing where the hidden way through starts
    const gap = LAYOUT.connectors.find(k => k.id === 'cove_gap')!.points[0]!
    const [[hx0, hy0], [hx1, hy1]] = HEDGE
    const n = Math.round(Math.hypot(hx1 - hx0, hy1 - hy0) / 14)
    for (let k = 0; k <= n; k++) {
      const x = hx0 + (hx1 - hx0) * k / n, y = hy0 + (hy1 - hy0) * k / n
      if (Math.hypot(x - gap[0], y - gap[1]) < 11) continue
      c.add('bush', x, y, { variant: k % 3, shade: 1 })
    }
  }
}
