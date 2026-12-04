// Larksward: wide sunlit meadow. Brightest ground in the game, tall grass and flower drifts,
// almost treeless: the lone Hare Oak and a few small copses at the rim.
import { landmark } from '../layout'
import { C } from '../palette'
import { BAYER4, hash2 } from '../rng'
import type { RegionDef } from './types'

const oak = landmark('hare_oak')

export const larksward: RegionDef = {
  id: 'larksward',
  name: 'Larksward',
  mapColor: C.yellow,
  ground: {
    tones: [C.green, C.greenL, C.yellow, C.yellow],
    bias: 0.25,
    sunPools: 3,
    sunPoolAt: [[oak.x - 6, oak.y + 20, 70, 48]],
    glyphDensity: 0.85,
    flecks: [[C.white, 0.0015], [C.salmon, 0.001], [C.pink, 0.0008], [C.yellow, 0.002]]
  },
  propShade: 0,
  props: [
    { mode: 'clump', clumpsPer100k: 1.6, perClump: [2, 4], radius: 24, mix: { oak: 0.6, birch: 0.4 }, minSep: 160, rimOnly: 0.6, understory: { bush: 1, tuft: 4 } },
    { mode: 'clump', clumpsPer100k: 22, perClump: [4, 8], radius: 12, mix: { tuft: 0.75, flower: 0.25 }, minSep: 0 },
    { mode: 'clump', clumpsPer100k: 8, perClump: [6, 12], radius: 18, mix: { flower: 1 }, minSep: 0 },
    // lone trees breaking the open meadow, well apart
    { mode: 'scatter', prop: 'oak', per10k: 0.025, minSep: 190, keepClearOf: [[oak.x, oak.y, 130]] },
    { mode: 'scatter', prop: 'birch', per10k: 0.02, minSep: 190, keepClearOf: [[oak.x, oak.y, 130]] },
    { mode: 'clump', clumpsPer100k: 4, perClump: [2, 3], radius: 12, mix: { rock: 0.6, rockB: 0.15, bush: 0.25 }, minSep: 120, understory: { flower: 3, tuft: 4 }, keepClearOf: [[oak.x, oak.y, 130]] },
    { mode: 'scatter', prop: 'rock', per10k: 0.08, minSep: 40 },
    { mode: 'scatter', prop: 'bush', per10k: 0.12, minSep: 40 }
  ],
  enemies: { maxAlive: 3, respawnS: 20, groupSize: [1, 3], table: { wolf: 0.4, slime: 0.3, goblin: 0.3 }, avoid: [[oak.x, oak.y + 48, 90]] },
  ambient: [{ kind: 'pollen', count: 34, colors: [C.yellow, C.cream, C.gold] }],
  decorate(c) {
    // The Hare Oak stands on a low rise: concentric rings of lighter turf stepping up to a bare,
    // trodden crown, and a cooler lip of shadow on the south-east foot. Nothing solid within 120 px.
    c.paint(oak.x, oak.y + 14, 84, 58, (x, y, d, cur) => {
      if (c.pathDist(x, y) <= 1) return -1
      if (d > 0.82 && BAYER4[(x & 3) + (y & 3) * 4]! < (d - 0.82) * 60) return -1
      const lit = ((x - oak.x) * -0.5 + (y - oak.y) * -0.8) / 90 // lit from the north-west
      if (d > 0.74) return lit < -0.2 ? C.green : -1 // shadowed foot
      if (d < 0.36) return hash2(x, y, 21) < 0.2 ? C.tan : hash2(x, y, 22) < 0.5 ? C.brownL : C.tan // bare crown
      if (d < 0.5) return hash2(x, y, 23) < 0.45 ? C.yellow : C.greenL
      if (d < 0.62) return hash2(x, y, 24) < 0.25 ? C.yellow : C.greenL
      return cur === C.green ? C.greenL : -1
    })
    c.add('oak', oak.x, oak.y, { variant: 1 })
    // a broken ring of flowers just outside the bare ground, in two colours
    for (let k = 0; k < 22; k++) {
      const a = k / 22 * Math.PI * 2 + 0.3
      c.place('flower', oak.x + Math.cos(a) * 96, oak.y + 14 + Math.sin(a) * 64, 0, undefined, { variant: k % 2 })
    }
    c.reserve(oak.x, oak.y, 120, true)
    // tall-grass lushness: dark green blotches thick with tufts, and pale golden swards
    const blotch = (n: number, tone: number, tone2: number, seed: number, tufts: number) => {
      for (let t = 0; t < n; t++) {
        const [x, y] = c.samplePoint()
        if (c.dNorm(x, y) > 0.9 || Math.hypot(x - oak.x, y - oak.y) < 140) continue
        const rx = 18 + c.rng() * 22, ry = rx * (0.55 + c.rng() * 0.2)
        // organic rim and a clumpy two-tone fill (world noise, not a Bayer screen)
        c.paintSoft(x, y, rx, ry, (px, py) => c.pathDist(px, py) <= 1 ? -1 : c.grain(px, py, seed) < 0.36 ? tone2 : tone, { feather: 0.5, seed })
        for (let k = 0; k < tufts; k++) {
          const a = c.rng() * 6.28, r = Math.sqrt(c.rng())
          c.place('tuft', x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r, 0)
        }
      }
    }
    blotch(14, C.green, C.greenL, 41, 9)
    blotch(10, C.yellow, C.greenL, 43, 3)
  }
}
