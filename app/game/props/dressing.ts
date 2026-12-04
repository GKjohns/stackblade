// Dressing props at native scale: reeds and lily pads for the marsh, a clipped hedge, worked
// stone for the ruins (standing stones, a broken pillar, a fallen column, rubble), the camp's
// fire pit and bedroll, and a white flower.
import { EM } from '../enemyMats'
import { hash3 } from '../rng'
import { VoxelBuilder, type VoxelModel } from '../voxel'

// Cattails: thin leaning stalks, brown heads on the tall ones. kind 0 tall, 1 medium, 2 leaves only.
export function reed(seed: number, kind = 0): VoxelModel {
  const W = 13, N = kind === 0 ? 24 : kind === 1 ? 19 : 14, c = (W - 1) / 2
  const b = new VoxelBuilder(W, W, N)
  const stalks = kind === 2 ? 5 : 4, heads = kind === 0 ? 2 : kind === 1 ? 1 : 0
  for (let k = 0; k < stalks; k++) {
    const a = seed * 2.4 + k * (Math.PI * 2 / stalks) + hash3(k, seed, 0) * 0.8
    const r0 = 1 + hash3(k, seed, 1) * 1.6, lean = 0.05 + hash3(k, seed, 2) * 0.09
    const top = N - 7 - Math.floor(hash3(k, seed, 3) * 5) + (k < heads ? 2 : 0)
    let x = 0, y = 0
    for (let z = 0; z <= top; z++) {
      x = c + Math.cos(a) * (r0 + z * lean)
      y = c + Math.sin(a) * (r0 + z * lean)
      b.set(x, y, z, z > top * 0.55 ? EM.reedL : EM.reed)
    }
    if (k < heads) {
      // the head: a fat brown spindle with a bare spike above it
      for (let z = top + 1; z <= top + 4 && z < N; z++) {
        b.set(x, y, z, EM.cattail)
        b.set(x + 1, y, z, EM.cattail)
      }
      b.set(x, y, Math.min(N - 1, top + 5), EM.reedL)
      b.set(x, y, Math.min(N - 1, top + 6), EM.reedL)
    } else {
      // a blade: the tip bends over
      for (let s = 1; s <= 3; s++) b.set(x + Math.cos(a) * s, y + Math.sin(a) * s, top - (s > 1 ? 1 : 0), EM.reedL)
    }
  }
  b.box(c - 1, c - 1, 0, c + 1, c + 1, 1, EM.reed)
  return b.build(`reed${seed}_${kind}`)
}

// Lily pads: flat discs with a notch. kind 0 one pad, 1 two small ones, 2 a pad with a blossom.
export function lily(seed: number, kind = 0): VoxelModel {
  const W = 13, c = (W - 1) / 2
  const b = new VoxelBuilder(W, W, 3)
  const pad = (px: number, py: number, r: number, notch: number) => {
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        const dx = x - px, dy = y - py, d = Math.hypot(dx, dy)
        if (d > r) continue
        const da = Math.abs(((Math.atan2(dy, dx) - notch + Math.PI * 3) % (Math.PI * 2)) - Math.PI)
        if (d > 0.8 && da < 0.34) continue
        b.set(x, y, 0, EM.lily, d > r - 1.1 ? -1 : d < 1.2 ? 1 : 0)
      }
    }
  }
  if (kind === 1) {
    pad(c - 2.2, c - 1.2, 2.7, seed * 1.3)
    pad(c + 2.6, c + 1.8, 2.1, seed * 2.9 + 2)
  } else pad(c, c, kind === 2 ? 3.6 : 4.1, seed * 1.7)
  if (kind === 2) {
    b.box(c - 1, c, 1, c + 1, c, 1, EM.petalW)
    b.box(c, c - 1, 1, c, c + 1, 1, EM.petalW)
    b.set(c, c, 2, EM.petalC)
  }
  return b.build(`lily${seed}_${kind}`)
}

// A length of clipped box hedge: straight sides, square ends, a flat pale top with a trimmed
// edge. dir 0 runs east-west, 1 north-east, 2 north-south, 3 south-east; 20 px long so that
// segments planted 14 px apart close up into one wall.
export function hedge(dir: number, seed = 1): VoxelModel {
  const W = 30, N = 14, c = (W - 1) / 2
  const b = new VoxelBuilder(W, W, N)
  const th = -dir * Math.PI / 4, ca = Math.cos(th), sa = Math.sin(th)
  const HL = 10, HW = 5.2
  for (let z = 0; z < N; z++) {
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        const u = (x - c) * ca + (y - c) * sa, v = -(x - c) * sa + (y - c) * ca
        const au = Math.abs(u), av = Math.abs(v)
        const inset = z === N - 1 ? 1 : z === 0 ? 0.6 : 0 // bevelled top edge, tucked-in foot
        if (au > HL - inset || av > HW - inset) continue
        const skin = au > HL - inset - 1.2 || av > HW - inset - 1.2 || z >= N - 2
        if (!skin) {
          b.set(x, y, z, EM.hedge)
          continue
        }
        // clipped leaves: small tone clusters, never holes
        const cl = hash3(Math.floor(x / 2), Math.floor(y / 2), Math.floor(z / 2), seed + dir)
        const top = z >= N - 2
        b.set(x, y, z, top ? EM.hedgeTop : EM.hedge, cl < 0.25 ? -1 : cl > 0.7 ? 1 : 0)
      }
    }
  }
  return b.build(`hedge${dir}`)
}

// Worked stone. kind 0: a tall standing stone with a carved band; 1: a squat one with a slanted
// top; 2: a squared pillar on a plinth, snapped off.
export function pillar(seed: number, kind = 0): VoxelModel {
  const W = 20, N = kind === 0 ? 36 : kind === 1 ? 26 : 24, c = (W - 1) / 2
  const b = new VoxelBuilder(W, W, N)
  if (kind === 2) {
    b.box(c - 5.5, c - 5.5, 0, c + 5.5, c + 5.5, 2, EM.menhirD)
    for (let y = Math.ceil(c - 4); y <= c + 4; y++) {
      for (let x = Math.ceil(c - 4); x <= c + 4; x++) {
        // the break runs diagonally across the shaft
        const top = 15 + Math.round(((x - c) * 0.7 + (y - c) * 0.5) * 0.8 + hash3(x, y, 0, seed) * 2.5)
        const flute = (Math.abs(y - c) > 3 && x % 2 === 0) || (Math.abs(x - c) > 3 && y % 2 === 0)
        for (let z = 3; z <= Math.min(N - 1, top); z++) b.set(x, y, z, flute || z === 3 ? EM.menhirD : EM.menhir)
      }
    }
  } else {
    const tall = kind === 0
    const rx0 = tall ? 5 : 6.4, ry0 = tall ? 3.6 : 4.4, lean = tall ? 0.05 : -0.04
    for (let z = 0; z < N; z++) {
      const t = z / (N - 1)
      const taper = 1 - t * (tall ? 0.34 : 0.22) + (z < 3 ? (3 - z) * 0.08 : 0)
      const rx = rx0 * taper, ry = ry0 * taper
      const ox = c + z * lean
      for (let y = 0; y < W; y++) {
        for (let x = 0; x < W; x++) {
          const dx = (x - ox) / rx, dy = (y - c) / ry
          // squarish section (a slab, not a cone)
          if (dx * dx * dx * dx + dy * dy * dy * dy > 1) continue
          // slanted / chipped top
          if (z > N - 2 - ((x - ox) * (tall ? 0.5 : 0.9) + rx) * 0.45 - hash3(x, y, 1, seed) * 1.2) continue
          const band = tall && (z === N - 12 || z === N - 15)
          const crack = Math.abs((x - ox) + Math.sin(z * 0.5 + seed) * 1.6 - 1.5) < 0.6 && z > 5 && z < N - 9
          b.set(x, y, z, band || crack ? EM.menhirD : EM.menhir)
        }
      }
    }
  }
  b.speckle(EM.menhir, seed, 0.1)
  // moss creeping up from the foot, lichen higher
  for (let z = 0; z < N; z++) {
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        if (b.get(x, y, z) !== EM.menhir) continue
        const h = hash3(Math.floor(x / 3), Math.floor(y / 3), Math.floor(z / 3), seed + 4)
        if (z < 7 && h < 0.5 - z * 0.06) b.set(x, y, z, EM.moss)
        else if (hash3(x, y, z, seed + 6) < 0.02) b.set(x, y, z, EM.lichen)
      }
    }
  }
  return b.build(`pillar${seed}_${kind}`)
}

// A fallen fluted column lying east-west, snapped into two drums.
export function column(seed: number): VoxelModel {
  const W = 34, N = 11, cy = (W - 1) / 2, R = 4.6
  const b = new VoxelBuilder(W, W, N)
  for (let x = 4; x <= 29; x++) {
    if (x === 17 || x === 18) continue // the break
    const second = x > 18
    const oy = second ? 2.4 : 0, cz = second ? 3.6 : 4.4
    const end = x === 4 || x === 16 || x === 19 || x === 29
    for (let y = 0; y < W; y++) {
      for (let z = 0; z < N; z++) {
        const dy = y - cy - oy - (second ? (x - 19) * 0.12 : 0), dz = z - cz
        const d = Math.hypot(dy, dz)
        if (d > R) continue
        const a = Math.atan2(dz, dy)
        b.set(x, y, z, end ? (d < 2 ? EM.menhirD : EM.menhir) : Math.sin(a * 8) > 0.5 ? EM.menhirD : EM.menhir)
      }
    }
  }
  b.speckle(EM.menhir, seed, 0.08)
  for (let x = 5; x <= 28; x++) {
    for (let y = 0; y < W; y++) {
      if (hash3(Math.floor(x / 4), Math.floor(y / 3), 0, seed) > 0.4) continue
      for (let z = N - 1; z > 5; z--) {
        if (b.get(x, y, z)) {
          b.set(x, y, z, EM.moss, hash3(x, y, 1, seed) < 0.3 ? 1 : 0)
          break
        }
      }
    }
  }
  return b.build(`column${seed}`)
}

// Low rubble: a handful of broken blocks. kind 1 adds a column drum standing on end.
export function rubble(seed: number, kind = 0): VoxelModel {
  const W = 24, N = 8, c = (W - 1) / 2
  const b = new VoxelBuilder(W, W, N)
  const n = 5 + (seed % 2)
  for (let k = 0; k < n; k++) {
    const a = seed * 1.7 + k * 2.4, r = k === 0 && kind === 0 ? 0 : 3 + hash3(k, seed, 1) * 5.5
    const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r * 0.8
    const sx = 1.2 + hash3(k, seed, 2) * 1.8, sy = 1 + hash3(k, seed, 3) * 1.6, hgt = 1 + Math.floor(hash3(k, seed, 4) * 3.4)
    const m = hash3(k, seed, 5) < 0.3 ? EM.menhirD : EM.menhir
    b.box(Math.round(x - sx), Math.round(y - sy), 0, Math.round(x + sx), Math.round(y + sy), hgt, m)
  }
  if (kind === 1) {
    for (let z = 0; z <= 5; z++) {
      for (let y = 0; y < W; y++) {
        for (let x = 0; x < W; x++) {
          const d = Math.hypot(x - c, y - c)
          if (d > 4.3) continue
          b.set(x, y, z, z === 5 ? (d < 1.6 ? EM.menhirD : EM.menhir) : Math.sin(Math.atan2(y - c, x - c) * 8) > 0.4 ? EM.menhirD : EM.menhir)
        }
      }
    }
  }
  b.speckle(EM.menhir, seed, 0.1)
  for (let i = 0; i < 10; i++) {
    const x = Math.round(c + (hash3(i, seed, 7) - 0.5) * 16), y = Math.round(c + (hash3(i, seed, 8) - 0.5) * 12)
    for (let z = N - 1; z >= 0; z--) {
      if (b.get(x, y, z)) {
        b.set(x, y, z, EM.moss)
        break
      }
    }
  }
  return b.build(`rubble${seed}_${kind}`)
}

// The camp's fire pit: a ring of stones round a bed of ash, two charred logs, a last ember or two.
export function firepit(): VoxelModel {
  const W = 30, N = 4, c = (W - 1) / 2
  const b = new VoxelBuilder(W, W, N)
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const d = Math.hypot(x - c, y - c)
      if (d > 9.6 || (d > 8.4 && hash3(x, y, 0, 3) < 0.5)) continue
      const h = hash3(x, y, 1, 3)
      b.set(x, y, 0, h < 0.2 ? EM.char : EM.ash, h > 0.8 ? 1 : h < 0.4 ? -1 : 0)
    }
  }
  b.capsule(c - 5, c - 2, 1, c + 5, c + 2.5, 1, 1.5, 1.3, EM.char)
  b.capsule(c - 3.5, c + 4, 1, c + 3, c - 4.5, 2, 1.4, 1.2, EM.char)
  for (const [dx, dy, z] of [[1, 0, 3], [-2, 1, 2], [3, -3, 2], [0, 5, 0], [-5, -3, 0]] as [number, number, number][]) b.set(c + dx, c + dy, z, EM.ember)
  // low stones, set apart, so the ash shows between and over them
  for (let k = 0; k < 9; k++) {
    const a = k / 9 * Math.PI * 2 + 0.2, r = 11.6 + hash3(k, 1, 1) * 0.8
    const s = 1.7 + hash3(k, 2, 1) * 0.7
    b.ellipsoid(c + Math.cos(a) * r, c + Math.sin(a) * r, 0, s, s * 0.9, 1.6 + hash3(k, 3, 1) * 0.9, k % 3 === 0 ? EM.rockD : EM.rock)
  }
  return b.build('firepit')
}

// A bedroll laid out at an angle: canvas mat, a blue blanket folded back, a rolled pillow.
export function bedroll(): VoxelModel {
  const W = 30, N = 4, c = (W - 1) / 2
  const b = new VoxelBuilder(W, W, N)
  const th = -0.42, ca = Math.cos(th), sa = Math.sin(th)
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const u = (x - c) * ca + (y - c) * sa, v = -(x - c) * sa + (y - c) * ca
      if (Math.abs(u) > 11 || Math.abs(v) > 4.6) continue
      if (Math.abs(u) > 10 && Math.abs(v) > 3.6) continue // rounded corners
      b.set(x, y, 0, EM.canvas)
      // blanket over the foot two thirds, its edge folded back
      if (u > -3.5) {
        b.set(x, y, 1, Math.abs(Math.round(u)) % 5 === 0 ? EM.gRag : EM.blanket)
        if (u < -1.5) b.set(x, y, 2, EM.blanket, 1)
      }
      // the pillow roll at the head
      if (u < -7.5 && Math.abs(v) < 4) {
        const d = Math.abs(u + 9.2)
        if (d < 1.8) for (let z = 1; z <= (d < 0.9 ? 3 : 2); z++) b.set(x, y, z, Math.abs(Math.round(v)) === 2 ? EM.gLeather : EM.canvas, 1)
      }
    }
  }
  return b.build('bedroll')
}

// White flowers on a grass tuft. kind 0: a daisy (white cross, gold eye); 1: two snowdrops.
export function whiteFlower(seed: number, kind = 0): VoxelModel {
  const b = new VoxelBuilder(9, 9, 9)
  const blades = 4
  for (let k = 0; k < blades; k++) {
    const a = seed * 3 + k * (Math.PI * 2 / blades) + hash3(k, seed, 0) * 0.6
    const lean = 0.35 + hash3(k, seed, 1) * 0.25, hgt = 3 + Math.floor(hash3(k, seed, 2) * 3)
    for (let z = 0; z < hgt; z++) b.set(4 + Math.cos(a) * (0.8 + z * lean), 4 + Math.sin(a) * (0.8 + z * lean), z, z > hgt - 3 ? EM.reedL : EM.reed)
  }
  b.box(3, 3, 0, 5, 5, 1, EM.reed)
  if (kind === 0) {
    b.box(4, 4, 0, 4, 4, 6, EM.reed)
    b.box(3, 4, 7, 5, 4, 7, EM.petalW)
    b.box(4, 3, 7, 4, 5, 7, EM.petalW)
    b.set(4, 4, 8, EM.petalC)
  } else {
    for (const [x, y, h] of [[3, 3, 7], [6, 5, 5]] as [number, number, number][]) {
      b.box(x, y, 0, x, y, h - 1, EM.reed)
      b.box(x - 1, y, h, x, y + 1, h + 1, EM.petalW)
    }
  }
  return b.build(`flowerW${seed}_${kind}`)
}
