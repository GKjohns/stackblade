// The Deepwood: everything that is not a region, a path corridor or the riverbank. Dark floor,
// trees shoulder to shoulder, impassable (the walk mask does the blocking, not the trunks).
import type { FeatureDef } from './types'

export const deepwood: FeatureDef = {
  id: 'deepwood',
  name: 'The Deepwood',
  props: [
    // only planted near walkable ground (anything deeper can never be on screen), and trunks
    // stand back from the edge so trails and banks are not roofed over by canopy
    { mode: 'poisson', mix: { oak: 0.55, pine: 0.3, birch: 0.15 }, minSep: 24, onlyWithinPxOfWalkable: 230, minDepth: 18, shadeByDepth: [35, 95] },
    { mode: 'edge', prop: 'bush', per100pxEdge: 2.2, inset: [-4, 40], on: ['grass', 'floor'] },
    { mode: 'edge', prop: 'fern', per100pxEdge: 2, inset: [-30, 10], on: ['grass', 'floor'] }
  ]
}
