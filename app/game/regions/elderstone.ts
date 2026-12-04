// Elderstone Rise: mossy boulder field and old ruins. Bare flagstone in the grass, boulders in
// rows that read as fallen walls, rubble, a few wind-bent oaks. The Cold Hearth standing-stone
// ring is the centrepiece (the Cinderwake guard fight happens there).
import { landmark } from '../layout'
import { C } from '../palette'
import { BAYER4, hash2 } from '../rng'
import type { RegionDef } from './types'

const hearth = landmark('cold_hearth_ring')

export const elderstone: RegionDef = {
  id: 'elderstone',
  name: 'Elderstone Rise',
  mapColor: C.grey2,
  ground: {
    tones: [C.greenD, C.green, C.green, C.greenL],
    bias: -0.05,
    sunPools: 2,
    glyphDensity: 0.4,
    flecks: [[C.grey1, 0.003], [C.grey3, 0.004]],
    patches: { kind: 'flagstone', colors: [C.grey3, C.grey2, C.grey4], coverage: 0.22, scale: 70 }
  },
  propShade: 0,
  props: [
    { mode: 'wallLines', prop: 'rockB', lines: 7, length: [70, 150], spacing: 30, gapEvery: 3 },
    { mode: 'clump', clumpsPer100k: 6, perClump: [3, 6], radius: 20, mix: { rock: 1 }, minSep: 50 },
    { mode: 'scatter', prop: 'rockB', per10k: 0.25, minSep: 44 },
    { mode: 'scatter', prop: 'oak', per10k: 0.18, minSep: 70 },
    { mode: 'scatter', prop: 'bush', per10k: 0.25, minSep: 30 },
    { mode: 'scatter', prop: 'stump', per10k: 0.1, minSep: 30 },
    { mode: 'scatter', prop: 'fern', per10k: 0.7, minSep: 8, near: 'rockB' },
    { mode: 'clump', clumpsPer100k: 7, perClump: [3, 5], radius: 9, mix: { tuft: 1 }, minSep: 0 }
  ],
  enemies: { maxAlive: 4, respawnS: 16, groupSize: [2, 3], table: { goblin: 0.8, wolf: 0.2 }, avoid: [[hearth.x, hearth.y, 120]] },
  decorate(c) {
    // The Cold Hearth: eight standing stones on a circle, the west one missing (the way in),
    // on a round flagstone floor
    c.paint(hearth.x, hearth.y, 52, 52, (x, y, d) => {
      if (d > 0.82 && BAYER4[(x & 3) + (y & 3) * 4]! < (d - 0.82) * 80) return -1
      const row = Math.floor(y / 8)
      if (y % 8 === 0 || (x + row * 5) % 12 === 0) return C.greenD
      const h = hash2(Math.floor((x + row * 5) / 12), row, 31)
      return h < 0.2 ? C.grey4 : h < 0.55 ? C.grey2 : C.grey3
    })
    for (let k = 0; k < 8; k++) {
      if (k === 4) continue
      const a = k / 8 * Math.PI * 2
      c.add('rockB', hearth.x + Math.cos(a) * 58, hearth.y + Math.sin(a) * 58, { variant: k % 2 })
    }
    c.reserve(hearth.x, hearth.y, 84, true)
  }
}
