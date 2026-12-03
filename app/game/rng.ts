export type Rng = () => number

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Integer hash → [0,1)
export function hash2(x: number, y: number, s = 0): number {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

export function hash3(x: number, y: number, z: number, s = 0): number {
  return hash2(x + z * 7919, y - z * 104729, s)
}

function smooth(t: number) {
  return t * t * (3 - 2 * t)
}

// 2D value noise in [0,1)
export function vnoise(x: number, y: number, s = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y)
  const xf = smooth(x - xi), yf = smooth(y - yi)
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s)
  const c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s)
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf
}

export function fbm(x: number, y: number, s = 0, oct = 3): number {
  let v = 0, amp = 0.5, f = 1, norm = 0
  for (let i = 0; i < oct; i++) {
    v += vnoise(x * f, y * f, s + i * 31) * amp
    norm += amp
    amp *= 0.5
    f *= 2
  }
  return v / norm
}

// Bayer 4x4 thresholds 0..15
export const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
