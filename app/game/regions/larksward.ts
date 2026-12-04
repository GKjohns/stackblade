// Larksward: wide sunlit meadow. Brightest ground in the game, tall grass and flower drifts,
// almost treeless: the lone Hare Oak and a few small copses at the rim.
import { landmark } from '../layout'
import { C } from '../palette'
import type { RegionDef } from './types'

const oak = landmark('hare_oak')

export const larksward: RegionDef = {
  id: 'larksward',
  name: 'Larksward',
  mapColor: C.yellow,
  ground: {
    tones: [C.green, C.greenL, C.yellow, C.yellow],
    bias: 0.25,
    sunPools: 0,
    glyphDensity: 0.85,
    flecks: [[C.white, 0.0015], [C.salmon, 0.001], [C.pink, 0.0008], [C.yellow, 0.002]]
  },
  propShade: 0,
  props: [
    { mode: 'clump', clumpsPer100k: 1.6, perClump: [2, 4], radius: 24, mix: { oak: 0.6, birch: 0.4 }, minSep: 160, rimOnly: 0.6, understory: { bush: 1, tuft: 4 } },
    { mode: 'clump', clumpsPer100k: 22, perClump: [4, 8], radius: 12, mix: { tuft: 0.75, flower: 0.25 }, minSep: 0 },
    { mode: 'clump', clumpsPer100k: 8, perClump: [6, 12], radius: 18, mix: { flower: 1 }, minSep: 0 },
    { mode: 'scatter', prop: 'rock', per10k: 0.08, minSep: 40 },
    { mode: 'scatter', prop: 'bush', per10k: 0.12, minSep: 40 }
  ],
  enemies: { maxAlive: 3, respawnS: 20, groupSize: [1, 3], table: { wolf: 0.4, slime: 0.3, goblin: 0.3 }, avoid: [[oak.x, oak.y + 48, 90]] },
  decorate(c) {
    // The Hare Oak: the only tree in the middle of the meadow, nothing solid within 120 px
    c.add('oak', oak.x, oak.y, { variant: 1 })
    c.reserve(oak.x, oak.y, 120, true)
  }
}
