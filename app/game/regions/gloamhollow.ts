// Gloamhollow: dark pine hollow. Close-set pines in long bands with narrow winding aisles, deep
// teal floor, needle litter, ferns and mushrooms everywhere, everything a shade step or two
// down. One moonlit opening around the Lantern Pine.
import { landmark, layoutShrine } from '../layout'
import { C } from '../palette'
import type { RegionDef } from './types'

const lantern = landmark('lantern_pine')
const opening: [number, number, number] = [lantern.x, lantern.y, 70]

export const gloamhollow: RegionDef = {
  id: 'gloamhollow',
  name: 'Gloamhollow',
  mapColor: C.teal,
  ground: {
    tones: [C.teal, C.greenD, C.greenD, C.green],
    bias: -0.2,
    sunPools: 1,
    sunPoolAt: [[lantern.x, lantern.y, 60, 46]],
    glyphDensity: 0.25,
    flecks: [[C.brown, 0.02], [C.rust, 0.008], [C.brownD, 0.006]]
  },
  propShade: 1,
  props: [
    { mode: 'clump', clumpsPer100k: 7.5, perClump: [5, 9], radius: 44, mix: { pine: 0.85, oak: 0.15 }, minSep: 95, treeSep: 18, shade: 1, understory: { fern: 5, shroom: 2, bush: 1 }, keepClearOf: [opening] },
    { mode: 'scatter', prop: 'pine', per10k: 0.25, minSep: 40, shade: 2, keepClearOf: [opening] },
    { mode: 'scatter', prop: 'fern', per10k: 2.2, minSep: 7 },
    { mode: 'scatter', prop: 'shroom', per10k: 0.8, minSep: 8 },
    { mode: 'scatter', prop: 'log', per10k: 0.18, minSep: 30 },
    { mode: 'scatter', prop: 'stump', per10k: 0.2, minSep: 26 },
    { mode: 'scatter', prop: 'rock', per10k: 0.2, minSep: 24 }
  ],
  enemies: { maxAlive: 4, respawnS: 14, groupSize: [2, 3], table: { wolf: 0.7, goblin: 0.3 } },
  decorate(c) {
    // The Lantern Pine: a lone lit pine in the moonlit opening, fireflies in its crown
    c.add('pine', lantern.x, lantern.y - 14, { variant: 0, shade: 0 })
    c.firefly(lantern.x, lantern.y - 14, 7)
    c.reserve(lantern.x, lantern.y, 44, true)
    // a drift of fireflies leads off the Ridge Path toward the gap in the pine ring
    for (const [x, y] of layoutShrine('owlwing').hintPoints ?? []) c.firefly(x, y, 4)
  }
}
