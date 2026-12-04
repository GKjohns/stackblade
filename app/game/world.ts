// The forest clearing: ground index map, stream, props, collision queries.
import { C } from './palette'
import { BAYER4, fbm, hash2, mulberry32, vnoise } from './rng'

// tone-local dark/light steps for grass glyphs (stay inside the green family)
const DARK_OF: Record<number, number> = { [C.yellow]: C.greenL, [C.greenL]: C.green, [C.green]: C.greenD, [C.greenD]: C.teal, [C.teal]: C.teal }
const LIGHT_OF: Record<number, number> = { [C.yellow]: C.yellow, [C.greenL]: C.yellow, [C.green]: C.greenL, [C.greenD]: C.green, [C.teal]: C.greenD }

export const WORLD = 768
export const CX = 384
export const CY = 384
export const ARENA_R = 262 // walkable radius

export const enum Kind { Grass = 0, Dirt = 1, Water = 2, Bank = 3, Floor = 4 }

export type PropType = 'oak' | 'birch' | 'pine' | 'bush' | 'rock' | 'rockB' | 'stone' | 'tuft' | 'flower' | 'shroom' | 'log' | 'stump' | 'fern'

export interface Prop {
  type: PropType
  variant: number
  x: number
  y: number
  r: number // collision radius (0 = none)
  phase: number // sway phase offset
  shade?: number // 0 lit, 1-2 steps darker (deep forest)
}

export interface Stone { x: number, y: number, r: number }

export function streamX(y: number) {
  return 448 + 26 * Math.sin(y / 74) + 10 * Math.sin(y / 23 + 1.3)
}
export function streamHalf(y: number) {
  // narrows to a jumpable neck around y≈470
  const neck = Math.exp(-((y - 478) ** 2) / (2 * 22 ** 2))
  // widens at the two stepping-stone crossings so every gap needs a hop
  const ford = 7 * Math.exp(-((y - 302) ** 2) / (2 * 26 ** 2)) + 7 * Math.exp(-((y - 176) ** 2) / (2 * 26 ** 2))
  return 25 + 4 * Math.sin(y / 51) - 15 * neck + ford
}

export class World {
  ground = new Uint8Array(WORLD * WORLD)
  kind = new Uint8Array(WORLD * WORLD)
  depth = new Uint8Array(WORLD * WORLD) // water depth 0..255
  wshade = new Uint8Array(WORLD * WORLD) // 1 dithered / 2 solid shade cast by the west bank
  props: Prop[] = []
  stones: Stone[] = []
  solids: { x: number, y: number, r: number }[] = []

  constructor(seed = 7) {
    this.genGround(seed)
    this.genProps(seed)
  }

  // dirt path: in from the south, past the spawn, then east to the stepping stones
  private pathPts: [number, number][] = [
    [CX - 40, 790], [CX - 28, 560], [CX - 38, 450], [CX - 22, 370], [CX + 12, 322], [streamX(302) - 30, 303]
  ]

  private pathDist(x: number, y: number) {
    let best = 999
    const P = this.pathPts
    for (let k = 0; k < P.length - 1; k++) {
      const [ax, ay] = P[k]!, [bx, by] = P[k + 1]!
      const vx = bx - ax, vy = by - ay
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)))
      const d = Math.hypot(x - ax - vx * t, y - ay - vy * t)
      if (d < best) best = d
    }
    return best + Math.sin(x / 13 + y / 17) * 1.5
  }

  private genGround(seed: number) {
    const { ground, kind, depth } = this
    for (let y = 0; y < WORLD; y++) {
      const sx = streamX(y), sh = streamHalf(y)
      for (let x = 0; x < WORLD; x++) {
        const i = y * WORLD + x
        const b = BAYER4[(x & 3) + (y & 3) * 4]! / 16
        const r = Math.hypot(x - CX, y - CY)
        const ds = Math.abs(x - sx)
        if (ds < sh) {
          kind[i] = Kind.Water
          depth[i] = Math.min(255, Math.floor(((sh - ds) / sh) * 255))
          const fromW = x - (sx - sh)
          const lip = 3 + vnoise(x / 5, y / 7, seed + 14) * 3
          if (fromW < lip) this.wshade[i] = fromW < lip - 2 ? 2 : 1
          continue
        }
        if (ds < sh + 3 + vnoise(x / 6, y / 6, seed) * 3) {
          kind[i] = Kind.Bank
          const v = vnoise(x / 3, y / 3, seed + 1)
          ground[i] = ds < sh + 1.5 ? C.brownD : v + b * 0.3 > 0.7 ? C.brownL : C.brown
          if (hash2(x, y, seed) < 0.05) ground[i] = C.grey3
          continue
        }
        // forest floor outside the clearing
        const edge = ARENA_R + 6 + (vnoise(x / 18, y / 18, seed + 2) - 0.5) * 40
        const n = fbm(x / 46, y / 46, seed, 3)
        const fine = vnoise(x / 7, y / 7, seed + 3)
        if (r > edge) {
          kind[i] = Kind.Floor
          const v = n * 0.7 + fine * 0.3 + (b - 0.5) * 0.18
          ground[i] = v > 0.6 ? C.greenD : C.teal
          const h = hash2(x, y, seed + 4)
          if (h < 0.025) ground[i] = C.brown
          else if (h < 0.035) ground[i] = C.rust
          else if (h < 0.04) ground[i] = C.greenD
          continue
        }
        const pd = this.pathDist(x, y)
        const pw = 7 + vnoise(x / 9, y / 9, seed + 5) * 4
        if (pd < pw) {
          kind[i] = Kind.Dirt
          const v = fine + (b - 0.5) * 0.25
          ground[i] = pd > pw - 1.5 ? C.brownL : v > 0.62 ? C.tan : C.brownL
          if (hash2(x, y, seed + 6) < 0.04) ground[i] = C.brown
          if (hash2(x, y, seed + 7) < 0.01) ground[i] = C.cream
          continue
        }
        kind[i] = Kind.Grass
        // Grass value: large calm regions (mid green), darker toward the forest rim, warm sun pools
        // in the open. Tones are quantised with a NARROW dither band so regions read as flat
        // painted areas with crisp stippled edges, not camouflage.
        const rim = Math.max(0, (r - 170) / 100)
        const sun = this.sunAt(x, y)
        const lo = fbm(x / 90, y / 90, seed + 11, 2)
        const v = 0.42 + (lo - 0.5) * 0.3 - rim * 0.32 + sun * 0.42 + (b - 0.5) * (0.07 + sun * 0.14) - (pd < pw + 3 ? 0.05 : 0)
        const tone = v > 0.84 ? 3 : v > 0.62 ? 2 : v > 0.2 ? 1 : 0
        const GR = [C.greenD, C.green, C.greenL, C.yellow]
        let g = tone === 3 ? (b < 0.75 ? C.greenL : C.yellow) : GR[tone]!
        if (tone === 0 && v < 0.1 && b < 0.5) g = C.teal
        ground[i] = g
        // blade clusters: tiny 16-bit grass glyphs on a jittered grid (dark stems, light tips)
        const cx = Math.floor(x / 7), cy = Math.floor(y / 6)
        const hb = hash2(cx, cy, seed + 8)
        if (hb < 0.62) {
          const gx = cx * 7 + 1 + Math.floor(hash2(cx, cy, seed + 12) * 4)
          const gy = cy * 6 + 1 + Math.floor(hash2(cx, cy, seed + 13) * 3)
          const lx = x - gx, ly = y - gy
          // glyph:  x.x    (tips)
          //         .x.    (stem)
          const tip = ly === 0 && (lx === 0 || lx === 2)
          const stem = ly === 1 && lx === 1
          const dark = DARK_OF[g]!
          if (stem || (ly === 1 && (lx === 0 || lx === 2) && hb < 0.2)) ground[i] = dark
          else if (tip) ground[i] = tone >= 2 ? LIGHT_OF[g]! : dark
        }
        if (hash2(x, y, seed + 9) < 0.0006) ground[i] = [C.yellow, C.white, C.salmon][Math.floor(hash2(x, y, 3) * 3)]!
      }
    }
  }

  // Sun pools: a few soft elliptical patches of light breaking through into the clearing.
  private pools: [number, number, number, number][] = [
    [CX - 30, CY + 10, 70, 52], [CX + 120, CY - 110, 48, 36], [CX - 150, CY - 60, 44, 34],
    [CX - 70, CY - 160, 40, 30], [CX + 150, CY + 120, 52, 40], [CX - 160, CY + 140, 40, 30]
  ]

  sunAt(x: number, y: number) {
    let s = 0
    for (const [px, py, rx, ry] of this.pools) {
      const dx = (x - px) / rx, dy = (y - py) / ry
      const d = dx * dx + dy * dy
      if (d < 1) s = Math.max(s, (1 - d) * (1 - d))
    }
    return s * (0.75 + vnoise(x / 12, y / 12, 41) * 0.5)
  }

  private genProps(seed: number) {
    const rnd = mulberry32(seed * 977)
    const P = this.props
    const free = (x: number, y: number, d: number) => {
      for (const p of P) {
        if (p.r > 0 && Math.hypot(p.x - x, p.y - y) < d + p.r) return false
      }
      return true
    }
    const k = (x: number, y: number) => this.kindAt(x, y)
    // stepping stones: main crossing (3 stones) near y=300, second crossing (2 stones) near y=170
    for (const cy of [302, 176]) {
      const sx = streamX(cy)
      for (let s = 0; s < 2; s++) {
        const x = sx + (s ? 12 : -12)
        const y = cy + (s ? 3 : -2)
        this.stones.push({ x, y, r: 6.5 })
        P.push({ type: 'stone', variant: s, x, y, r: 0, phase: 0 })
      }
    }
    // forest wall: trees from the clearing edge outward
    let tries = 0
    while (tries++ < 9000) {
      const a = rnd() * Math.PI * 2
      const r = ARENA_R - 8 + Math.sqrt(rnd()) * 230
      const x = CX + Math.cos(a) * r, y = CY + Math.sin(a) * r
      if (x < 4 || y < 4 || x > WORLD - 4 || y > WORLD - 4) continue
      if (k(x, y) === Kind.Water || k(x, y) === Kind.Bank) continue
      // native-scale crowns are ~55 px across: space the wall so trunks and gaps both read
      if (!free(x, y, 24)) continue
      const roll = rnd()
      const type: PropType = roll < 0.3 ? 'pine' : roll < 0.45 ? 'birch' : 'oak'
      P.push({ type, variant: Math.floor(rnd() * (type === 'oak' ? 3 : 2)), x, y, r: 6, phase: rnd() * 6.28 })
    }
    // a few trees inside the clearing for cover
    const inner: [number, number][] = [[262, 244], [524, 226], [528, 524], [204, 404]]
    for (const [x, y] of inner) P.push({ type: 'oak', variant: Math.floor(rnd() * 3), x, y, r: 6, phase: rnd() * 6.28 })
    // rocks, logs, bushes
    const scatter = (type: PropType, count: number, rMin: number, rMax: number, col: number, variants: number, sep: number) => {
      let placed = 0, t = 0
      while (placed < count && t++ < 4000) {
        const a = rnd() * Math.PI * 2, r = rMin + rnd() * (rMax - rMin)
        const x = CX + Math.cos(a) * r, y = CY + Math.sin(a) * r
        const kk = k(x, y)
        if (kk === Kind.Water || kk === Kind.Bank || kk === Kind.Dirt) continue
        if (!free(x, y, sep)) continue
        if (Math.hypot(x - (CX - 30), y - (CY + 34)) < 60) continue // keep spawn clear
        P.push({ type, variant: Math.floor(rnd() * variants), x, y, r: col, phase: rnd() * 6.28 })
        placed++
      }
    }
    scatter('rockB', 3, 130, 250, 14, 2, 40)
    scatter('rock', 6, 90, 255, 8, 3, 24)
    scatter('log', 2, 150, 240, 0, 1, 30)
    scatter('stump', 3, 120, 245, 7, 2, 26)
    scatter('bush', 8, 110, 258, 8, 3, 26)
    scatter('bush', 22, 262, 330, 8, 3, 16)
    // groves: 2-3 mixed trees with an understory of bushes, ferns and tufts
    let groves = 0, gt = 0
    while (groves < 6 && gt++ < 3000) {
      const a = rnd() * Math.PI * 2, r = 120 + rnd() * 120
      const gx = CX + Math.cos(a) * r, gy = CY + Math.sin(a) * r
      if (Math.hypot(gx - (CX - 30), gy - (CY + 34)) < 110) continue
      let ok = true
      for (let j = 0; j < 12 && ok; j++) {
        const kk = k(gx + Math.cos(j) * 34, gy + Math.sin(j) * 34)
        if (kk !== Kind.Grass) ok = false
      }
      if (!ok || !free(gx, gy, 62)) continue
      const n = 2 + (rnd() < 0.5 ? 1 : 0)
      for (let t = 0; t < n; t++) {
        const ta = a + t * (Math.PI * 2 / n) + rnd() * 0.5, tr = n === 1 ? 0 : 17 + rnd() * 6
        const roll = rnd()
        const type: PropType = roll < 0.25 ? 'pine' : roll < 0.5 ? 'birch' : 'oak'
        P.push({ type, variant: Math.floor(rnd() * (type === 'oak' ? 3 : 2)), x: gx + Math.cos(ta) * tr, y: gy + Math.sin(ta) * tr, r: 6, phase: rnd() * 6.28 })
      }
      {
        const ta = rnd() * Math.PI * 2, tr = 34 + rnd() * 6
        P.push({ type: 'bush', variant: Math.floor(rnd() * 3), x: gx + Math.cos(ta) * tr, y: gy + Math.sin(ta) * tr, r: 8, phase: rnd() * 6.28 })
      }
      for (let t = 0; t < 3; t++) {
        const ta = rnd() * Math.PI * 2, tr = 8 + rnd() * 26
        P.push({ type: 'fern', variant: Math.floor(rnd() * 3), x: gx + Math.cos(ta) * tr, y: gy + Math.sin(ta) * tr, r: 0, phase: rnd() * 6.28 })
      }
      for (let t = 0; t < 6; t++) {
        const ta = rnd() * Math.PI * 2, tr = 14 + rnd() * 26
        P.push({ type: rnd() < 0.2 ? 'flower' : 'tuft', variant: Math.floor(rnd() * 2), x: gx + Math.cos(ta) * tr, y: gy + Math.sin(ta) * tr, r: 0, phase: rnd() * 6.28 })
      }
      groves++
    }
    scatter('shroom', 7, 150, 280, 0, 2, 8)
    scatter('fern', 26, 215, 300, 0, 3, 6) // ferns gather under the forest edge
    // grass in clumps, not confetti: cluster centres with 3-6 tufts each
    for (let cl = 0; cl < 24; cl++) {
      const a = rnd() * Math.PI * 2, r = 40 + rnd() * 230
      const cx = CX + Math.cos(a) * r, cy = CY + Math.sin(a) * r
      const n = 3 + Math.floor(rnd() * 4)
      for (let t = 0; t < n; t++) {
        const x = cx + (rnd() - 0.5) * 16, y = cy + (rnd() - 0.5) * 12
        if (k(x, y) !== Kind.Grass) continue
        P.push({ type: 'tuft', variant: Math.floor(rnd() * 4), x, y, r: 0, phase: rnd() * 6.28 })
      }
    }
    // flower beds in the sun pools
    for (const [px, py, rx, ry] of this.pools) {
      for (let bed = 0; bed < 2; bed++) {
        const bx = px + (rnd() - 0.5) * rx, by = py + (rnd() - 0.5) * ry
        const v = Math.floor(rnd() * 2)
        for (let t = 0; t < 5; t++) {
          const x = bx + (rnd() - 0.5) * 14, y = by + (rnd() - 0.5) * 10
          if (k(x, y) !== Kind.Grass || Math.hypot(x - (CX - 30), y - (CY + 34)) < 16) continue
          P.push({ type: 'flower', variant: v, x, y, r: 0, phase: rnd() * 6.28 })
        }
      }
    }
    // tufts on the stream banks read as reeds
    for (let y = 40; y < WORLD - 40; y += 9) {
      for (const side of [-1, 1]) {
        if (rnd() < 0.45) continue
        const x = streamX(y) + side * (streamHalf(y) + 5 + rnd() * 3)
        if (Math.hypot(x - CX, y - CY) > ARENA_R + 60) continue
        if (k(x, y) !== Kind.Grass && k(x, y) !== Kind.Floor) continue
        P.push({ type: 'tuft', variant: Math.floor(rnd() * 4), x, y, r: 0, phase: rnd() * 6.28 })
      }
    }
    for (const p of P) if (p.r > 0) this.solids.push({ x: p.x, y: p.y, r: p.r })
    // deep-forest props sink into shade with distance past the clearing edge (with a little jitter)
    for (const p of P) {
      const d = Math.hypot(p.x - CX, p.y - CY) - ARENA_R + (hash2(Math.floor(p.x), Math.floor(p.y), 5) - 0.5) * 30
      p.shade = d > 95 ? 2 : d > 35 ? 1 : 0
    }
  }

  kindAt(x: number, y: number): Kind {
    const xi = Math.floor(x), yi = Math.floor(y)
    if (xi < 0 || yi < 0 || xi >= WORLD || yi >= WORLD) return Kind.Floor
    return this.kind[yi * WORLD + xi] as Kind
  }

  isWater(x: number, y: number) { return this.kindAt(x, y) === Kind.Water }

  onStone(x: number, y: number) {
    for (const s of this.stones) if (Math.hypot(s.x - x, s.y - y) < s.r) return true
    return false
  }

  // Ground supports you unless you're over open water.
  supported(x: number, y: number) {
    return !this.isWater(x, y) || this.onStone(x, y)
  }

  // Push a circle out of solids and keep it inside the arena.
  collide(e: { x: number, y: number }, r: number) {
    for (const s of this.solids) {
      const dx = e.x - s.x, dy = e.y - s.y
      const d = Math.hypot(dx, dy), m = s.r + r
      if (d < m && d > 1e-4) {
        e.x = s.x + dx / d * m
        e.y = s.y + dy / d * m
      }
    }
    const dx = e.x - CX, dy = e.y - CY
    const d = Math.hypot(dx, dy)
    if (d > ARENA_R) {
      e.x = CX + dx / d * ARENA_R
      e.y = CY + dy / d * ARENA_R
    }
  }
}
