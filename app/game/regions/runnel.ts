// The Runnel: the river's dressing. Stepping stones, the two bridges, the Broadford cairns and
// reeds along the banks. (The water itself, the decks and the stones' footing are engine
// geometry from the layout JSON; this file only places what you see.)
import { LAYOUT, WORLD_H, landmark } from '../layout'
import { inBankBreak, streamHalf, streamX } from '../river'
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
    // Broadford Cairns: a rock pile on each bank
    const ford = landmark('broadford_cairns')
    for (const side of [-1, 1]) {
      const x = ford.x + side * (streamHalf(ford.y) + 12), y = ford.y - 16
      c.add('rock', x, y, { variant: 0 })
      c.add('rock', x + side * 7, y + 6, { variant: 1 })
      c.add('rock', x + side * 2, y - 7, { variant: 2 })
    }
    // reeds on the banks
    for (let y = 40; y < WORLD_H - 40; y += 9) {
      if (inBankBreak(y)) continue
      for (const side of [-1, 1]) {
        if (c.rng() < 0.45) continue
        c.place('tuft', streamX(y) + side * (streamHalf(y) + 5 + c.rng() * 3), y, 0, { on: ['grass', 'floor'] })
      }
    }
  }
}
