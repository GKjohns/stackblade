// Palewood: bright birch glade. Pale trunks in tight stands with wide grassy aisles, petals on
// the ground, flower drifts, almost no bushes so sightlines stay long.
import { LAYOUT, landmark } from '../layout'
import { C } from '../palette'
import type { RegionDef } from './types'

const knoll = landmark('crown_knoll')

export const palewood: RegionDef = {
  id: 'palewood',
  name: 'Palewood',
  mapColor: C.greenL,
  ground: {
    tones: [C.greenL, C.greenL, C.greenL, C.yellow],
    bias: 0.3,
    sunPools: 11,
    sunPoolAt: [[knoll.x, knoll.y, 54, 42]],
    glyphDensity: 0.4,
    flecks: [[C.cream, 0.003], [C.white, 0.002], [C.yellow, 0.0012]]
  },
  propShade: 0,
  props: [
    // small stands of 3-5 trunks, far apart: wide light aisles, hero and enemies stay visible
    { mode: 'clump', clumpsPer100k: 4.2, perClump: [3, 5], radius: 26, mix: { birch: 0.97, oak: 0.03 }, minSep: 100, treeSep: 17, understory: { fern: 1, tuft: 4, flowerW: 3, flower: 1 }, keepClearOf: [[knoll.x, knoll.y, 70]] },
    { mode: 'scatter', prop: 'birch', per10k: 0.1, minSep: 70, keepClearOf: [[knoll.x, knoll.y, 70]] },
    { mode: 'scatter', prop: 'stump', per10k: 0.1, minSep: 30 },
    { mode: 'scatter', prop: 'rock', per10k: 0.08, minSep: 30 },
    // flower drifts: big loose beds of white and yellow, with tufts between
    { mode: 'clump', clumpsPer100k: 16, perClump: [9, 15], radius: 20, mix: { flowerW: 0.55, flower: 0.25, tuft: 0.2 }, minSep: 0 },
    { mode: 'sunPoolBeds', prop: 'flower', bedsPerPool: 2, perBed: 8 }
  ],
  enemies: { maxAlive: 3, respawnS: 18, groupSize: [1, 2], table: { slime: 0.7, goblin: 0.3 } },
  ambient: [{ kind: 'petal', count: 30, colors: [C.white, C.cream, C.white, C.salmon] }],
  decorate(c) {
    // Crown Knoll: the Stagcrown shrine in a sun pool, ringed with flowers. Inner ring r=30 (spec),
    // an outer ring of drifts and a scatter of petals so the hill reads as a destination
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2
      c.add('flowerW', knoll.x + Math.cos(a) * 30, knoll.y + Math.sin(a) * 30, { variant: 0 })
    }
    for (let k = 0; k < 26; k++) {
      const a = k / 26 * Math.PI * 2 + 0.12, r = 40 + (k % 3) * 4
      const x = knoll.x + Math.cos(a) * r, y = knoll.y + Math.sin(a) * r * 0.85
      if (c.pathDist(x, y) > 12) c.add(k % 2 ? 'flowerW' : 'flower', x, y, { variant: k % 2 ? 1 : 0 })
    }
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2 + 0.3
      c.place('tuft', knoll.x + Math.cos(a) * 52, knoll.y + Math.sin(a) * 44, 0)
    }
    // white birches framing the knoll, wide apart, back (north) side only so the front stays open
    for (const [dx, dy] of [[-78, -44], [-30, -78], [38, -74], [86, -34]] as [number, number][]) c.place('birch', knoll.x + dx, knoll.y + dy, 20)
    c.reserve(knoll.x, knoll.y, 62, true)
    // petal drifts lining the Palewood Trail so the way to the knoll is readable
    const trail = LAYOUT.paths.find(q => q.id === 'palewood_trail')!.points
    for (let k = 0; k < 90; k++) {
      const i = Math.floor(c.rng() * (trail.length - 1)), f = c.rng()
      const px = trail[i]![0] + (trail[i + 1]![0] - trail[i]![0]) * f, py = trail[i]![1] + (trail[i + 1]![1] - trail[i]![1]) * f
      const a = c.rng() * 6.28, r = 16 + c.rng() * 18
      const x = px + Math.cos(a) * r, y = py + Math.sin(a) * r
      if (c.inside(x, y) && c.pathDist(x, y) > 10) c.place(c.rng() < 0.75 ? 'flowerW' : 'tuft', x, y, 0)
    }
    // Three Sisters: three birches in a tight triangle beside the trail, still in dark wood
    const s = landmark('three_sisters')
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * Math.PI * 2 + 0.5
      c.add('birch', s.x - 22 + Math.cos(a) * 11, s.y + Math.sin(a) * 10, { variant: k % 2, shade: 0 })
    }
  }
}
