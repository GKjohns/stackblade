// Gloamhollow: dark pine hollow. Close-set pines in long bands with narrow winding aisles, deep
// teal floor, needle litter, ferns and mushrooms everywhere, everything a shade step or two
// down. One moonlit opening around the Lantern Pine.
import { landmark, layoutShrine } from '../layout'
import { C } from '../palette'
import type { RegionDef } from './types'

const lantern = landmark('lantern_pine')
const opening: [number, number, number] = [lantern.x, lantern.y, 84]

export const gloamhollow: RegionDef = {
  id: 'gloamhollow',
  name: 'Gloamhollow',
  mapColor: C.teal,
  ground: {
    tones: [C.teal, C.greenD, C.greenD, C.green],
    bias: -0.12,
    sunPools: 1,
    sunPoolAt: [[lantern.x, lantern.y, 84, 62]],
    glyphDensity: 0.25,
    flecks: [[C.brown, 0.02], [C.rust, 0.008], [C.brownD, 0.006]]
  },
  propShade: 1,
  props: [
    { mode: 'clump', clumpsPer100k: 6.5, perClump: [5, 9], radius: 44, mix: { pine: 0.9, oak: 0.1 }, minSep: 100, treeSep: 18, shade: 2, understory: { fern: 5, shroom: 2, bush: 1 }, keepClearOf: [opening] },
    { mode: 'scatter', prop: 'pine', per10k: 0.25, minSep: 40, shade: 2, keepClearOf: [opening] },
    { mode: 'scatter', prop: 'fern', per10k: 2.2, minSep: 7 },
    { mode: 'scatter', prop: 'shroom', per10k: 0.8, minSep: 8 },
    { mode: 'scatter', prop: 'log', per10k: 0.18, minSep: 30 },
    { mode: 'scatter', prop: 'stump', per10k: 0.2, minSep: 26 },
    { mode: 'scatter', prop: 'rock', per10k: 0.2, minSep: 24 }
  ],
  enemies: { maxAlive: 4, respawnS: 14, groupSize: [2, 3], table: { wolf: 0.7, goblin: 0.3 } },
  decorate(c) {
    // Moon pool: repaint the opening cool and pale, checker-dithered so it never goes flat,
    // with a ragged rim that fades back into the teal floor
    c.paint(lantern.x, lantern.y + 6, 92, 68, (x, y, d, cur) => {
      if (d > 1) return -1
      const h = ((x * 7 + y * 13 + ((x >> 2) * 5 + (y >> 2) * 3)) % 16) / 16 // coarse-grained dither noise
      if (d < 0.4) return h < 0.08 ? C.grey1 : h < 0.6 ? C.greenL : C.green
      if (d < 0.7) return h < 0.3 ? C.greenL : h < 0.75 ? C.green : C.greenD
      return h < 0.45 ? C.green : cur
    })
    // pale moonflowers and white caps ring the pool; a few stones and ferns break it up
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2 + c.rng() * 0.2, rr = 60 + c.rng() * 8
      const x = lantern.x + Math.cos(a) * rr * 1.1, y = lantern.y + 6 + Math.sin(a) * rr * 0.8
      c.place(k % 3 === 0 ? 'shroom' : 'flowerW', x, y, 2, { shade: 0, on: ['grass', 'floor'] }, { variant: k % 2 })
    }
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2 + 0.4
      c.place('tuft', lantern.x + Math.cos(a) * 34, lantern.y + 8 + Math.sin(a) * 26, 2, { shade: 0 }, { variant: k % 4 })
    }
    // The Lantern Pine: a lone lit pine in the moonlit opening, fireflies in its crown
    c.add('pine', lantern.x, lantern.y - 14, { variant: 0, shade: 0 })
    c.firefly(lantern.x, lantern.y - 14, 8, C.yellow)
    c.firefly(lantern.x, lantern.y + 10, 6, C.cyan)
    // the moon pool itself: cool light lying on the opening, breathing very slowly
    c.light(lantern.x, lantern.y + 6, { color: C.sky, radius: 100, ry: 74, intensity: 0.5, pulse: 0.15, hz: 0.1 })
    c.reserve(lantern.x, lantern.y, 66, true)
    // a drift of fireflies leads off the Ridge Path toward the gap in the pine ring: the hint
    // points plus fill-ins between them so it reads as one trail
    const pts = layoutShrine('owlwing').hintPoints ?? []
    for (let k = 0; k < pts.length; k++) {
      const [x, y] = pts[k]!
      c.firefly(x, y, 7, C.yellow)
      const n = pts[k + 1]
      if (!n) continue
      c.firefly((x + n[0]) / 2, (y + n[1]) / 2 - 4, 4, C.cyan)
      // low, bright ones strung along the ground between the drifts, so the line is the trail
      const len = Math.hypot(n[0] - x, n[1] - y), steps = Math.max(2, Math.round(len / 16))
      for (let j = 0; j < steps; j++) {
        const f = (j + 0.5) / steps
        c.firefly(x + (n[0] - x) * f, y + (n[1] - y) * f, 2, C.yellow, { size: 2, height: [2, 8], spread: [9, 7], colors: [C.yellow, C.cyan] })
      }
    }
  }
}
