// Waking Glade: the clearing you wake in. Open sunlit grass, a few big oaks for cover, mixed
// groves, sun pools with flower beds. Slimes only, and only after the first shrine.
import { landmark, START } from '../layout'
import { C } from '../palette'
import type { RegionDef } from './types'

const spawn: [number, number, number] = [START.x, START.y, 70]

export const wakeglade: RegionDef = {
  id: 'wakeglade',
  name: 'Waking Glade',
  mapColor: C.green,
  ground: {
    tones: [C.greenD, C.green, C.greenL, C.yellow],
    bias: 0,
    sunPools: 5,
    sunPoolAt: [[START.x - 10, START.y - 8, 70, 52]],
    glyphDensity: 0.62,
    flecks: [[C.yellow, 0.0002], [C.white, 0.0002], [C.salmon, 0.0002]]
  },
  propShade: 0,
  props: [
    { mode: 'clump', clumpsPer100k: 2.2, perClump: [2, 3], radius: 22, mix: { oak: 0.5, birch: 0.25, pine: 0.25 }, minSep: 60, understory: { bush: 1, fern: 3, tuft: 5, flower: 1 }, keepClearOf: [spawn] },
    { mode: 'scatter', prop: 'oak', per10k: 0.1, minSep: 90, keepClearOf: [spawn] },
    { mode: 'scatter', prop: 'bush', per10k: 0.45, minSep: 26 },
    { mode: 'scatter', prop: 'rock', per10k: 0.3, minSep: 24 },
    { mode: 'scatter', prop: 'rockB', per10k: 0.12, minSep: 40 },
    { mode: 'scatter', prop: 'stump', per10k: 0.15, minSep: 26 },
    { mode: 'scatter', prop: 'log', per10k: 0.1, minSep: 30 },
    { mode: 'scatter', prop: 'shroom', per10k: 0.3, minSep: 8 },
    { mode: 'clump', clumpsPer100k: 11, perClump: [3, 6], radius: 9, mix: { tuft: 1 }, minSep: 0 },
    { mode: 'sunPoolBeds', prop: 'flower', bedsPerPool: 2, perBed: 5 },
    { mode: 'edge', prop: 'fern', per100pxEdge: 1.8, inset: [0, 45] }
  ],
  enemies: { maxAlive: 2, respawnS: 25, groupSize: [1, 2], table: { slime: 1 }, safeZone: [START.x, START.y, 170], afterFirstShrine: true },
  decorate(c) {
    // The Wakestone: the boulder beside where he wakes, with a flower bed at its foot
    const w = landmark('wakestone')
    c.add('rockB', w.x, w.y, { variant: 0 })
    for (let k = 0; k < 6; k++) c.add('flower', w.x - 14 + c.rng() * 12, w.y + 12 + c.rng() * 8, { variant: 1 })
    c.reserve(w.x, w.y, 30, true)
  }
}
