// Small ground props generated in code from voxel primitives. Trees, rocks and logs live in
// props/, enemies in the *Rig.ts files.
import { EM } from './enemyMats'
import { MAT } from './palette'
import { hash3 } from './rng'
import { VoxelBuilder, type VoxelModel } from './voxel'

// ---------- props ----------

// A flat-topped stepping stone: dark wet flanks, a pale dry top and a pad of moss, so it stands
// out on dark water. Footprint (6 x 5.2) is what the hop distances were tuned on.
export function steppingStone(seed: number): VoxelModel {
  const b = new VoxelBuilder(14, 14, 4)
  b.ellipsoid(6.5, 6.5, 0, 6, 5.2, 6.4, (_x, _y, z) => z >= 2 ? EM.slab : EM.rockD)
  b.speckle(EM.slab, seed, 0.1)
  // one pad of moss on the top, off to a side
  const a = hash3(seed, 1, 1) * Math.PI * 2
  const mx = 6.5 + Math.cos(a) * 2.6, my = 6.5 + Math.sin(a) * 2.2
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 14; x++) {
      const d = Math.hypot(x - mx, y - my)
      if (d > 2.3 || (d > 1.5 && hash3(x, y, 2, seed) < 0.5)) continue
      for (let z = 3; z >= 2; z--) {
        if (b.get(x, y, z)) {
          b.set(x, y, z, EM.moss, d < 1 ? 1 : 0)
          break
        }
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
