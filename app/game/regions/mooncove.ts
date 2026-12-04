// Mooncove (hidden): a sliver of shaded bank on the still pool. Dark grass, glowing mushrooms,
// the stepping stones leading out to Thorn Eyot and the Moonthorn shrine.
import { LAYOUT } from '../layout'
import { C } from '../palette'
import type { RegionDef } from './types'

const eyot = LAYOUT.river.islands[0]!

export const mooncove: RegionDef = {
  id: 'mooncove',
  name: 'Mooncove',
  hidden: true,
  mapColor: C.sky,
  ground: {
    tones: [C.teal, C.greenD, C.green, C.green],
    bias: -0.05,
    sunPools: 0,
    glyphDensity: 0.3,
    flecks: [[C.cyan, 0.0015], [C.plum, 0.001]]
  },
  propShade: 1,
  props: [
    { mode: 'scatter', prop: 'shroom', per10k: 6, minSep: 8 },
    { mode: 'scatter', prop: 'fern', per10k: 5, minSep: 7 },
    { mode: 'scatter', prop: 'rock', per10k: 1, minSep: 24 }
  ],
  enemies: { maxAlive: 0, respawnS: 0, groupSize: [0, 0], table: {} },
  decorate(c) {
    // the mushrooms glow: a few cyan motes hang over the bank
    if (c.shape) {
      // keep the Deepwood's trunks off the south side, or their height covers the whole strip
      for (const k of [-0.6, 0, 0.6]) c.reserve(c.shape.cx + k * c.shape.rx, c.shape.cy + c.shape.ry + 44, 52, true)
      c.firefly(c.shape.cx - 20, c.shape.cy, 3, C.cyan)
      c.firefly(c.shape.cx + 34, c.shape.cy + 4, 3, C.cyan)
    }
    // Thorn Eyot keeps its middle clear for the shrine: tufts and flowers at the rim only
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * Math.PI * 2 + 0.3
      c.add(k % 3 === 0 ? 'flower' : 'tuft', eyot.cx + Math.cos(a) * (eyot.rx - 5), eyot.cy + Math.sin(a) * (eyot.ry - 5), { shade: 0 })
    }
  }
}
