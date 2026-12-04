// Bank dressing for the Runnel: shallow-margin reeds (plants stand where you can wade), tussocks,
// stones and the odd rock along both banks, and cairns that mark every crossing from afar.
import { LAYOUT, WORLD_H } from '../../layout'
import { inBankBreak, streamDeep, streamHalf, streamX } from '../../river'
import type { PlaceCtx, PropType } from '../types'

type Side = -1 | 1
const bankX = (y: number, side: Side, extra: number) => streamX(y) + side * (streamHalf(y) + extra)
const nearCrossing = (y: number, pad: number) => LAYOUT.crossings.some(k => Math.abs(y - k.y) < (k.width ?? 30) / 2 + pad)

// unconditional but sane: on land or in the shallows, never in the deep channel or the Deepwood
function put(c: PlaceCtx, type: PropType, x: number, y: number, o?: { variant?: number, r?: number }) {
  const g = c.ground(x, y)
  if (g !== 'grass' && g !== 'bank' && g !== 'shallow') return null
  if (c.pathDist(x, y) < 2) return null
  return c.add(type, x, y, o)
}

// A cairn: a tight pile of three rocks with pale pebbles at its foot, set beside the crossing
// (never on its lane) so it can be spotted from the far side of the river.
function cairn(c: PlaceCtx, x: number, y: number, side: Side) {
  const sol = (type: PropType, dx: number, dy: number, variant: number) => c.add(type, x + dx * side, y + dy, { variant, r: 4 })
  sol('rock', 0, 0, 0)
  sol('rock', 8, 5, 1)
  sol('rock', 3, -8, 2)
  put(c, 'stone', x + side * 11, y + 9, { variant: 0 })
  put(c, 'stone', x - side * 5, y + 11, { variant: 1 })
  put(c, 'flower', x + side * 2, y + 14, { variant: 0 })
  c.reserve(x, y, 18, false)
}

export function banks(c: PlaceCtx) {
  // ---- cairns at every crossing. The lane (crossing y +- half its width) stays open.
  for (const k of LAYOUT.crossings) {
    const lane = Math.max(k.width ?? 30, 28) / 2
    const y = k.y - lane - 12
    for (const side of [-1, 1] as Side[]) {
      const x = bankX(y, side, 13)
      const g = c.ground(x, y)
      if ((g === 'grass' || g === 'bank') && c.pathDist(x, y) > 14) cairn(c, x, y, side)
    }
  }
  // ---- Reedmere Shallows: a causeway of flat stones through the open ford, so it reads as a way
  const rs = LAYOUT.crossings.find(k => k.id === 'reedmere_shallows')
  if (rs) {
    const x0 = streamX(rs.y) - streamHalf(rs.y) - 6, x1 = streamX(rs.y) + streamHalf(rs.y) + 6
    for (let x = x0, i = 0; x <= x1; x += 17, i++) put(c, 'stone', x, rs.y + Math.sin(i * 1.9) * 2, { variant: i % 2 })
  }
  // ---- shallow-margin reeds: plants stand in the wadeable edge, never in the deep channel, so
  // "reeds = wade here" is readable at a glance
  for (let y = 30; y < WORLD_H - 30; y += 11) {
    if (inBankBreak(y) || nearCrossing(y, 4)) continue
    const half = streamHalf(y), deep = streamDeep(y)
    if (half - deep < 8) continue
    for (const side of [-1, 1] as Side[]) {
      if (c.rng() < 0.62) continue
      const x = streamX(y) + side * (deep + 4 + c.rng() * Math.max(2, half - deep - 8))
      for (let m = 0; m < 3; m++) put(c, m === 0 ? 'reed' : 'tuft', x + (c.rng() - 0.5) * 10, y + (c.rng() - 0.5) * 7)
    }
  }
  // ---- the banks themselves
  for (let y = 36; y < WORLD_H - 36; y += 10) {
    if (inBankBreak(y) || nearCrossing(y, 10)) continue
    for (const side of [-1, 1] as Side[]) {
      const roll = c.rng()
      if (roll < 0.4) continue
      const x = bankX(y, side, 3 + c.rng() * 9)
      if (roll < 0.74) {
        // a tussock with a cattail or two standing out of it
        for (let m = 0; m < 3; m++) put(c, m === 0 ? 'reed' : 'tuft', x + (c.rng() - 0.5) * 9, y + (c.rng() - 0.5) * 6)
        if (c.rng() < 0.5) put(c, 'tuft', x, y - 4)
      } else if (roll < 0.84) {
        put(c, 'stone', x, y, { variant: c.rng() < 0.5 ? 0 : 1 })
        if (c.rng() < 0.6) put(c, 'stone', x + side * 9, y + 4, { variant: 1 })
      } else if (roll < 0.91) put(c, 'fern', x + side * 4, y)
      else if (roll < 0.96) put(c, 'flower', x + side * 5, y, { variant: c.rng() < 0.7 ? 0 : 1 })
      else if (c.free(x + side * 6, y, 14) && c.pathDist(x + side * 6, y) > 12) put(c, 'rock', x + side * 6, y, { variant: Math.floor(c.rng() * 3) })
    }
  }
}
