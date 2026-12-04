// Small value noise for the Deepwood's large-scale variety (forest type, clearings, outcrops).
import { hash2 } from '../../rng'

const sm = (t: number) => t * t * (3 - 2 * t)

export function vn(x: number, y: number, scale: number, seed: number): number {
  const gx = x / scale, gy = y / scale
  const x0 = Math.floor(gx), y0 = Math.floor(gy)
  const fx = sm(gx - x0), fy = sm(gy - y0)
  const a = hash2(x0, y0, seed), b = hash2(x0 + 1, y0, seed), c = hash2(x0, y0 + 1, seed), d = hash2(x0 + 1, y0 + 1, seed)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
