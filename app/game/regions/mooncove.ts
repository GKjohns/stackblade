// Mooncove (hidden): a sliver of shaded bank on the still pool. Dark grass, glowing mushrooms,
// the stepping stones leading out to Thorn Eyot and the Moonthorn shrine.
import { LAYOUT } from '../layout'
import { C } from '../palette'
import type { RegionDef } from './types'

const eyot = LAYOUT.river.islands[0]!
// the bank's east end, where the first stone sits: a pool of 'moonlight' on the grass
const eyotShore: [number, number] = [LAYOUT.stones[0]!.x - 34, LAYOUT.stones[0]!.y + 2]

export const mooncove: RegionDef = {
  id: 'mooncove',
  name: 'Mooncove',
  hidden: true,
  mapColor: C.sky,
  ground: {
    tones: [C.teal, C.greenD, C.green, C.greenL],
    bias: 0.02,
    sunPools: 1,
    sunPoolAt: [[eyotShore[0], eyotShore[1], 46, 26]],
    glyphDensity: 0.3,
    flecks: [[C.cyan, 0.003], [C.white, 0.001], [C.plum, 0.001]]
  },
  propShade: 1,
  props: [
    { mode: 'scatter', prop: 'fern', per10k: 5, minSep: 7 },
    { mode: 'scatter', prop: 'rock', per10k: 0.8, minSep: 24 }
  ],
  enemies: { maxAlive: 0, respawnS: 0, groupSize: [0, 0], table: {} },
  decorate(c) {
    // glowing mushrooms: pale caps in little crescents along the shoreline path to the stones,
    // each with cyan motes above; a lit moss ledge on the shore marks the first hop
    const L = (id: string) => LAYOUT.stones.find(k => k.id === id)!
    const s1 = L('eyot_1')
    c.paint(eyotShore[0] + 10, eyotShore[1], 26, 12, (x, y, d, cur) => d > 0.8 ? -1 : (x + y) & 1 ? C.greenL : C.cyan === cur ? -1 : C.green)
    for (const [dx, dy, v] of [[-52, -14, 1], [-44, -17, 1], [-62, 4, 1], [-30, -20, 1], [-20, 14, 1], [-8, -16, 1], [-24, 6, 1]] as const) c.add('shroom', s1.x + dx, s1.y + dy, { variant: v, shade: 0 })
    for (const [dx, dy] of [[-44, -22], [-14, -20], [-58, 0]] as const) c.firefly(s1.x + dx, s1.y + dy, 3, C.cyan)
    // the caps glow: small cyan pools under each crescent, out of step with one another
    for (const [dx, dy, r] of [[-48, -15, 20], [-27, -18, 15], [-61, 4, 15], [-22, 10, 19], [-8, -15, 15]] as const) {
      c.light(s1.x + dx, s1.y + dy, { color: C.cyan, radius: r, intensity: 0.55, pulse: 0.3, hz: 0.22 })
    }
    c.firefly(s1.x - 20, s1.y + 4, 2, C.white)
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
