// Elderstone Rise: ancient overgrown ruins on a rise. Broken wall runs (small boulders in
// courses, gaps where they fell) around mossy flagstone courtyards with irregular edges and grass
// pushing through, a few standing stones, and the Cold Hearth: a ceremonial ring of eight stones
// on a cleared, inlaid floor with ember-coloured accents. The Cinderwake guard fight happens there.
import { landmark } from '../layout'
import { C } from '../palette'
import { BAYER4, hash2 } from '../rng'
import type { PlaceCtx, RegionDef } from './types'

const hearth = landmark('cold_hearth_ring')

// ---- small helpers -------------------------------------------------------------------------
const fade = (t: number) => t * t * (3 - 2 * t)
function vn(x: number, y: number, s: number) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = fade(x - x0), fy = fade(y - y0)
  const a = hash2(x0, y0, s), b = hash2(x0 + 1, y0, s), c = hash2(x0, y0 + 1, s), d = hash2(x0 + 1, y0 + 1, s)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
function distSeg(x: number, y: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(x - (ax + dx * t), y - (ay + dy * t))
}
const bayer = (x: number, y: number) => BAYER4[(x & 3) + (y & 3) * 4]! / 16

// Irregular flagstone: jittered-cell slabs with mossy joints, some slabs gone to grass, grass
// blades and moss specks on top. Returns a palette index, or -1 to leave the grass below.
function slab(x: number, y: number, S: number, seed: number, grassy: number): number {
  const gx = Math.floor(x / S), gy = Math.floor(y / S)
  let d1 = 99, d2 = 99, id = 0, rx = 0, ry = 0
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = gx + i, cy = gy + j
      const px = (cx + 0.15 + hash2(cx, cy, seed) * 0.7) * S, py = (cy + 0.15 + hash2(cx, cy, seed + 1) * 0.7) * S
      // squash vertically a touch so slabs read wider than tall
      const d = Math.hypot(x - px, (y - py) * 1.25)
      if (d < d1) {
        d2 = d1
        d1 = d
        id = hash2(cx, cy, seed + 2)
        rx = x - px
        ry = y - py
      } else if (d < d2) {
        d2 = d
      }
    }
  }
  if (id > 1 - grassy) return -1
  const m = d2 - d1
  const h = hash2(x >> 1, y >> 1, seed + 5)
  if (m < 1.5) return h < 0.25 ? C.green : C.greenD
  let col = id < 0.42 ? C.grey2 : id < 0.88 ? C.grey3 : C.grey4
  // lit top-left lip, shaded bottom-right lip
  if (m < 3.4) col = rx + ry > 0 ? (col === C.grey2 ? C.grey3 : C.grey4) : (col === C.grey4 ? C.grey3 : C.grey2)
  // moss growing over some slabs
  if (id > 0.7 && h < 0.2 + (id - 0.7)) col = h < 0.18 ? C.green : C.greenD
  else if (h > 0.97) col = C.greenL
  return col
}

// A flagstone courtyard: elliptical, edges eaten by noise and dithered into the grass.
function courtyard(c: PlaceCtx, cx: number, cy: number, rx: number, ry: number, seed: number, grassy = 0.1, S = 12) {
  c.paint(cx, cy, rx * 1.15, ry * 1.15, (x, y, d0) => {
    const d = d0 * 1.15
    const e = d + (vn(x / 9, y / 9, seed) - 0.5) * 0.36 + (vn(x / 3, y / 3, seed + 3) - 0.5) * 0.1
    if (e > 1) return -1
    if (c.pathDist(x, y) < 1) return -1
    if (e > 0.8 && bayer(x, y) < (e - 0.8) * 4) return -1
    return slab(x, y, S, seed, grassy * 0.5 + Math.max(0, e - 0.72) * 0.45)
  })
}

// Foundation strip under a wall run: stippled stone showing through the gaps in the courses.
function footing(c: PlaceCtx, ax: number, ay: number, bx: number, by: number, w = 5) {
  const mx = (ax + bx) / 2, my = (ay + by) / 2, L = Math.hypot(bx - ax, by - ay) / 2 + w + 2
  c.paint(mx, my, L, L, (x, y) => {
    const d = distSeg(x, y, ax, ay, bx, by)
    if (d > w || c.pathDist(x, y) < 1) return -1
    const h = hash2(x, y, 77)
    if (d > w - 1.5 && h < 0.5) return -1
    return h < 0.18 ? C.greenD : h < 0.45 ? C.grey4 : C.grey3
  })
}

// A broken wall run: small boulders in a course, a few fallen (rubble), corner posts at the ends.
function wall(c: PlaceCtx, ax: number, ay: number, bx: number, by: number, o: { gaps?: number[], posts?: boolean | 'a' | 'b', step?: number } = {}) {
  const len = Math.hypot(bx - ax, by - ay), step = o.step ?? 12
  const n = Math.max(1, Math.round(len / step))
  const dx = (bx - ax) / len, dy = (by - ay) / len
  footing(c, ax, ay, bx, by)
  for (let k = 0; k <= n; k++) {
    const t = k / n
    const x = ax + (bx - ax) * t + (c.rng() - 0.5) * 2, y = ay + (by - ay) * t + (c.rng() - 0.5) * 2
    if (o.gaps?.some(g => Math.abs(k - g) < 0.6 || (k - g > 0 && k - g < 1.6 && g % 1 !== 0))) {
      // fallen: a flat slab and a tuft where the course broke
      if (c.rng() < 0.7) c.add('rubble', x + (c.rng() - 0.5) * 6, y + (c.rng() - 0.5) * 6, { variant: k % 2 })
      c.place('tuft', x + 3, y + 4, 0, undefined, { variant: k % 4 })
      continue
    }
    const post = (k === 0 && (o.posts === true || o.posts === 'a')) || (k === n && (o.posts === true || o.posts === 'b'))
    if (post) c.place('pillar', x, y, 0, undefined, { variant: 2 })
    else c.place('rock', x, y, 0, undefined, { variant: Math.floor(c.rng() * 3) })
    // the odd fern or bush grown into the course
    if (c.rng() < 0.22) c.place('fern', x - dy * 9 * (c.rng() < 0.5 ? 1 : -1), y + dx * 9, 0, undefined, { variant: k % 3 })
    else if (c.rng() < 0.05) c.place('bush', x + dy * 11, y - dx * 11, 6, undefined, { variant: k % 3 })
  }
}

// A standing stone with a skirt of grass and a flat slab at its foot.
function standing(c: PlaceCtx, x: number, y: number, v: number) {
  if (!c.place('pillar', x, y, 6, undefined, { variant: v })) return
  c.add('stone', x + 6, y + 15, { variant: v })
  for (let k = 0; k < 3; k++) c.place('tuft', x + (c.rng() - 0.5) * 34, y + 8 + c.rng() * 12, 0, undefined, { variant: k })
  if (c.rng() < 0.7) c.place('fern', x - 15, y + 9, 0, undefined, { variant: v })
}

export const elderstone: RegionDef = {
  id: 'elderstone',
  name: 'Elderstone Rise',
  mapColor: C.grey2,
  ground: {
    tones: [C.greenD, C.green, C.green, C.greenL],
    bias: -0.03,
    sunPools: 2,
    glyphDensity: 0.42,
    flecks: [[C.grey2, 0.002], [C.grey3, 0.003], [C.greenL, 0.003]]
    // no noise patches: the courtyards are painted by hand in decorate()
  },
  propShade: 0,
  props: [
    // loose rubble and the odd lone boulder, far fewer than the engine pass had
    { mode: 'clump', clumpsPer100k: 2.4, perClump: [2, 4], radius: 16, mix: { rock: 1 }, minSep: 70, understory: { fern: 2, tuft: 3 } },
    { mode: 'scatter', prop: 'oak', per10k: 0.16, minSep: 80 },
    { mode: 'scatter', prop: 'bush', per10k: 0.3, minSep: 28 },
    { mode: 'scatter', prop: 'stump', per10k: 0.08, minSep: 30 },
    { mode: 'scatter', prop: 'fern', per10k: 0.9, minSep: 8, near: 'rock' },
    { mode: 'scatter', prop: 'fern', per10k: 0.7, minSep: 8, near: 'rockB' },
    { mode: 'scatter', prop: 'flower', per10k: 0.6, minSep: 12 },
    { mode: 'clump', clumpsPer100k: 7, perClump: [3, 5], radius: 9, mix: { tuft: 1 }, minSep: 0 }
  ],
  enemies: { maxAlive: 4, respawnS: 16, groupSize: [2, 3], table: { goblin: 0.8, wolf: 0.2 }, avoid: [[hearth.x, hearth.y, 120]] },
  decorate(c) {
    const { x: hx, y: hy } = hearth

    // ============================================================ the Cold Hearth
    // Floor: radial-sectored slabs inside r 50, a scorched apron out to r 70. Ember accents:
    // a dashed inlay ring at r 33, eight glowing spokes toward the stones, a cinder disc at the
    // centre. Everything inside the ring stays flat and walkable.
    c.paint(hx, hy, 72, 72, (x, y, d0) => {
      const r = d0 * 72, a = Math.atan2(y - hy, x - hx)
      const ang = ((a / (Math.PI * 2)) + 1) % 1
      const wob = (vn(x / 7, y / 7, 41) - 0.5) * 7
      const rr = r + wob
      if (rr > 66) return -1
      // scorched apron, dithered out into the grass
      if (rr > 51) {
        if (c.pathDist(x, y) < 1) return -1
        const k = (rr - 51) / 15
        if (bayer(x, y) < k * 0.9) return -1
        const h = hash2(x, y, 43)
        return h < 0.5 ? C.brownD : h < 0.8 ? C.grey4 : h < 0.93 ? C.greenD : C.brown
      }
      // eight spokes (the stones sit at k*45deg, the west one missing: its spoke is the way in)
      const sp = Math.abs(((ang * 8 + 0.5) % 1) - 0.5) * r * Math.PI * 2 / 8
      if (r > 11 && r < 49 && sp < 1.6) {
        const h = hash2(x, y, 47)
        return h < 0.18 ? C.orange : h < 0.55 ? C.rust : C.brownD
      }
      // inlay ring of dashes
      if (r > 31 && r < 35) {
        const dash = Math.floor(ang * 32) % 2
        if (dash === 0) return hash2(x, y, 49) < 0.2 ? C.amber : r > 32 && r < 34 ? C.rust : C.brownD
        return C.grey4
      }
      // cinder disc round the shrine
      if (r < 11) {
        const h = hash2(x, y, 51)
        return r < 8 ? (h < 0.12 ? C.rust : h < 0.3 ? C.brownD : C.ink) : h < 0.35 ? C.brownD : C.grey4
      }
      const s0 = slab(x, y, 11, 53, 0.02)
      if (s0 === -1) return C.grey4
      const s = s0 === C.grey3 && hash2(x >> 3, y >> 3, 57) < 0.6 ? C.grey2 : s0
      // slabs near the rim of the floor weather toward moss
      if (rr > 44 && (s === C.grey2 || s === C.grey3) && hash2(x, y, 55) < (rr - 44) * 0.08) return C.greenD
      return s
    })
    // eight standing stones on a circle, the west one missing
    for (let k = 0; k < 8; k++) {
      if (k === 4) continue
      const a = k / 8 * Math.PI * 2
      c.add('pillar', hx + Math.cos(a) * 58, hy + Math.sin(a) * 58, { variant: k % 2 })
    }
    // embers lift off the cold hearth
    // the hearth is cold but not dead: an amber glow that wavers like banked coals
    c.light(hx, hy, { color: C.amber, radius: 52, intensity: 0.7, pulse: 0.15, hz: 0.2, flicker: 0.35 })
    c.firefly(hx, hy - 4, 9, C.orange, { height: [3, 26], spread: [16, 12] })
    c.firefly(hx + 40, hy - 24, 3, C.amber)
    c.firefly(hx - 30, hy + 36, 3, C.orange)
    c.reserve(hx, hy, 84, true)

    // a crescent of broken wall hugging the back of the Hearth (east), open at the paths
    for (let k = -5; k <= 5; k++) {
      if (k === 0 || k === 3) continue
      const a = k * 0.17
      const x = hx + Math.cos(a) * 128, y = hy + Math.sin(a) * 128
      c.place(k % 4 === 0 ? 'pillar' : 'rock', x, y, 0, undefined, { variant: k % 4 === 0 ? 2 : Math.abs(k) % 2 })
      if (k % 2 === 0) c.place('fern', x + 9, y + 3, 0)
    }

    // ============================================================ the approach from the west
    // two flanking wall runs and a flagged forecourt either side of the road
    courtyard(c, 1552, 926, 62, 40, 11, 0.12)
    wall(c, 1486, 884, 1590, 876, { gaps: [3.5, 6.5], posts: 'a' })
    wall(c, 1500, 972, 1586, 986, { gaps: [2, 5], posts: 'a' })

    // ============================================================ north-west court
    courtyard(c, 1470, 814, 62, 36, 13, 0.14)
    wall(c, 1404, 780, 1534, 776, { gaps: [4.5, 5.5, 9], posts: true })
    wall(c, 1404, 780, 1400, 844, { gaps: [2.5], posts: 'a' })
    wall(c, 1536, 782, 1540, 820, { gaps: [1.5], posts: 'a' })
    standing(c, 1456, 822, 1)

    // ============================================================ north-east: a stone circle gone astray
    courtyard(c, 1756, 822, 52, 32, 17, 0.2)
    for (let k = 0; k < 6; k++) {
      const a = 0.4 + k / 6 * Math.PI * 2
      if (k === 2) continue
      standing(c, 1756 + Math.cos(a) * 44, 822 + Math.sin(a) * 27, k % 2)
    }
    wall(c, 1800, 790, 1826, 816, { gaps: [1.5], posts: 'b' })

    // ============================================================ south-east court
    courtyard(c, 1738, 1004, 66, 38, 19, 0.12)
    wall(c, 1670, 1040, 1806, 1036, { gaps: [3, 4, 8.5], posts: true })
    wall(c, 1806, 1036, 1808, 976, { gaps: [2.5], posts: 'a' })
    wall(c, 1680, 972, 1716, 966, { gaps: [1.5] })
    standing(c, 1730, 1008, 0)

    // ============================================================ south-west court
    courtyard(c, 1452, 1020, 58, 34, 23, 0.16)
    wall(c, 1394, 1054, 1508, 1058, { gaps: [3, 7], posts: true })
    wall(c, 1394, 1054, 1398, 994, { gaps: [3.5], posts: 'a' })
    standing(c, 1476, 1008, 1)

    // ============================================================ fallen columns
    // one in each court and where the stray circle lost its stone, each with its spill of rubble
    // (fixed spots and phases: they take no dice, so the rest of the Rise keeps its layout)
    for (const [x, y] of [[1484, 806], [1764, 1016], [1436, 1030], [1532, 944], [1722, 846]] as [number, number][]) {
      if (!c.place('column', x, y, 3, undefined, { variant: 0, phase: 0 })) continue
      c.place('rubble', x + 22, y + 5, 0, undefined, { variant: 0, phase: 0 })
      c.place('rubble', x - 20, y - 7, 0, undefined, { variant: 1, phase: 0 })
    }

    // ============================================================ scraps of old paving in the grass
    for (const [x, y, rx, ry, s] of [
      [1352, 892, 20, 12, 61], [1650, 790, 24, 14, 63], [1890, 920, 16, 22, 65], [1560, 1100, 28, 14, 67],
      [1840, 880, 18, 12, 69], [1640, 1150, 22, 12, 71], [1330, 870, 12, 9, 73]
    ] as [number, number, number, number, number][]) {
      if (c.inside(x, y)) courtyard(c, x, y, rx, ry, s, 0.3, 10)
    }
    // a few lone standing stones out in the grass, each with its tuft skirt
    for (const [x, y, v] of [[1870, 960, 0], [1340, 980, 1], [1700, 760, 0], [1660, 1120, 1], [1520, 1130, 0]] as [number, number, number][]) {
      if (c.inside(x, y)) standing(c, x, y, v)
    }
  }
}
