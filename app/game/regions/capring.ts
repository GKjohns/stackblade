// Capring Dell: damp mushroom dell under old oaks. Dim loamy floor, spore-coloured flecks, fairy
// rings (the Grand Ring in the middle), rotting logs and stumps, ferns in drifts. The mushroom
// trail and the gap in the hedge lead on to Mooncove.
import { LAYOUT, landmark, layoutShrine } from '../layout'
import { C } from '../palette'
import { hedgeVariant, type RegionDef } from './types'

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
    patches: { kind: 'loam', colors: [C.greenD, C.brownD], coverage: 0.1, scale: 34 }
  },
  propShade: 1,
  props: [
    { mode: 'clump', clumpsPer100k: 3.2, perClump: [2, 4], radius: 26, mix: { oak: 0.85, birch: 0.15 }, minSep: 95, understory: { fern: 4, bush: 1 }, keepClearOf: [centre] },
    { mode: 'scatter', prop: 'log', per10k: 0.35, minSep: 30, keepClearOf: [centre] },
    { mode: 'scatter', prop: 'stump', per10k: 0.35, minSep: 26, keepClearOf: [centre] },
    // toadstools gather round the logs and stumps, with small fairy rings between
    { mode: 'scatter', prop: 'shroom', per10k: 1.4, minSep: 16, near: 'stump', keepClearOf: [centre] },
    { mode: 'scatter', prop: 'shroom', per10k: 1.4, minSep: 16, near: 'log', keepClearOf: [centre] },
    { mode: 'ring', prop: 'shroom', rings: 3, radius: [12, 16], count: [8, 10], keepClearOf: [centre] },
    { mode: 'scatter', prop: 'fern', per10k: 1.6, minSep: 7, keepClearOf: [centre] },
    { mode: 'scatter', prop: 'bush', per10k: 0.25, minSep: 28, keepClearOf: [centre] }
  ],
  enemies: { maxAlive: 4, respawnS: 15, groupSize: [2, 4], table: { slime: 1 } },
  decorate(c) {
    // The Grand Ring: a bright, mown-looking lawn inside a loam-dark rim, 26 pale toadstools on
    // the circle, pink blossoms at the middle
    c.paint(ringAt.x, ringAt.y, 52, 42, (x, y, d) => {
      if (d > 0.93) return C.brownD
      if (d > 0.82) return (x + y) & 1 ? C.greenD : C.brownD
      return d > 0.55 ? C.greenL : ((x ^ y) & 1 ? C.greenL : C.green)
    })
    for (let k = 0; k < 20; k++) {
      const a = k / 20 * Math.PI * 2
      c.add('shroom', ringAt.x + Math.cos(a) * 40, ringAt.y + Math.sin(a) * 40 * 0.9, { variant: 1, shade: 0 })
    }
    for (const [dx, dy, v] of [[-8, 4, 0], [7, -3, 1], [0, 10, 0], [-3, -9, 1]] as const) c.add('flower', ringAt.x + dx, ringAt.y + dy, { variant: v, shade: 0 })
    c.firefly(ringAt.x, ringAt.y, 4, C.yellow)
    c.light(ringAt.x, ringAt.y, { color: C.yellow, radius: 54, ry: 46, intensity: 0.24, pulse: 0.25, hz: 0.14 })
    c.reserve(ringAt.x, ringAt.y, 56, true)
    // the mushroom trail from the ring to the gap: brown toadstools in pairs, so it reads as a
    // trail and not as more ring
    const pts: [number, number][] = [[ringAt.x + 46, ringAt.y + 22], ...(layoutShrine('moonthorn').hintPoints ?? [])]
    let t = 0
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i]!, [bx, by] = pts[i + 1]!
      const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / 19))
      const nx = -(by - ay) / len, ny = (bx - ax) / len
      for (let k = 1; k <= n; k++) {
        const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n
        c.add('shroom', x + nx * 5, y + ny * 5, { variant: 0, shade: 0 })
        if (t++ % 2) c.add('shroom', x - nx * 6 + (c.rng() - 0.5) * 3, y - ny * 6, { variant: 0, shade: 0 })
        c.reserve(x, y, 10, true)
      }
    }
    // the hedge: a clipped wall of one bush type, lit, with blossom, on a mown lawn strip, with
    // the oaks held back so it reads as built; one bush is missing where the hidden way starts
    const gap = LAYOUT.connectors.find(k => k.id === 'cove_gap')!.points[0]!
    const [[hx0, hy0], [hx1, hy1]] = HEDGE
    const hl = Math.hypot(hx1 - hx0, hy1 - hy0)
    const n = Math.round(hl / 14)
    const hnx = -(hy1 - hy0) / hl, hny = (hx1 - hx0) / hl // normal; points to the dell side with sign below
    const side = hnx * (ringAt.x - hx0) + hny * (ringAt.y - hy0) > 0 ? 1 : -1
    c.paint((hx0 + hx1) / 2 + hnx * side * 14, (hy0 + hy1) / 2 + hny * side * 14, hl / 2 + 14, 24, (x, y, d, cur) => {
      const along = ((x - hx0) * (hx1 - hx0) + (y - hy0) * (hy1 - hy0)) / (hl * hl)
      const off = ((x - hx0) * hnx + (y - hy0) * hny) * side
      if (along < -0.08 || along > 1.08 || off < 4 || off > 24) return -1
      return off < 14 ? ((x + y) & 1 ? C.greenL : C.green) : cur
    })
    for (let k = 0; k <= n; k++) {
      const x = hx0 + (hx1 - hx0) * k / n, y = hy0 + (hy1 - hy0) * k / n
      if (Math.hypot(x - gap[0], y - gap[1]) < 11) continue
      c.add('hedge', x, y, { variant: hedgeVariant(hx1 - hx0, hy1 - hy0), shade: 0 })
      if (k % 2 === 1) c.add('flower', x + hnx * side * 9, y + hny * side * 9, { variant: k % 2, shade: 0 })
    }
    for (let k = 0; k <= 6; k++) c.reserve(hx0 + (hx1 - hx0) * k / 6 + hnx * side * 14, hy0 + (hy1 - hy0) * k / 6 + hny * side * 14, 20, true)
    // and the Deepwood's trunks off its far side: an oak's crown stands 60 px up the screen, so
    // anything rooted within about 70 px south-east of the hedge would roof it
    for (let k = -1; k <= 7; k++) c.reserve(hx0 + (hx1 - hx0) * k / 6 - hnx * side * 34, hy0 + (hy1 - hy0) * k / 6 - hny * side * 34, 40, true)
  }
}
