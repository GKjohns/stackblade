// Owl's Hush (hidden): a round moonlit lawn inside an unbroken ring of pines. Pale grass, white
// flowers, drifting fireflies, total quiet. The only way in is the gap in the ring.
import { LAYOUT, layoutRegion } from '../layout'
import { C } from '../palette'
import type { RegionDef } from './types'

const shape = layoutRegion('owlshush').shape
const gap = LAYOUT.connectors.find(k => k.id === 'hush_gap')!
const mouth = gap.points[gap.points.length - 1]!

export const owlshush: RegionDef = {
  id: 'owlshush',
  name: 'Owl\'s Hush',
  hidden: true,
  mapColor: C.grey1,
  ground: {
    tones: [C.greenD, C.green, C.greenL, C.greenL],
    bias: 0.1,
    sunPools: 1,
    sunPoolAt: [[shape.cx, shape.cy, 50, 42]],
    glyphDensity: 0.4,
    flecks: [[C.white, 0.003], [C.cyan, 0.001]]
  },
  propShade: 0,
  props: [
    // the wall: tall pines round the north, a low hedge across the south so the lawn can be
    // seen from the default camera (a 98 px pine south of an 84 px lawn would cover all of it)
    { mode: 'rimRing', prop: 'pine', spacing: 17, offset: 12, shade: 1, arc: [Math.PI * 0.9, Math.PI * 2.1], gapAt: [[mouth[0], mouth[1], 16]] },
    { mode: 'rimRing', prop: 'bush', spacing: 13, offset: 4, shade: 1, arc: [Math.PI * 0.1, Math.PI * 0.9] },
    { mode: 'clump', clumpsPer100k: 60, perClump: [4, 7], radius: 10, mix: { flower: 0.6, tuft: 0.4 }, minSep: 0, keepClearOf: [[shape.cx, shape.cy, 24]] }
  ],
  enemies: { maxAlive: 0, respawnS: 0, groupSize: [0, 0], table: {} },
  decorate(c) {
    // a bush half across the opening so the gap does not read as a door
    const a = gap.points[1]!
    const dx = mouth[0] - a[0], dy = mouth[1] - a[1], l = Math.hypot(dx, dy)
    c.add('bush', a[0] + dx * 0.55 - dy / l * 10, a[1] + dy * 0.55 + dx / l * 10, { variant: 2, shade: 1 })
    // keep the Deepwood's trunks off the south side for the same reason
    c.reserve(shape.cx, shape.cy + shape.ry + 46, 62, true)
    c.firefly(shape.cx, shape.cy, 9)
    c.firefly(mouth[0], mouth[1], 3)
  }
}
