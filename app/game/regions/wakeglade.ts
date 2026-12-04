// Waking Glade: the clearing you wake in. Open sunlit grass, a few big oaks for cover, mixed
// groves, sun pools with flower beds. Slimes only, and only after the first shrine.
import { landmark, START } from '../layout'
import { C } from '../palette'
import { BAYER4, hash2 } from '../rng'
import type { RegionDef } from './types'

// the campsite: south-east of the spawn, between the Glade Road and the Dell Track
const CAMP: [number, number] = [592, 1048]
const spawn: [number, number, number] = [START.x, START.y, 70]

export const wakeglade: RegionDef = {
  id: 'wakeglade',
  name: 'Waking Glade',
  mapColor: C.green,
  ground: {
    tones: [C.greenD, C.green, C.greenL, C.yellow],
    bias: 0,
    sunPools: 5,
    sunPoolAt: [[START.x - 10, START.y - 8, 70, 52], [CAMP[0], CAMP[1], 46, 34], [440, 965, 40, 30]],
    glyphDensity: 0.62,
    flecks: [[C.yellow, 0.0002], [C.white, 0.0002], [C.salmon, 0.0002]]
  },
  propShade: 0,
  props: [
    { mode: 'clump', clumpsPer100k: 1.4, perClump: [2, 3], radius: 22, mix: { oak: 0.5, birch: 0.25, pine: 0.25 }, minSep: 60, understory: { bush: 1, fern: 3, tuft: 5, flower: 1 }, keepClearOf: [spawn, [CAMP[0], CAMP[1], 44]] },
    // a dense oak grove in the north-west and a birch stand in the south-west, for variety
    { mode: 'clump', clumpsPer100k: 0.6, perClump: [3, 4], radius: 26, mix: { oak: 0.8, bush: 0.2 }, minSep: 70, treeSep: 16, understory: { fern: 3, tuft: 4 }, keepClearOf: [spawn, [CAMP[0], CAMP[1], 44]], rimOnly: 0.55 },
    { mode: 'clump', clumpsPer100k: 0.5, perClump: [3, 4], radius: 22, mix: { birch: 1 }, minSep: 80, treeSep: 14, understory: { flower: 3, tuft: 3 }, keepClearOf: [spawn, [CAMP[0], CAMP[1], 44]], rimOnly: 0.4 },
    { mode: 'scatter', prop: 'oak', per10k: 0.07, minSep: 90, keepClearOf: [spawn] },
    { mode: 'scatter', prop: 'bush', per10k: 0.45, minSep: 26 },
    { mode: 'scatter', prop: 'rock', per10k: 0.3, minSep: 24 },
    { mode: 'scatter', prop: 'rockB', per10k: 0.12, minSep: 40 },
    { mode: 'scatter', prop: 'stump', per10k: 0.15, minSep: 26 },
    { mode: 'scatter', prop: 'log', per10k: 0.1, minSep: 30 },
    { mode: 'scatter', prop: 'shroom', per10k: 0.3, minSep: 8 },
    { mode: 'clump', clumpsPer100k: 11, perClump: [3, 6], radius: 9, mix: { tuft: 1 }, minSep: 0 },
    { mode: 'clump', clumpsPer100k: 7, perClump: [5, 9], radius: 13, mix: { flower: 1 }, minSep: 0 },
    { mode: 'sunPoolBeds', prop: 'flower', bedsPerPool: 3, perBed: 6 },
    { mode: 'edge', prop: 'fern', per100pxEdge: 1.8, inset: [0, 45] }
  ],
  enemies: { maxAlive: 2, respawnS: 25, groupSize: [1, 2], table: { slime: 1 }, safeZone: [START.x, START.y, 170], afterFirstShrine: true },
  decorate(c) {
    // the worn hub where he wakes: trodden earth with a dithered rim, reads as "home"
    c.paint(START.x, START.y, 30, 22, (x, y, d) => {
      if (c.pathDist(x, y) <= 1) return -1
      if (d > 0.6 && BAYER4[(x & 3) + (y & 3) * 4]! < (d - 0.6) * 40) return -1
      const h = hash2(x, y, 7)
      return h < 0.07 ? C.brown : h < 0.45 ? C.tan : C.brownL
    })
    // The Wakestone: a mown lawn round the boulder, a ring of flowers, flower bed at its foot
    const w = landmark('wakestone')
    c.paint(w.x, w.y + 4, 42, 30, (x, y, d, _cur) => {
      if (c.pathDist(x, y) <= 1) return -1
      if (d > 0.7 && BAYER4[(x & 3) + (y & 3) * 4]! < (d - 0.7) * 50) return -1
      return hash2(x, y, 9) < 0.25 + (1 - d) * 0.2 ? C.yellow : C.greenL
    })
    c.add('rockB', w.x, w.y, { variant: 0 })
    for (let k = 0; k < 6; k++) c.add('flower', w.x - 14 + c.rng() * 12, w.y + 12 + c.rng() * 8, { variant: 1 })
    for (let k = 0; k < 18; k++) {
      const a = k / 18 * Math.PI * 2 + 0.2
      c.place('flower', w.x + Math.cos(a) * 36, w.y + 4 + Math.sin(a) * 25, 0, undefined, { variant: k % 2 })
    }
    c.reserve(w.x, w.y, 30, true)
    // the Rootbreaker shrine gets its own little lawn and a few blooms, nothing solid
    c.paint(440, 965, 34, 24, (x, y, d) => {
      if (c.pathDist(x, y) <= 1) return -1
      if (d > 0.7 && BAYER4[(x & 3) + (y & 3) * 4]! < (d - 0.7) * 50) return -1
      return hash2(x, y, 11) < 0.2 ? C.yellow : C.greenL
    })
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2
      c.place('flower', 440 + Math.cos(a) * 30, 965 + Math.sin(a) * 21, 0, undefined, { variant: k % 2 })
    }
    // the campsite: fire pit on an ash patch, three stump seats, a fallen log, his bedroll
    const [cx, cy] = CAMP
    c.paint(cx, cy, 34, 24, (x, y, d) => {
      if (c.pathDist(x, y) <= 1) return -1
      if (d > 0.75 && BAYER4[(x & 3) + (y & 3) * 4]! < (d - 0.75) * 50) return -1
      if (d < 0.3) return hash2(x, y, 5) < 0.3 ? C.grey3 : C.brownD
      if (d < 0.4) return C.brown
      return hash2(x, y, 3) < 0.4 ? C.tan : C.brownL
    })
    // the fire pit (its ring of stones is part of the decal) with a last warmth in the ash
    c.add('firepit', cx, cy, { variant: 0, phase: 0 })
    c.light(cx, cy, { color: C.amber, radius: 30, intensity: 0.4, pulse: 0.15, hz: 0.3, flicker: 0.3 })
    for (let k = 0; k < 6; k++) c.rng() // six dice the old stone ring threw: the rest of the glade keeps its layout
    for (const [a, v] of [[0.2, 0], [2.3, 1], [4.1, 0]] as [number, number][]) {
      c.add('stump', cx + Math.cos(a) * 26, cy + Math.sin(a) * 18, { variant: v })
    }
    c.add('log', cx + 6, cy - 30, {})
    c.add('bedroll', cx - 4, cy + 29, { variant: 0 })
    c.reserve(cx, cy, 40, true)
    // nothing grows through the fire pit or the bedroll (they are ground decals)
    c.reserve(cx, cy, 15, false)
    c.reserve(cx - 4, cy + 29, 13, false)
  }
}
