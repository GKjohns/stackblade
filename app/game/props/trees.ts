// Forest trees authored at the game's native scale (the hero is ~57 slices tall): trunks you
// can read bark on, branches reaching into crowns built from leaf clumps, canopies that start
// above head height so the clearing breathes.
import { EM } from '../enemyMats'
import { hash3 } from '../rng'
import { VoxelBuilder, type VoxelModel } from '../voxel'

// grooved trunk: radius per slice, bark split into ridges by angle
function trunk(b: VoxelBuilder, cx: (z: number) => number, cy: number, z0: number, z1: number, r: (z: number) => number,
  seed: number, ridges: number, lit: number, dark: number) {
  for (let z = z0; z <= z1; z++) {
    const rr = r(z), x0 = cx(z)
    for (let y = Math.floor(cy - rr); y <= Math.ceil(cy + rr); y++) {
      for (let x = Math.floor(x0 - rr); x <= Math.ceil(x0 + rr); x++) {
        const dx = x - x0, dy = y - cy
        if (dx * dx + dy * dy > rr * rr + 0.25) continue
        const a = Math.atan2(dy, dx)
        const groove = Math.sin(a * ridges + seed + z * 0.09) > 0.45
        b.set(x, y, z, groove ? dark : lit, hash3(x, y, z >> 2, seed) < 0.12 ? 1 : 0)
      }
    }
  }
}

// a crown: union of blobs, eroded at the surface into leaf clumps, toned in clusters
function crown(b: VoxelBuilder, blobs: [number, number, number, number][], seed: number, mat: number, under: number,
  flat: number, airy: number) {
  for (const [bx, by, bz, br] of blobs) {
    b.ellipsoid(bx, by, bz, br, br, br * flat, (x, y, z, d) => {
      const clump = hash3(Math.floor(x / 4), Math.floor(y / 4), Math.floor(z / 3), seed)
      if (d > 0.58 && clump < airy) return 0
      if (d > 0.86 && hash3(x, y, z, seed + 9) < 0.34) return 0
      // the underside of every clump sits in its own shade
      return z < bz - br * flat * 0.45 ? under : mat
    })
  }
  for (let i = 0; i < b.mat.length; i++) {
    const m = b.mat[i]
    if (m !== mat && m !== under) continue
    const x = i % b.w, y = Math.floor(i / b.w) % b.h, z = Math.floor(i / (b.w * b.h))
    const cl = hash3(Math.floor((x + 2) / 5), Math.floor((y + 1) / 5), Math.floor(z / 4), seed + 5)
    b.jit[i] = cl < 0.2 ? -1 : cl > 0.84 ? 1 : 0
  }
}

export function oak(seed: number): VoxelModel {
  const W = 60, N = 90, c = (W - 1) / 2
  const b = new VoxelBuilder(W, W, N)
  const lean = (hash3(seed, 2, 2) - 0.5) * 0.08
  trunk(b, z => c + lean * z, c, 0, 50, z => z < 5 ? 8 - z * 0.75 : z < 12 ? 4.9 - (z - 5) * 0.08 : 4.3, seed, 6, EM.bark, EM.barkD)
  // root flares
  for (let k = 0; k < 5; k++) {
    const a = k * Math.PI * 2 / 5 + seed * 1.3
    b.capsule(c + Math.cos(a) * 3, c + Math.sin(a) * 3, 3, c + Math.cos(a) * 12, c + Math.sin(a) * 12, 0, 2.6, 1.1, k % 2 ? EM.bark : EM.barkD)
  }
  // a knot hole
  const ka = seed * 2.4
  b.ellipsoid(c + Math.cos(ka) * 4.2, c + Math.sin(ka) * 4.2, 22, 1.8, 1.8, 2.6, EM.barkD)
  const blobs: [number, number, number, number][] = [[c + lean * 60, c, 62, 17]]
  for (let k = 0; k < 6; k++) {
    const a = seed * 1.7 + k * (Math.PI * 2 / 6)
    const r = 12.5 + hash3(k, seed, 1) * 2.5
    blobs.push([c + lean * 56 + Math.cos(a) * r, c + Math.sin(a) * r, 52 + hash3(k, seed, 2) * 13, 10 + hash3(k, seed, 3) * 3.5])
  }
  blobs.push([c + lean * 70 + 2, c - 1, 75, 11.5])
  // limbs reaching for three of the outer clumps
  for (const k of [1, 3, 5]) {
    const [bx, by, bz] = blobs[k]!
    b.capsule(c + lean * 38, c, 38, bx, by, bz - 3, 2.3, 1.2, EM.bark)
  }
  crown(b, blobs, seed, EM.leaf, EM.leafD, 0.8, 0.3)
  return b.build(`oak${seed}`)
}

export function birch(seed: number): VoxelModel {
  const W = 46, N = 84, c = (W - 1) / 2
  const b = new VoxelBuilder(W, W, N)
  const lean = (hash3(seed, 1, 1) - 0.5) * 0.14
  const cx = (z: number) => c + lean * z
  for (let z = 0; z <= 58; z++) b.cylinder(cx(z), c, z, z, z < 3 ? 3.8 - z * 0.4 : 2.6 - z * 0.012, EM.birch)
  // lenticels: short dark dashes wrapping the bark
  for (let i = 0; i < 34; i++) {
    const z = 3 + Math.floor(hash3(i, seed, 2) * 52)
    const a = hash3(i, seed, 3) * Math.PI * 2
    for (let d = -0.5; d <= 0.5; d += 0.25) b.set(cx(z) + Math.cos(a + d) * 2.4, c + Math.sin(a + d) * 2.4, z, EM.birchD)
  }
  const blobs: [number, number, number, number][] = [[cx(64), c, 66, 9.5]]
  for (let k = 0; k < 5; k++) {
    const a = seed * 2.3 + k * (Math.PI * 2 / 5)
    const r = 7.5 + hash3(k, seed, 6) * 2
    blobs.push([cx(56) + Math.cos(a) * r, c + Math.sin(a) * r, 48 + hash3(k, seed, 4) * 16, 7 + hash3(k, seed, 5) * 2])
  }
  for (const k of [1, 3]) {
    const [bx, by, bz] = blobs[k]!
    b.capsule(cx(40), c, 40, bx, by, bz - 2, 1.5, 0.9, EM.birch)
  }
  crown(b, blobs, seed, EM.leafY, EM.leaf, 0.85, 0.36)
  return b.build(`birch${seed}`)
}

// Pine: stacked drooping skirts with jagged needle edges, pale tips on each tier's rim.
export function pine(seed: number): VoxelModel {
  const W = 46, N = 98, c = (W - 1) / 2
  const b = new VoxelBuilder(W, W, N)
  trunk(b, () => c, c, 0, 84, z => z < 3 ? 4.4 - z * 0.6 : 2.4, seed, 5, EM.bark, EM.barkD)
  const tiers = 7, z0 = 15
  const th = (N - z0) / tiers
  for (let k = 0; k < tiers; k++) {
    const base = z0 + k * th * 0.93
    const Rt = 19.5 * (1 - k / tiers) + 3.4
    const hgt = th * 1.3
    for (let z = Math.floor(base); z < Math.min(N, base + hgt); z++) {
      const t = (z - base) / hgt
      const r0 = Rt * (1 - 0.8 * t)
      for (let y = 0; y < W; y++) {
        for (let x = 0; x < W; x++) {
          const dx = x - c, dy = y - c
          const a = Math.atan2(dy, dx)
          const rr = r0 * (0.82 + 0.18 * Math.abs(Math.sin(a * 5.5 + k * 1.7 + seed)))
          const d = Math.hypot(dx, dy)
          if (d > rr) continue
          // drooping skirt: the outer ring of the lowest slices hangs, the inside is hollow
          if (t < 0.2 && d < rr * 0.6) continue
          const rim = d / Math.max(rr, 0.1)
          b.set(x, y, z, rim < 0.45 ? EM.pineD : EM.pine, rim > 0.84 && t < 0.5 ? 1 : 0)
        }
      }
    }
  }
  return b.build(`pine${seed}`)
}
