// The Deepwood: everything that is not a region, a path corridor or the riverbank. Dark floor,
// trees shoulder to shoulder, impassable (the walk mask does the blocking, not the trunks).
// The wall itself is planted in deepwood/wall.ts: forest types that drift (pine stands, oak
// stands, birch groves), blocked clearings and rock outcrops you can see but not enter, and a
// canopy test that keeps crowns off trails, crossings and the water.
import { wall } from './deepwood/wall'
import type { FeatureDef } from './types'

export const deepwood: FeatureDef = {
  id: 'deepwood',
  name: 'The Deepwood',
  decorate(c) {
    // only planted near walkable ground (anything deeper can never be on screen)
    wall(c, { onlyWithin: 230, minDepth: 18, shadeByDepth: [35, 95] })
  },
  props: [
    { mode: 'edge', prop: 'bush', per100pxEdge: 1.6, inset: [-4, 40], on: ['grass', 'floor'] },
    { mode: 'edge', prop: 'fern', per100pxEdge: 2.4, inset: [-30, 10], on: ['grass', 'floor'] }
  ]
}
