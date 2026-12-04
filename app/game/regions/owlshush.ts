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
    tones: [C.teal, C.green, C.greenL, C.cyan],
    bias: 0.12,
    sunPools: 1,
    sunPoolAt: [[shape.cx, shape.cy, 58, 48]],
    glyphDensity: 0.3,
    flecks: [[C.white, 0.006], [C.cyan, 0.003], [C.sky, 0.002]]
  },
  propShade: 0,
  props: [
    // the wall: tall pines round the north, a low hedge across the south so the lawn can be
    // seen from the default camera (a 98 px pine south of an 84 px lawn would cover all of it)
    { mode: 'rimRing', prop: 'pine', spacing: 17, offset: 12, shade: 1, arc: [Math.PI * 0.9, Math.PI * 2.1], gapAt: [[mouth[0], mouth[1], 16]] },
    { mode: 'rimRing', prop: 'bush', spacing: 13, offset: 4, shade: 1, arc: [Math.PI * 0.1, Math.PI * 0.9] },
    { mode: 'clump', clumpsPer100k: 90, perClump: [4, 7], radius: 10, mix: { flowerW: 0.7, tuft: 0.3 }, minSep: 0, keepClearOf: [[shape.cx, shape.cy, 20], [mouth[0], mouth[1], 14]] }
  ],
  enemies: { maxAlive: 0, respawnS: 0, groupSize: [0, 0], table: {} },
  ambient: [{ kind: 'moth', count: 46, colors: [C.white, C.grey1, C.cream] }],
  decorate(c) {
    // a bush half across the opening so the gap does not read as a door
    const a = gap.points[1]!
    const dx = mouth[0] - a[0], dy = mouth[1] - a[1], l = Math.hypot(dx, dy)
    c.add('bush', a[0] + dx * 0.55 - dy / l * 10, a[1] + dy * 0.55 + dx / l * 10, { variant: 2, shade: 1 })
    // keep the Deepwood's trunks off the south side for the same reason
    c.reserve(shape.cx, shape.cy + shape.ry + 46, 62, true)
    // moonlight: a pale cyan/white stipple pooled on the lawn, brightest round the shrine
    c.paint(shape.cx, shape.cy, shape.rx - 4, shape.ry - 4, (_x, _y, d) => {
      const r = c.rng()
      if (d < 0.55 && r < 0.05) return C.white
      if (d < 0.85 && r < 0.12 * (1 - d * 0.6)) return C.cyan
      return -1
    })
    // a loose ring of white flowers round the shrine, and a few standing stones inside the wall
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2
      c.add('flowerW', shape.cx + Math.cos(a) * 26, shape.cy + Math.sin(a) * 22, { variant: k % 2 })
    }
    for (let k = 0; k < 5; k++) {
      const a = Math.PI * (0.2 + k * 0.15)
      c.place('rock', shape.cx + Math.cos(a) * (shape.rx - 8), shape.cy + Math.sin(a) * (shape.ry - 6), 6, { shade: 1 } as never)
    }
    // moonlight pooled on the lawn
    c.light(shape.cx, shape.cy, { color: C.sky, radius: shape.rx + 6, ry: shape.ry + 4, intensity: 0.45, pulse: 0.12, hz: 0.08 })
    c.light(shape.cx, shape.cy, { color: C.grey1, radius: 30, ry: 24, intensity: 0.22 })
    c.firefly(shape.cx, shape.cy, 14, C.cyan)
    c.firefly(shape.cx - 30, shape.cy + 10, 5)
    c.firefly(shape.cx + 32, shape.cy - 8, 5)
    c.firefly(mouth[0], mouth[1], 3)
  }
}
