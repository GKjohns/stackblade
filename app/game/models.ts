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

// Pine: stacked drooping skirts with jagged needle edges, lighter tips on each tier's rim.
export function pineTree(seed: number): VoxelModel {
  const W = 28, N = 58
  const b = new VoxelBuilder(W, W, N)
  const c = (W - 1) / 2
  b.cylinder(c, c, 0, 46, z => z < 2 ? 2.6 : 1.5, MAT.bark)
  b.speckle(MAT.bark, seed, 0.2)
  const tiers = 6, z0 = 7
  const th = (N - z0) / tiers
  for (let k = 0; k < tiers; k++) {
    const base = z0 + k * th * 0.92
    const Rt = 12.6 * (1 - k / tiers) + 2.2
    const hgt = th * 1.25
    for (let z = Math.floor(base); z < Math.min(N, base + hgt); z++) {
      const t = (z - base) / hgt
      const r0 = Rt * (1 - 0.78 * t)
      for (let y = 0; y < W; y++) {
        for (let x = 0; x < W; x++) {
          const dx = x - c, dy = y - c
          const a = Math.atan2(dy, dx)
          const rr = r0 * (0.84 + 0.16 * Math.abs(Math.sin(a * 5.5 + k * 1.7 + seed)))
          const d = Math.hypot(dx, dy)
          if (d > rr) continue
          // drooping skirt: the outer ring of the lowest slices hangs, the interior is hollow-ish
          if (t < 0.18 && d < rr * 0.55) continue
          const rim = d / Math.max(rr, 0.1)
          b.set(x, y, z, MAT.pine, rim > 0.82 && t < 0.5 ? 1 : rim < 0.4 ? -1 : 0)
        }
      }
    }
  }
  return b.build(`pine${seed}`)
}

// Birch: slim pale trunk with dark lenticels, airy yellow-green crown.
export function birchTree(seed: number): VoxelModel {
  const W = 28, N = 48
  const b = new VoxelBuilder(W, W, N)
  const c = (W - 1) / 2
  const lean = (hash3(seed, 1, 1) - 0.5) * 0.12
  for (let z = 0; z <= 30; z++) b.cylinder(c + lean * z, c, z, z, z < 2 ? 2.4 : 1.6, MAT.birch)
  for (let i = 0; i < 26; i++) {
    const z = 2 + Math.floor(hash3(i, seed, 2) * 28)
    const a = hash3(i, seed, 3) * Math.PI * 2
    b.set(c + lean * z + Math.cos(a) * 1.6, c + Math.sin(a) * 1.6, z, MAT.bark)
    b.set(c + lean * z + Math.cos(a) * 1.6 + 0.6, c + Math.sin(a) * 1.6, z, MAT.bark)
  }
  const blobs: [number, number, number, number][] = [[c + lean * 34, c, 36, 8]]
  for (let k = 0; k < 4; k++) {
    const a = seed * 2.3 + k * (Math.PI / 2)
    blobs.push([c + lean * 30 + Math.cos(a) * 5.5, c + Math.sin(a) * 5.5, 29 + hash3(k, seed, 4) * 9, 5.5 + hash3(k, seed, 5) * 1.5])
  }
  for (const [bx, by, bz, br] of blobs) {
    b.ellipsoid(bx, by, bz, br, br, br * 0.8, (x, y, z, d) => {
      const cl = hash3(Math.floor(x / 2), Math.floor(y / 2), Math.floor(z / 2), seed)
      if (d > 0.55 && cl < 0.3) return 0
      return MAT.leafY
    })
  }
  b.speckle(MAT.leafY, seed + 7, 0.14)
  return b.build(`birch${seed}`)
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

// Hero: chibi swordsman. Blue tunic, steel pauldrons, crimson cape + headband tails, gold hair.
// `step` -1..1 swings the legs; `crouch` lowers the body (roll tuck).
export function hero(step: number, crouch = 0): VoxelModel {
  const b = new VoxelBuilder(18, 18, 29)
  const c = 8.5
  const l = Math.round(step * 2)
  // boots + legs
  for (const [lx, off] of [[6, l], [11, -l]] as [number, number][]) {
    b.box(lx - 1, 7 + off, 0, lx, 10 + off, 1, MAT.boot)
    b.box(lx - 1, 7 + off, 2, lx, 9 + off, 2, MAT.boot)
    b.box(lx - 1, 8 + off, 3, lx, 9 + off, 5 - crouch, MAT.belt)
  }
  const zb = 6 - crouch
  // tunic: skirt flare + chest
  b.ellipsoid(c, 8.5, zb + 1.5, 4.6, 3.8, 2.6, MAT.tunic)
  b.ellipsoid(c, 8.5, zb + 5, 4.1, 3.2, 4, MAT.tunic)
  for (let x = 2; x <= 15; x++) for (let y = 3; y <= 13; y++) if (b.get(x, y, zb + 3)) b.set(x, y, zb + 3, MAT.belt)
  b.box(8, 12, zb + 3, 9, 12, zb + 3, MAT.hilt) // buckle
  // arms + gloves (sword hand at +x, held forward)
  b.box(3, 8, zb + 4, 4, 9, zb + 7, MAT.tunic)
  b.box(13, 8, zb + 4, 14, 9, zb + 7, MAT.tunic)
  b.box(3, 9, zb + 2, 4, 10, zb + 3, MAT.boot)
  b.box(13, 9, zb + 2, 14, 11, zb + 3, MAT.boot)
  // steel pauldrons read from every angle
  b.ellipsoid(3.8, 8.5, zb + 8, 1.9, 2.1, 1.4, MAT.steel)
  b.ellipsoid(13.2, 8.5, zb + 8, 1.9, 2.1, 1.4, MAT.steel)
  // cape on the back (low y), flaring to a ragged hem
  for (let z = zb - 2; z <= zb + 8; z++) {
    const spread = 4.2 + (zb + 8 - z) * 0.14
    for (let x = Math.ceil(c - spread); x <= Math.floor(c + spread); x++) {
      if (z === zb - 2 && (x & 1)) continue
      const y = z < zb + 3 ? 3 : 4
      b.set(x, y, z, MAT.cape)
      b.set(x, y + 1, z, MAT.cape)
    }
  }
  // head (big, chibi)
  const hz = zb + 14
  b.ellipsoid(c, 9, hz, 4.4, 4.2, 4.2, MAT.skin)
  // hair: back + top + spiky crown
  for (let z = hz - 4; z <= hz + 5; z++) {
    for (let y = 2; y <= 15; y++) {
      for (let x = 2; x <= 15; x++) {
        if (!b.get(x, y, z) || b.get(x, y, z) !== MAT.skin) continue
        if (z >= hz + 1 || y <= 7 || (z >= hz - 1 && y <= 9)) b.set(x, y, z, MAT.hair)
      }
    }
  }
  const spikes: [number, number, number][] = [[c - 2, 8, 1], [c + 1.5, 7, 1], [c, 5, 1], [c - 3, 5, 0], [c + 3, 9, 0]]
  for (const [x, y, hgt] of spikes) b.box(Math.round(x), y, hz + 4, Math.round(x), y, hz + 4 + hgt, MAT.hair)
  b.box(5, 12, hz + 1, 12, 13, hz + 1, MAT.hair) // fringe
  b.box(6, 13, hz, 6, 13, hz, MAT.hair)
  b.box(11, 13, hz, 11, 13, hz, MAT.hair)
  // headband with two tails trailing down the back
  for (let x = 2; x <= 15; x++) for (let y = 2; y <= 15; y++) if (b.get(x, y, hz + 2) === MAT.hair && (y <= 4 || y >= 12 || x <= 5 || x >= 12)) b.set(x, y, hz + 2, MAT.cape)
  b.box(7, 3, hz - 2, 7, 3, hz + 1, MAT.cape)
  b.box(10, 2, hz - 3, 10, 3, hz + 1, MAT.cape)
  // eyes (front, +y): 2px tall with a white catch-light
  for (const ex of [6, 11]) {
    b.box(ex, 13, hz - 2, ex, 13, hz - 1, MAT.eyeW)
    b.set(ex, 12, hz - 1, MAT.eyeW)
  }
  b.speckle(MAT.cape, 7, 0.08)
  return b.build(`hero${step}_${crouch}`)
}

// Sword: blade along local +y, lying flat. Pivot at the grip.
export function sword(): VoxelModel {
  const b = new VoxelBuilder(7, 25, 2)
  b.box(3, 0, 0, 3, 3, 1, MAT.belt) // grip
  b.set(3, 0, 1, MAT.hilt) // pommel
  b.box(0, 4, 0, 6, 4, 1, MAT.hilt) // guard
  b.box(2, 5, 0, 4, 21, 1, MAT.blade)
  b.box(3, 5, 1, 3, 20, 1, MAT.edge) // bright fuller ridge
  b.box(3, 22, 0, 3, 23, 1, MAT.blade)
  b.set(3, 5, 1, MAT.hilt)
  return b.build('sword', 3, 1.5)
}

// Slime: a squat glossy jelly dome (wider than tall), big eyes, specular highlight.
export function slime(seed: number): VoxelModel {
  const b = new VoxelBuilder(19, 17, 9)
  const c = 9, cy = 8
  // squat dome, wider than deep, with a bulging base
  b.ellipsoid(c, cy, 0, 8.6, 7.4, 8.6, (x, y, z) => z >= 0 ? MAT.slime : 0)
  b.ellipsoid(c, cy, 1, 9, 7.8, 1.6, (x, y, z) => z >= 0 ? MAT.slime : 0)
  b.speckle(MAT.slime, seed, 0.04)
  // specular highlight: upper-left-front
  b.box(5, 9, 6, 6, 10, 6, MAT.shine)
  b.set(5, 8, 7, MAT.shine)
  b.set(4, 11, 5, MAT.shine)
  // big eyes on the front (+y)
  for (const ex of [6, 11]) {
    b.box(ex, 13, 3, ex + 1, 15, 5, MAT.eyeW)
    b.set(ex + 1, 15, 5, MAT.shine)
  }
  b.box(8, 15, 2, 10, 15, 2, MAT.eyeW) // mouth
  return b.build(`slime${seed}`)
}

// Goblin: hunched, big-headed, long ears, glowing eyes, pointed plum hood, leather jerkin.
export function goblin(step: number): VoxelModel {
  const b = new VoxelBuilder(22, 16, 24)
  const c = 10.5
  const l = Math.round(step * 1.6)
  // legs + feet
  b.box(7, 6 + l, 0, 8, 9 + l, 0, MAT.boot)
  b.box(13, 6 - l, 0, 14, 9 - l, 0, MAT.boot)
  b.box(7, 7 + l, 1, 8, 8 + l, 4, MAT.gobSkin)
  b.box(13, 7 - l, 1, 14, 8 - l, 4, MAT.gobSkin)
  // jerkin + ragged plum cloak over the shoulders
  b.ellipsoid(c, 7.5, 7.5, 4.4, 3.6, 4, MAT.belt)
  b.box(6, 4, 5, 15, 10, 5, MAT.boot)
  for (let z = 6; z <= 12; z++) {
    const spread = 5 - (z - 6) * 0.25
    for (let x = Math.ceil(c - spread); x <= Math.floor(c + spread); x++) {
      if (z === 6 && (x % 3 === 0)) continue
      b.set(x, 3, z, MAT.gobCloth)
      b.set(x, 4, z, MAT.gobCloth)
    }
  }
  // arms: left hangs, right (+x) forward to grip the club
  b.box(5, 7, 6, 5, 9, 10, MAT.gobSkin)
  b.box(4, 8, 5, 5, 9, 5, MAT.gobSkin)
  b.box(16, 7, 7, 16, 11, 10, MAT.gobSkin)
  b.box(16, 11, 6, 17, 12, 7, MAT.gobSkin)
  // head: big, jutting forward
  const hz = 15
  b.ellipsoid(c, 9, hz, 4.4, 4, 3.8, MAT.gobSkin)
  // long swept-back ears
  for (let k = 0; k < 6; k++) {
    const zz = hz + 1 + Math.floor(k / 3)
    b.box(5 - k, 8 - Math.floor(k / 2), zz - 1, 5 - k, 8 - Math.floor(k / 2), zz, MAT.gobSkin)
    b.box(16 + k, 8 - Math.floor(k / 2), zz - 1, 16 + k, 8 - Math.floor(k / 2), zz, MAT.gobSkin)
  }
  // hood: plum cap with a drooping point
  b.ellipsoid(c, 8.4, hz + 2.4, 4.6, 4.2, 2.6, (x, y, z) => z >= hz + 2 ? MAT.gobCloth : 0)
  b.box(10, 6, hz + 5, 11, 7, hz + 6, MAT.gobCloth)
  b.box(10, 4, hz + 6, 10, 5, hz + 7, MAT.gobCloth)
  // face: deep brow, glowing eyes, hooked nose, fanged grin
  b.box(7, 12, hz + 1, 14, 13, hz + 1, MAT.gobCloth)
  for (const ex of [8, 12]) {
    b.box(ex, 13, hz - 1, ex + 1, 13, hz, MAT.eyeW)
    b.box(ex, 14, hz - 1, ex + 1, 14, hz, MAT.eye)
  }
  b.box(10, 13, hz - 2, 11, 15, hz - 1, MAT.gobSkin)
  b.box(8, 13, hz - 3, 13, 13, hz - 3, MAT.eyeW)
  b.set(9, 13, hz - 3, MAT.fang)
  b.set(12, 13, hz - 3, MAT.fang)
  b.speckle(MAT.gobCloth, 4, 0.12)
  return b.build(`goblin${step}`)
}

// Club: knotted wooden cudgel with bone studs, length along local +y, pivot at the grip.
export function club(): VoxelModel {
  const b = new VoxelBuilder(8, 17, 5)
  b.box(3, 0, 1, 4, 8, 2, MAT.wood)
  b.ellipsoid(3.5, 12, 2, 3.3, 4.6, 2.4, MAT.wood)
  b.speckle(MAT.wood, 2, 0.25)
  const studs: [number, number, number][] = [[0, 11, 2], [7, 12, 2], [3, 16, 2], [1, 14, 3], [6, 10, 3], [4, 12, 4]]
  for (const [x, y, z] of studs) b.set(x, y, z, MAT.fang)
  b.box(3, 0, 1, 4, 2, 2, MAT.belt) // wrapped grip
  return b.build('club', 3.5, 1)
}

// Wolf: lean dark-slate body, pale cream ruff + muzzle, amber eyes, tall ears, brushy tail.
export function wolf(step: number, crouch = 0): VoxelModel {
  const b = new VoxelBuilder(16, 32, 16)
  const c = 7.5
  const l = Math.round(step * 2)
  const bz = 8 - crouch
  const legs: [number, number, number][] = [[5, 9, l], [9, 9, -l], [5, 21, -l], [9, 21, l]]
  for (const [x, y, off] of legs) {
    b.box(x, y + off, 0, x + 1, y + 1 + off, bz - 2, MAT.furD)
    b.box(x, y + 1 + off, 0, x + 1, y + 2 + off, 0, MAT.furD)
  }
  // body along y: dark saddle on top, lighter flanks
  b.ellipsoid(c, 15, bz, 4, 9, 3.4, (x, y, z) => z >= bz + 2 ? MAT.furD : MAT.fur)
  b.speckle(MAT.fur, 3, 0.12)
  // cream ruff + chest
  b.ellipsoid(c, 22, bz + 1, 3.9, 2.8, 3.6, (x, y, z) => z >= bz + 3 ? MAT.fur : MAT.ruff)
  // head + muzzle (front is +y)
  b.ellipsoid(c, 25, bz + 3.5, 3.2, 3, 2.8, MAT.fur)
  b.box(6, 27, bz + 1, 9, 29, bz + 3, MAT.ruff)
  b.box(7, 30, bz + 2, 8, 30, bz + 3, MAT.eyeW) // nose
  b.box(6, 29, bz + 1, 9, 29, bz + 1, MAT.fang)
  b.box(5, 27, bz + 4, 5, 27, bz + 5, MAT.eye)
  b.box(10, 27, bz + 4, 10, 27, bz + 5, MAT.eye)
  // tall ears
  b.box(4, 24, bz + 6, 5, 25, bz + 8, MAT.furD)
  b.box(10, 24, bz + 6, 11, 25, bz + 8, MAT.furD)
  b.set(4, 24, bz + 9, MAT.furD)
  b.set(11, 24, bz + 9, MAT.furD)
  // brushy tail with a pale tip
  for (let t = 0; t < 7; t++) b.box(7 - (t > 3 ? 1 : 0), 6 - Math.floor(t / 2), bz + t, 8 + (t > 2 && t < 6 ? 1 : 0), 7 - Math.floor(t / 2), bz + t, t > 5 ? MAT.ruff : MAT.furD)
  return b.build(`wolf${step}_${crouch}`)
}
