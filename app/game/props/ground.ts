// Understory and ground props at native scale: bushes, rocks, logs, stumps, mushrooms, ferns.
import { EM } from '../enemyMats'
import { hash3 } from '../rng'
import { VoxelBuilder, type VoxelModel } from '../voxel'

// 0: red berries, 1: white blossom, 2: plain
export function bush(seed: number, kind = seed % 3): VoxelModel {
  const W = 32, N = 20, c = (W - 1) / 2
  const b = new VoxelBuilder(W, W, N)
  for (let k = 0; k < 6; k++) {
    const a = seed + k * 1.25
    const r = k === 0 ? 0 : 5.6 + hash3(k, seed, 4) * 1.6
    const br = k === 0 ? 8.4 : 6.2 + hash3(k, seed, 5) * 1.4
    b.ellipsoid(c + Math.cos(a) * r, c + Math.sin(a) * r, 4 + (k === 0 ? 2 : 0), br, br, br * 1.3, (x, y, z, d) => {
      if (d > 0.66 && hash3(x >> 1, y >> 1, z >> 1, seed) < 0.3) return 0
      return EM.bush
    })
  }
  for (let i = 0; i < b.mat.length; i++) {
    if (b.mat[i] !== EM.bush) continue
    const x = i % W, y = Math.floor(i / W) % W, z = Math.floor(i / (W * W))
    const cl = hash3(Math.floor(x / 3), Math.floor(y / 3), Math.floor(z / 3), seed + 3)
    b.jit[i] = cl < 0.2 ? -1 : cl > 0.8 ? 1 : 0
  }
  if (kind < 2) {
    const m = kind === 0 ? EM.berry : EM.bloom
    for (let i = 0; i < 14; i++) {
      const a = hash3(i, seed, 1) * Math.PI * 2
      const z = 4 + Math.floor(hash3(i, seed, 2) * 11)
      for (let r = 16; r > 0; r -= 0.5) {
        const x = Math.round(c + Math.cos(a) * r), y = Math.round(c + Math.sin(a) * r)
        if (!b.get(x, y, z)) continue
        for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]] as [number, number][]) b.set(x + dx, y, z + dz, m)
        break
      }
    }
  }
  return b.build(`bush${seed}`)
}

// Faceted boulder: an ellipsoid cut by a handful of planes, cracked, moss on the shoulders.
export function rock(seed: number, big = false): VoxelModel {
  const W = big ? 42 : 26, N = big ? 25 : 14
  const b = new VoxelBuilder(W, W, N)
  const c = (W - 1) / 2
  const rx = big ? 18 : 10.5, ry = big ? 15 : 8.6, rz = big ? 23 : 12.5
  const planes: [number, number, number, number][] = []
  for (let k = 0; k < 7; k++) {
    const a = hash3(k, seed, 1) * Math.PI * 2, e = 0.15 + hash3(k, seed, 2) * 0.9
    planes.push([Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e), 0.6 + hash3(k, seed, 3) * 0.3])
  }
  const crack = hash3(seed, 7, 7) * Math.PI
  b.ellipsoid(c, c, 0, rx, ry, rz, (x, y, z) => {
    const dx = (x - c) / rx, dy = (y - c) / ry, dz = z / rz
    for (const [px, py, pz, pd] of planes) if (dx * px + dy * py + dz * pz > pd) return 0
    const cr = Math.abs((x - c) * Math.cos(crack) + (y - c) * Math.sin(crack) + Math.sin(z * 0.7) * 1.5)
    return cr < 0.7 && z > 2 ? EM.rockD : EM.rock
  })
  b.speckle(EM.rock, seed, 0.08)
  // moss and lichen on upward faces
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      for (let z = N - 1; z >= 0; z--) {
        if (!b.get(x, y, z)) continue
        const m = hash3(Math.floor(x / 4), Math.floor(y / 4), 0, seed + 4)
        if (m < 0.42 && z > rz * 0.42) {
          b.set(x, y, z, EM.moss, hash3(x, y, z, 1) < 0.3 ? 1 : 0)
          if (m < 0.2 && z > 0) b.set(x, y, z - 1, EM.moss)
        } else if (hash3(x, y, 2, seed + 6) < 0.035) b.set(x, y, z, EM.lichen)
        break
      }
    }
  }
  return b.build(`rock${big ? 'B' : ''}${seed}`)
}

// A cluster of three toadstools. Never red (red reads as an enemy): even seeds brown, odd pale.
export function mushrooms(seed: number): VoxelModel {
  const b = new VoxelBuilder(22, 22, 15)
  const cap = seed % 2 ? EM.lichen : EM.cap
  const spots: [number, number, number, number][] = [[8, 9, 8, 4.6], [15, 12, 5, 3.4], [10, 16, 3, 2.6]]
  for (const [x, y, hgt, r] of spots) {
    b.cylinder(x, y, 0, hgt, z => z === 0 ? 1.9 : 1.3, EM.stem)
    b.ellipsoid(x, y, hgt, r, r, r * 0.8, (xx, yy, zz, d) => {
      if (zz < hgt) return 0
      if (zz === hgt && d < 0.5) return EM.stem // gills
      return hash3(xx >> 1, yy >> 1, zz, seed) < 0.16 ? EM.spot : cap
    })
  }
  return b.build(`shroom${seed}`)
}

// Fallen log lying along x: ringed, hollow ends, grooved bark, a broken limb, moss, toadstools.
export function log(seed: number): VoxelModel {
  const W = 48, N = 15
  const b = new VoxelBuilder(W, W, N)
  const cy = (W - 1) / 2, cz = 5, R = 5.8
  for (let x = 4; x <= 43; x++) {
    const end = x <= 5 || x >= 42
    for (let y = 0; y < W; y++) {
      for (let z = 0; z < N; z++) {
        const dy = y - cy, dz = z - cz
        const d = Math.hypot(dy, dz)
        if (d > R - (x === 4 || x === 43 ? 0.8 : 0)) continue
        if (end) {
          if (d < 2.4 && (x === 4 || x === 43)) continue // hollow heart
          b.set(x, y, z, d < 2.6 ? EM.barkD : d > R - 1.3 ? EM.bark : Math.round(d) % 2 ? EM.wood : EM.woodD)
        } else {
          const a = Math.atan2(dz, dy)
          b.set(x, y, z, Math.sin(a * 7 + Math.sin(x * 0.3) * 1.2) > 0.45 ? EM.barkD : EM.bark)
        }
      }
    }
  }
  b.capsule(30, cy, cz + 3, 33, cy - 7, cz + 8, 1.8, 1.1, EM.bark) // snapped limb
  b.set(33, cy - 7, cz + 9, EM.wood)
  for (let x = 6; x <= 41; x++) {
    for (let y = Math.floor(cy - 4); y <= cy + 4; y++) {
      if (hash3(Math.floor(x / 4), Math.floor(y / 3), 0, seed) > 0.42) continue
      for (let z = N - 1; z > cz; z--) {
        if (b.get(x, y, z)) {
          b.set(x, y, z, EM.moss, hash3(x, y, 1, seed) < 0.3 ? 1 : 0)
          break
        }
      }
    }
  }
  for (const [x, y] of [[14, cy + 5.5], [18, cy + 6.2]] as [number, number][]) {
    b.cylinder(x, y, 0, 6, 0.9, EM.stem)
    b.ellipsoid(x, y, 6, 2.4, 2.4, 1.8, (_x, _y, z) => z >= 6 ? EM.cap : 0)
  }
  return b.build(`log${seed}`)
}

// Mossy stump with growth rings and a splintered edge.
export function stump(seed: number): VoxelModel {
  const W = 26, N = 13, c = (W - 1) / 2
  const b = new VoxelBuilder(W, W, N)
  const top = 7
  for (let z = 0; z <= top; z++) {
    const r = z < 3 ? 8.4 - z * 0.7 : 6.4
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        const dx = x - c, dy = y - c, d = Math.hypot(dx, dy)
        if (d > r) continue
        const a = Math.atan2(dy, dx)
        if (z === top) b.set(x, y, z, d > r - 1.2 ? EM.bark : Math.round(d * 0.9 + Math.sin(a * 3 + seed) * 0.4) % 2 ? EM.woodD : EM.wood)
        else b.set(x, y, z, Math.sin(a * 8 + seed) > 0.4 ? EM.barkD : EM.bark)
      }
    }
  }
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + seed * 0.9
    b.capsule(c + Math.cos(a) * 5, c + Math.sin(a) * 5, 2, c + Math.cos(a) * 11.5, c + Math.sin(a) * 11.5, 0, 2.2, 1, EM.bark)
  }
  // the splinter where it snapped
  const sa = seed * 1.9
  for (let k = -2; k <= 2; k++) {
    const x = c + Math.cos(sa + k * 0.22) * 5.6, y = c + Math.sin(sa + k * 0.22) * 5.6
    for (let z = top; z <= top + 4 - Math.abs(k) * 1.5; z++) b.set(x, y, z, z === top ? EM.bark : EM.woodD)
  }
  for (let i = 0; i < 26; i++) {
    const a = seed * 3 + 2 + hash3(i, seed, 1) * 1.8, r = hash3(i, seed, 2) * 6.2
    b.set(c + Math.cos(a) * r, c + Math.sin(a) * r, top, EM.moss, i % 3 === 0 ? 1 : 0)
  }
  return b.build(`stump${seed}`)
}

// Fern: fronds arcing out of a crown, pale at the tips.
export function fern(seed: number): VoxelModel {
  const W = 30, N = 13, c = (W - 1) / 2
  const b = new VoxelBuilder(W, W, N)
  const fronds = 8
  for (let k = 0; k < fronds; k++) {
    const a = seed * 2.1 + k * (Math.PI * 2 / fronds) + hash3(k, seed, 0) * 0.5
    const len = 10 + hash3(k, seed, 1) * 3.5
    const px = -Math.sin(a), py = Math.cos(a)
    for (let s = 0; s <= len * 2; s++) {
      const t = s / (len * 2)
      const r = 1 + t * len
      const z = 1 + Math.sin(t * Math.PI * 0.82) * (7 + hash3(k, seed, 2) * 3)
      const hw = Math.sin(Math.min(1, t * 1.25) * Math.PI) * 2.2
      for (let o = -hw; o <= hw; o += 0.5) {
        // leaflets: every other step along the rib is cut back
        if (Math.abs(o) > 0.6 && s % 4 >= 2) continue
        b.set(c + Math.cos(a) * r + px * o, c + Math.sin(a) * r + py * o, z - Math.abs(o) * 0.3, t > 0.72 || Math.abs(o) < 0.3 ? EM.fernL : EM.fern)
      }
    }
  }
  b.cylinder(c, c, 0, 2, 1.6, EM.fern)
  return b.build(`fern${seed}`)
}
