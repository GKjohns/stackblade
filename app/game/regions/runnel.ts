// The Runnel: the river's dressing. Stepping stones, the two bridges, the Broadford cairns and
// reeds along the banks. (The water itself, the decks and the stones' footing are engine
// geometry from the layout JSON; this file only places what you see.)
import { LAYOUT } from '../layout'
import { banks } from './runnel/banks'
import type { FeatureDef } from './types'

export const runnel: FeatureDef = {
  id: 'runnel',
  name: 'The Runnel',
  props: [],
  decorate(c) {
    let v = 0
    for (const s of [...LAYOUT.crossings.flatMap(k => k.stones ?? []), ...LAYOUT.stones]) c.add('stone', s.x, s.y, { variant: v++ % 2 })
    for (const k of LAYOUT.crossings) {
      if (k.type === 'plank_bridge') {
        c.add('plankBridge', k.x, k.y, { flat: true })
        c.add('plankRail', k.x, k.y - k.width / 2 - 1)
        c.add('plankRail', k.x, k.y + k.width / 2 + 1)
      } else if (k.type === 'log_bridge') c.add('logBridge', k.x, k.y, { flat: true })
      c.reserve(k.x, k.y, (k.length ?? 60) / 2 + 26, true)
    }
    banks(c)
  }
}
