// Every model is generated in code from voxel primitives — no image assets.
// Local +y is the front of every actor model.
import { MAT } from './palette'
import { hash3 } from './rng'
import { VoxelBuilder, type VoxelModel } from './voxel'

// ---------- props ----------

export function oakTree(seed: number): VoxelModel {
  const W = 36, N = 52
  const b = new VoxelBuilder(W, W, N)
  const c = (W - 1) / 2
  const trunkTop = 26
  // trunk with flared roots
  b.cylinder(c, c, 0, trunkTop, z => z < 3 ? 4.2 - z * 0.6 : z < 8 ? 2.6 : 2.3, MAT.bark)
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + seed
    for (let r = 2; r < 7; r++) {
      b.set(c + Math.cos(a) * r, c + Math.sin(a) * r, 0, MAT.bark)
      b.set(c + Math.cos(a) * r + 0.6, c + Math.sin(a) * r, 0, MAT.bark)
      if (r < 4) b.set(c + Math.cos(a) * r, c + Math.sin(a) * r, 1, MAT.bark)
    }
  }
  // two branches reaching into the canopy
  for (let k = 0; k < 2; k++) {
    const a = seed * 2.1 + k * Math.PI
    for (let t = 0; t < 8; t++) {
      b.cylinder(c + Math.cos(a) * t, c + Math.sin(a) * t, 16 + t, 17 + t, 1.2, MAT.bark)
    }
  }
  b.speckle(MAT.bark, seed, 0.2)
  // canopy: lumpy union of blobs, eroded at the surface into leaf clumps
  const blobs: [number, number, number, number][] = [[c, c, 30, 12.5]]
  for (let k = 0; k < 6; k++) {
    const a = seed * 1.7 + k * (Math.PI * 2 / 6)
    const r = 6 + hash3(k, seed, 1) * 3
    blobs.push([c + Math.cos(a) * r, c + Math.sin(a) * r, 24 + hash3(k, seed, 2) * 11, 7 + hash3(k, seed, 3) * 2.5])
  }
  blobs.push([c, c, 39, 8])
  for (const [bx, by, bz, br] of blobs) {
    b.ellipsoid(bx, by, bz, br, br, br * 0.78, (x, y, z, d) => {
      const clump = hash3(Math.floor(x / 3), Math.floor(y / 3), Math.floor(z / 3), seed)
      if (d > 0.62 && clump < 0.32) return 0
      if (d > 0.85 && hash3(x, y, z, seed + 9) < 0.35) return 0
      return MAT.leaf
    })
  }
  // clustered tone jitter: leaf clumps read as groups, not noise
  for (let z = 0; z < N; z++) {
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        const i = b.idx(x, y, z)
        if (b.mat[i] !== MAT.leaf) continue
        const cl = hash3(Math.floor((x + 1) / 4), Math.floor((y + 2) / 4), Math.floor(z / 4), seed + 5)
        b.jit[i] = cl < 0.25 ? -1 : cl > 0.85 ? 1 : 0
      }
    }
  }
  return b.build(`oak${seed}`)
}

export function pineTree(seed: number): VoxelModel {
  const W = 26, N = 54
  const b = new VoxelBuilder(W, W, N)
  const c = (W - 1) / 2
  b.cylinder(c, c, 0, 40, z => z < 2 ? 2.8 : 1.6, MAT.bark)
  b.speckle(MAT.bark, seed, 0.2)
  const tiers = 5
  for (let z = 8; z < N; z++) {
    const f = (z - 8) / (N - 8)
    const tierF = ((z - 8) / ((N - 8) / tiers)) % 1
    const r = (1 - f) * 12 * (0.55 + 0.45 * (1 - tierF)) + 0.8
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        const dx = x - c, dy = y - c
        const a = Math.atan2(dy, dx)
        const rr = r * (0.88 + 0.12 * Math.sin(a * 7 + z * 0.9 + seed))
        if (dx * dx + dy * dy <= rr * rr) {
          // inner shells darker
          const edge = Math.sqrt(dx * dx + dy * dy) / Math.max(rr, 0.1)
          b.set(x, y, z, MAT.pine, edge > 0.8 && tierF < 0.35 ? 1 : 0)
        }
      }
    }
  }
  return b.build(`pine${seed}`)
}

export function bush(seed: number): VoxelModel {
  const b = new VoxelBuilder(18, 18, 12)
  const c = 8.5
  for (let k = 0; k < 5; k++) {
    const a = seed + k * 1.3
    const r = k === 0 ? 0 : 3.5
    b.ellipsoid(c + Math.cos(a) * r, c + Math.sin(a) * r, 3, 5.2, 5.2, 6.5, (x, y, z, d) => {
      if (d > 0.7 && hash3(x, y, z, seed) < 0.3) return 0
      return z >= 0 ? MAT.leafB : 0
    })
  }
  b.speckle(MAT.leafB, seed + 3, 0.15)
  // berries on the outer shell
  for (let i = 0; i < 9; i++) {
    const a = hash3(i, seed, 1) * Math.PI * 2
    const z = 3 + Math.floor(hash3(i, seed, 2) * 6)
    for (let r = 9; r > 0; r -= 0.5) {
      const x = Math.round(c + Math.cos(a) * r), y = Math.round(c + Math.sin(a) * r)
      if (b.get(x, y, z)) {
        b.set(x, y, z, MAT.berry)
        b.set(x, y, z + 1, MAT.berry)
        break
      }
    }
  }
  return b.build(`bush${seed}`)
}

export function rock(seed: number, big = false): VoxelModel {
  const W = big ? 24 : 16, N = big ? 15 : 10
  const b = new VoxelBuilder(W, W, N)
  const c = (W - 1) / 2
  const rx = big ? 10 : 6.5, ry = big ? 8.5 : 5.5, rz = big ? 13 : 8.5
  b.ellipsoid(c, c, 0, rx, ry, rz, (x, y, z) => {
    const n = hash3(Math.floor(x / 2), Math.floor(y / 2), Math.floor(z / 2), seed)
    const dx = (x - c) / rx, dy = (y - c) / ry, dz = z / rz
    const d = dx * dx + dy * dy + dz * dz + (n - 0.5) * 0.35
    return d <= 0.95 ? MAT.rock : 0
  })
  b.speckle(MAT.rock, seed, 0.12)
  // moss caps on the upward-facing surface
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      for (let z = N - 1; z >= 0; z--) {
        if (b.get(x, y, z)) {
          const m = hash3(Math.floor(x / 3), Math.floor(y / 3), 0, seed + 4)
          if (m < 0.45 && z > rz * 0.45) b.set(x, y, z, MAT.moss, hash3(x, y, z, 1) < 0.3 ? 1 : 0)
          break
        }
      }
    }
  }
  return b.build(`rock${big ? 'B' : ''}${seed}`)
}

export function steppingStone(seed: number): VoxelModel {
  const b = new VoxelBuilder(14, 14, 4)
  b.ellipsoid(6.5, 6.5, 0, 6, 5.2, 4.2, (x, y, z) => hash3(x >> 1, y >> 1, z, seed) < 0.08 ? 0 : MAT.stone)
  b.speckle(MAT.stone, seed, 0.15)
  for (let i = 0; i < 6; i++) {
    const x = 3 + Math.floor(hash3(i, seed, 1) * 8), y = 3 + Math.floor(hash3(i, seed, 2) * 8)
    for (let z = 3; z >= 0; z--) {
      if (b.get(x, y, z)) {
        b.set(x, y, z, MAT.moss)
        break
      }
    }
  }
  return b.build(`stone${seed}`)
}

export function grassTuft(seed: number, flower = 0): VoxelModel {
  const b = new VoxelBuilder(9, 9, 8)
  const blades = 5
  for (let k = 0; k < blades; k++) {
    const a = seed * 3 + k * (Math.PI * 2 / blades) + hash3(k, seed, 0) * 0.6
    const lean = 0.35 + hash3(k, seed, 1) * 0.25
    const hgt = 4 + Math.floor(hash3(k, seed, 2) * 4)
    for (let z = 0; z < hgt; z++) {
      const r = 0.8 + z * lean
      const x = 4 + Math.cos(a) * r, y = 4 + Math.sin(a) * r
      const m = z > hgt - 3 ? MAT.grassB : MAT.grass
      b.set(x, y, z, m)
      b.set(x + (Math.cos(a) > 0 ? -1 : 1) * 0.6, y, z, m)
    }
  }
  b.box(3, 3, 0, 5, 5, 1, MAT.grass)
  if (flower) {
    const m = flower === 1 ? MAT.petal : MAT.petalB
    b.box(3, 4, 0, 4, 4, 5, MAT.grass)
    b.box(3, 3, 6, 4, 4, 7, m)
  }
  return b.build(`tuft${seed}_${flower}`)
}

export function mushrooms(seed: number): VoxelModel {
  const b = new VoxelBuilder(12, 12, 8)
  const spots: [number, number, number, number][] = [[4, 5, 5, 2.6], [8, 7, 3, 2], [6, 9, 2, 1.6]]
  for (const [x, y, hgt, r] of spots) {
    b.cylinder(x, y, 0, hgt, 0.9, MAT.stem)
    b.ellipsoid(x, y, hgt, r, r, 2.2, (xx, yy, zz) => zz >= hgt ? (hash3(xx, yy, zz, seed) < 0.18 ? MAT.stem : MAT.mushroom) : 0)
  }
  return b.build(`shroom${seed}`)
}

export function log(seed: number): VoxelModel {
  const b = new VoxelBuilder(28, 28, 8)
  for (let x = 3; x < 25; x++) {
    for (let y = 0; y < 28; y++) {
      for (let z = 0; z < 8; z++) {
        const dy = y - 13.5, dz = z - 3.2
        if (dy * dy + dz * dz <= 3.6 * 3.6) b.set(x, y, z, (x === 3 || x === 24) && dy * dy + dz * dz < 6 ? MAT.wood : MAT.bark)
      }
    }
  }
  b.speckle(MAT.bark, seed, 0.25)
  for (let i = 0; i < 10; i++) {
    const x = 5 + Math.floor(hash3(i, seed, 0) * 18)
    b.set(x, 13 + Math.floor(hash3(i, seed, 1) * 3) - 1, 6, MAT.moss)
  }
  return b.build(`log${seed}`)
}

// ---------- actors ----------

// Hero: blue tunic, crimson cape, gold hair. `step` -1..1 swings the legs.
export function hero(step: number, crouch = 0): VoxelModel {
  const b = new VoxelBuilder(14, 14, 23)
  const c = 6.5
  const l = Math.round(step * 1.6)
  // boots + legs
  const legs: [number, number][] = [[4.5, l], [8.5, -l]]
  for (const [lx, off] of legs) {
    b.box(Math.floor(lx - 0.5), 6 + off, 0, Math.floor(lx + 0.5), 8 + off, 1, MAT.boot)
    b.box(Math.floor(lx - 0.5), 6 + off, 2, Math.floor(lx + 0.5), 7 + off, 4 - crouch, MAT.belt)
  }
  const zb = 5 - crouch
  // tunic body
  b.ellipsoid(c, 6.8, zb + 3, 3.6, 2.8, 4, MAT.tunic)
  for (let x = 2; x <= 11; x++) for (let y = 3; y <= 10; y++) if (b.get(x, y, zb + 2)) b.set(x, y, zb + 2, MAT.belt)
  b.set(c, 9.6, zb + 2, MAT.hilt)
  // cape on the back (low y), flaring toward the bottom
  for (let z = zb - 1; z <= zb + 8; z++) {
    const spread = z < zb + 3 ? 4.5 : 3.8
    for (let x = Math.ceil(c - spread); x <= Math.floor(c + spread); x++) {
      b.set(x, z < zb + 2 ? 2 : 3, z, MAT.cape)
      b.set(x, 4, z, MAT.cape)
    }
  }
  // arms: left arm, right arm (sword hand at +x)
  b.box(2, 6, zb + 3, 2, 8, zb + 6, MAT.tunic)
  b.box(11, 6, zb + 3, 11, 8, zb + 6, MAT.tunic)
  b.box(2, 7, zb + 2, 2, 8, zb + 3, MAT.skin)
  b.box(11, 7, zb + 2, 11, 9, zb + 3, MAT.skin)
  // head
  const hz = zb + 11
  b.ellipsoid(c, 7, hz, 3.4, 3.4, 3.4, MAT.skin)
  // hair: back and top of the head, spiky crown
  for (let z = hz - 3; z <= hz + 4; z++) {
    for (let y = 2; y <= 12; y++) {
      for (let x = 2; x <= 11; x++) {
        if (!b.get(x, y, z)) continue
        if (z >= hz + 1 || y <= 6 || (z >= hz && y <= 8)) b.set(x, y, z, MAT.hair)
      }
    }
  }
  b.set(c - 1, 6, hz + 4, MAT.hair)
  b.set(c + 1, 5, hz + 4, MAT.hair)
  b.set(c, 4, hz + 3, MAT.hair)
  b.box(4, 9, hz, 9, 10, hz, MAT.hair) // fringe
  // eyes (front, +y)
  b.box(4, 10, hz - 1, 4, 10, hz - 1, MAT.eyeW)
  b.box(9, 10, hz - 1, 9, 10, hz - 1, MAT.eyeW)
  b.box(4, 10, hz - 2, 4, 10, hz - 2, MAT.eyeW)
  b.box(9, 10, hz - 2, 9, 10, hz - 2, MAT.eyeW)
  b.speckle(MAT.cape, 7, 0.1)
  return b.build(`hero${step}_${crouch}`)
}

// Sword: blade along local +y, lying flat. Pivot at the grip.
export function sword(): VoxelModel {
  const b = new VoxelBuilder(6, 18, 2)
  b.box(2, 0, 0, 3, 2, 1, MAT.belt) // grip
  b.box(0, 3, 0, 5, 3, 1, MAT.hilt) // guard
  b.box(2, 4, 0, 3, 16, 1, MAT.blade)
  b.box(2, 17, 0, 3, 17, 0, MAT.blade)
  b.set(3, 5, 1, MAT.hilt)
  return b.build('sword', 2.5, 1)
}

export function slime(seed: number): VoxelModel {
  const b = new VoxelBuilder(16, 16, 14)
  const c = 7.5
  b.ellipsoid(c, c, 0, 6.8, 6.8, 10.5, (x, y, z, d) => {
    if (z < 0) return 0
    return d < 0.35 ? MAT.slimeCore : MAT.slime
  })
  // glossy rim highlight cluster
  b.speckle(MAT.slime, seed, 0.06)
  // eyes on the front
  for (const ex of [5, 10]) {
    b.box(ex, 12, 4, ex, 13, 6, MAT.eyeW)
    b.box(ex, 14, 5, ex, 14, 5, MAT.eyeW)
  }
  // a sprout on top
  b.box(7, 7, 10, 8, 8, 11, MAT.grass)
  b.box(9, 7, 12, 10, 8, 12, MAT.leaf)
  b.box(5, 8, 12, 6, 9, 12, MAT.leaf)
  return b.build(`slime${seed}`)
}

export function goblin(step: number): VoxelModel {
  const b = new VoxelBuilder(18, 14, 18)
  const c = 8.5
  const l = Math.round(step * 1.4)
  b.box(6, 5 + l, 0, 7, 7 + l, 3, MAT.gobSkin)
  b.box(10, 5 - l, 0, 11, 7 - l, 3, MAT.gobSkin)
  b.box(6, 6 + l, 0, 7, 8 + l, 0, MAT.boot)
  b.box(10, 6 - l, 0, 11, 8 - l, 0, MAT.boot)
  // hunched body in a ragged plum tunic
  b.ellipsoid(c, 6.5, 6.5, 3.8, 3.2, 3.6, MAT.gobCloth)
  b.speckle(MAT.gobCloth, 4, 0.15)
  b.box(5, 5, 4, 12, 8, 4, MAT.belt)
  // arms
  b.box(4, 6, 5, 4, 8, 8, MAT.gobSkin)
  b.box(13, 6, 5, 13, 9, 8, MAT.gobSkin)
  // head: big, forward, long ears
  const hz = 12
  b.ellipsoid(c, 7.8, hz, 3.6, 3.4, 3.2, MAT.gobSkin)
  for (let k = 0; k < 4; k++) {
    b.box(4 - k, 6, hz + Math.floor(k / 2), 4 - k, 7, hz + 1 + Math.floor(k / 2), MAT.gobSkin)
    b.box(13 + k, 6, hz + Math.floor(k / 2), 13 + k, 7, hz + 1 + Math.floor(k / 2), MAT.gobSkin)
  }
  b.box(6, 11, hz - 1, 6, 11, hz, MAT.eye)
  b.box(11, 11, hz - 1, 11, 11, hz, MAT.eye)
  b.box(8, 11, hz - 2, 9, 12, hz - 1, MAT.gobSkin) // nose
  b.box(7, 4, hz + 3, 10, 9, hz + 3, MAT.gobCloth) // hood cap
  return b.build(`goblin${step}`)
}

export function club(): VoxelModel {
  const b = new VoxelBuilder(6, 14, 4)
  b.box(2, 0, 1, 3, 7, 2, MAT.wood)
  b.ellipsoid(2.5, 10, 1.5, 2.6, 3.6, 2, MAT.wood)
  b.set(0, 10, 2, MAT.fang)
  b.set(5, 11, 2, MAT.fang)
  b.speckle(MAT.wood, 2, 0.2)
  return b.build('club', 2.5, 1)
}

export function wolf(step: number, crouch = 0): VoxelModel {
  const b = new VoxelBuilder(14, 28, 14)
  const c = 6.5
  const l = Math.round(step * 1.8)
  const bz = 7 - crouch
  // legs
  const legs: [number, number, number][] = [[4, 7, l], [8, 7, -l], [4, 18, -l], [8, 18, l]]
  for (const [x, y, off] of legs) b.box(x, y + off, 0, x + 1, y + 1 + off, bz - 2, MAT.furD)
  // body along y
  b.ellipsoid(c, 13, bz, 3.8, 8.5, 3.2, (x, y, z) => z >= bz + 2 ? MAT.furD : MAT.fur)
  b.speckle(MAT.fur, 3, 0.15)
  // chest ruff
  b.ellipsoid(c, 19, bz + 1, 3.6, 2.6, 3.4, MAT.fur)
  // head + snout (front is +y)
  b.ellipsoid(c, 22, bz + 3, 3, 2.8, 2.6, MAT.fur)
  b.box(5, 24, bz + 1, 8, 26, bz + 2, MAT.fur)
  b.box(6, 27, bz + 2, 7, 27, bz + 2, MAT.eyeW) // nose
  b.box(5, 25, bz + 1, 8, 25, bz + 1, MAT.fang)
  b.box(4, 23, bz + 4, 4, 23, bz + 4, MAT.eye)
  b.box(9, 23, bz + 4, 9, 23, bz + 4, MAT.eye)
  // ears
  b.box(4, 21, bz + 5, 5, 21, bz + 7, MAT.furD)
  b.box(8, 21, bz + 5, 9, 21, bz + 7, MAT.furD)
  // tail
  for (let t = 0; t < 6; t++) b.box(6, 4 - Math.floor(t / 2), bz + 1 + t, 7, 5 - Math.floor(t / 2), bz + 1 + t, t > 3 ? MAT.fur : MAT.furD)
  return b.build(`wolf${step}_${crouch}`)
}
