// Small ground props generated in code from voxel primitives. Trees, rocks and logs live in
// props/, enemies in the *Rig.ts files.
import { MAT } from './palette'
import { hash3 } from './rng'
import { VoxelBuilder, type VoxelModel } from './voxel'

// ---------- props ----------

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
