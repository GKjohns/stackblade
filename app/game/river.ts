// The Runnel: x = f(y). Centre, total half-width and deep half-width per world row, built once
// from the control points in the layout JSON (Hermite for the centre line, cosine for widths so
// a wadeable stretch stays exactly wadeable).
import { LAYOUT, WORLD_H } from './layout'

const N = WORLD_H + 2
const RX = new Float32Array(N), RH = new Float32Array(N), RD = new Float32Array(N)

function smooth(k: number) {
  k = Math.max(0, Math.min(1, k))
  return k * k * (3 - 2 * k)
}

// The small old wobble, faded out near every crossing, stone and the Moonmere pool so the
// authored gaps (stone to bank, bridge spans) hold exactly.
function wobbleDamp(y: number) {
  let k = 1
  const near = (cy: number) => {
    k = Math.min(k, smooth((Math.abs(y - cy) - 16) / 44))
  }
  for (const c of LAYOUT.crossings) near(c.y)
  for (const s of LAYOUT.stones) near(s.y)
  for (const p of LAYOUT.river.points) if (p.deepHalf >= p.half) near(p.y)
  return k
}

{
  const P = LAYOUT.river.points
  const tan = P.map((p, i) => {
    const a = P[Math.max(0, i - 1)]!, b = P[Math.min(P.length - 1, i + 1)]!
    return (b.x - a.x) / Math.max(1, b.y - a.y)
  })
  let seg = 0
  for (let y = 0; y < N; y++) {
    while (seg < P.length - 2 && y >= P[seg + 1]!.y) seg++
    const a = P[seg]!, b = P[seg + 1]!
    const dy = b.y - a.y
    const t = Math.max(0, Math.min(1, (y - a.y) / dy))
    const t2 = t * t, t3 = t2 * t
    const x = (2 * t3 - 3 * t2 + 1) * a.x + (t3 - 2 * t2 + t) * dy * tan[seg]! + (-2 * t3 + 3 * t2) * b.x + (t3 - t2) * dy * tan[seg + 1]!
    const c = (1 - Math.cos(Math.PI * t)) / 2
    RX[y] = x + 10 * Math.sin(y / 23 + 1.3) * wobbleDamp(y)
    RH[y] = a.half + (b.half - a.half) * c
    RD[y] = Math.min(RH[y]!, a.deepHalf + (b.deepHalf - a.deepHalf) * c)
    if (RD[y]! < 1.5) RD[y] = 0
  }
}

const row = (y: number) => Math.max(0, Math.min(N - 1, Math.round(y)))

export const streamX = (y: number) => RX[row(y)]!
export const streamHalf = (y: number) => RH[row(y)]! // all water
export const streamDeep = (y: number) => RD[row(y)]! // the deep channel only
export const sideOf = (x: number, y: number) => Math.sign(x - RX[row(y)]!)
export const RIVER = { x: RX, half: RH, deep: RD }

export function inBankBreak(y: number) {
  for (const b of LAYOUT.river.bankBreaks) if (y >= b.yFrom && y <= b.yTo) return true
  return false
}
