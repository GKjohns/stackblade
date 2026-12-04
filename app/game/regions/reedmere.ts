// Reedmere: riverbank marsh where the Runnel spreads out and goes shallow. Mud flats, ankle-deep
// pools you splash through, dense reeds, drowned logs, a few stones. No trees inside, so it
// reads as a bright gap in the forest.
import { landmark } from '../layout'
import { C } from '../palette'
import type { RegionDef } from './types'

export const reedmere: RegionDef = {
  id: 'reedmere',
  name: 'Reedmere',
  mapColor: C.brownL,
  ground: {
    tones: [C.greenD, C.green, C.greenL, C.greenL],
    bias: 0,
    sunPools: 0,
    glyphDensity: 0.5,
    flecks: [[C.brownL, 0.004]],
    patches: { kind: 'mud', colors: [C.brownD, C.brown, C.brownL], coverage: 0.3, scale: 40 },
    puddles: { coverage: 0.12, scale: 36 }
  },
  propShade: 0,
  props: [
    { mode: 'clump', clumpsPer100k: 40, perClump: [4, 8], radius: 10, mix: { tuft: 1 }, minSep: 0, on: ['grass', 'shallow'] },
    { mode: 'scatter', prop: 'log', per10k: 0.4, minSep: 30, on: ['grass', 'shallow'] },
    { mode: 'scatter', prop: 'rock', per10k: 0.3, minSep: 24, on: ['grass', 'shallow'] },
    { mode: 'scatter', prop: 'bush', per10k: 0.2, minSep: 30 },
    { mode: 'scatter', prop: 'fern', per10k: 0.6, minSep: 8 }
  ],
  enemies: { maxAlive: 3, respawnS: 18, groupSize: [1, 3], table: { slime: 0.8, wolf: 0.2 } },
  decorate(c) {
    // Heron Log: a log half in the shallows, marks the causeway's west end in the marsh
    const h = landmark('heron_log')
    c.add('log', h.x, h.y)
    for (let k = 0; k < 5; k++) c.add('tuft', h.x - 20 + c.rng() * 40, h.y + 6 + c.rng() * 8)
  }
}
