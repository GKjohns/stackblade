// Palewood: bright birch glade. Pale trunks in tight stands with wide grassy aisles, petals on
// the ground, flower drifts, almost no bushes so sightlines stay long.
import { landmark } from '../layout'
import { C } from '../palette'
import type { RegionDef } from './types'

const knoll = landmark('crown_knoll')

export const palewood: RegionDef = {
  id: 'palewood',
  name: 'Palewood',
  mapColor: C.greenL,
  ground: {
    tones: [C.green, C.greenL, C.greenL, C.yellow],
    bias: 0.15,
    sunPools: 7,
    sunPoolAt: [[knoll.x, knoll.y, 54, 42]],
    glyphDensity: 0.5,
    flecks: [[C.cream, 0.0012], [C.white, 0.0008], [C.yellow, 0.0006]]
  },
  propShade: 0,
  props: [
    { mode: 'clump', clumpsPer100k: 5.5, perClump: [4, 7], radius: 34, mix: { birch: 0.9, oak: 0.1 }, minSep: 85, treeSep: 17, understory: { fern: 2, tuft: 4, flower: 3 } },
    { mode: 'scatter', prop: 'birch', per10k: 0.12, minSep: 60 },
    { mode: 'scatter', prop: 'stump', per10k: 0.12, minSep: 30 },
    { mode: 'scatter', prop: 'rock', per10k: 0.12, minSep: 30 },
    { mode: 'clump', clumpsPer100k: 9, perClump: [5, 9], radius: 14, mix: { flower: 0.7, tuft: 0.3 }, minSep: 0 },
    { mode: 'scatter', prop: 'bush', per10k: 0.1, minSep: 40 }
  ],
  enemies: { maxAlive: 3, respawnS: 18, groupSize: [1, 2], table: { slime: 0.7, goblin: 0.3 } },
  decorate(c) {
    // Crown Knoll: the Stagcrown shrine in a sun pool ringed with flowers
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2
      c.add('flower', knoll.x + Math.cos(a) * 30, knoll.y + Math.sin(a) * 30, { variant: k % 2 })
    }
    c.reserve(knoll.x, knoll.y, 46, true)
    // Three Sisters: three birches in a tight triangle beside the trail, still in dark wood
    const s = landmark('three_sisters')
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * Math.PI * 2 + 0.5
      c.add('birch', s.x - 22 + Math.cos(a) * 11, s.y + Math.sin(a) * 10, { variant: k % 2, shade: 0 })
    }
  }
}
