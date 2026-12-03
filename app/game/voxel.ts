// Voxel volumes: Uint8Array[w*h*n] of material ids, z = 0 is the ground slice.
// Local +y is the model's "front" (faces down on the sheet).
import { hash3 } from './rng'

export interface VoxelModel {
  name: string
  w: number
  h: number
  n: number
  mat: Uint8Array
  // precomputed per voxel: normal (x,y,z) and ambient occlusion [0..1], filled by finalize()
  nx: Float32Array
  ny: Float32Array
  nz: Float32Array
  occ: Float32Array
  // optional tone jitter per voxel (-1, 0, +1 ramp steps) for organic texture
  jit: Int8Array
  // pivot in local voxel space (defaults to the symmetric centre)
  px: number
  py: number
}

export class VoxelBuilder {
  w: number
  h: number
  n: number
  mat: Uint8Array
  jit: Int8Array
  constructor(w: number, h: number, n: number) {
    this.w = w
    this.h = h
    this.n = n
    this.mat = new Uint8Array(w * h * n)
    this.jit = new Int8Array(w * h * n)
  }

  idx(x: number, y: number, z: number) { return (z * this.h + y) * this.w + x }
  in(x: number, y: number, z: number) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.h && z < this.n
  }

  set(x: number, y: number, z: number, m: number, j = 0) {
    x = Math.round(x)
    y = Math.round(y)
    z = Math.round(z)
    if (!this.in(x, y, z)) return
    const i = this.idx(x, y, z)
    this.mat[i] = m
    this.jit[i] = j
  }

  get(x: number, y: number, z: number) {
    if (!this.in(x, y, z)) return 0
    return this.mat[this.idx(x, y, z)]!
  }

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: number) {
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, z, m)
  }

  // ellipsoid centred at (cx,cy,cz) with radii; fn may return material or 0 to skip
  ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number,
    m: number | ((x: number, y: number, z: number, d: number) => number)) {
    for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const dx = (x - cx) / rx, dy = (y - cy) / ry, dz = (z - cz) / rz
          const d = dx * dx + dy * dy + dz * dz
          if (d <= 1) {
            const mm = typeof m === 'number' ? m : m(x, y, z, d)
            if (mm) this.set(x, y, z, mm)
          }
        }
      }
    }
  }

  cylinder(cx: number, cy: number, z0: number, z1: number, r: number | ((z: number) => number), m: number) {
    for (let z = z0; z <= z1; z++) {
      const rr = typeof r === 'number' ? r : r(z)
      for (let y = Math.floor(cy - rr); y <= Math.ceil(cy + rr); y++) {
        for (let x = Math.floor(cx - rr); x <= Math.ceil(cx + rr); x++) {
          const dx = x - cx, dy = y - cy
          if (dx * dx + dy * dy <= rr * rr + 0.25) this.set(x, y, z, m)
        }
      }
    }
  }

  // Random tone jitter on a material so large surfaces cluster rather than band
  speckle(m: number, seed: number, chance = 0.18) {
    for (let i = 0; i < this.mat.length; i++) {
      if (this.mat[i] !== m) continue
      const r = hash3(i, seed, 3)
      this.jit[i] = r < chance ? -1 : r > 1 - chance ? 1 : 0
    }
  }

  build(name: string, px?: number, py?: number): VoxelModel {
    return finalize(name, this.w, this.h, this.n, this.mat, this.jit, px, py)
  }
}

export function finalize(name: string, w: number, h: number, n: number, mat: Uint8Array, jit: Int8Array,
  px?: number, py?: number): VoxelModel {
  const N = w * h * n
  const nx = new Float32Array(N), ny = new Float32Array(N), nz = new Float32Array(N), occ = new Float32Array(N)
  const filled = (x: number, y: number, z: number) =>
    x >= 0 && y >= 0 && z >= 0 && x < w && y < h && z < n && mat[(z * h + y) * w + x] !== 0 ? 1 : 0
  const R = 2
  for (let z = 0; z < n; z++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (z * h + y) * w + x
        if (!mat[i]) continue
        let gx = 0, gy = 0, gz = 0, cnt = 0, tot = 0
        for (let dz = -R; dz <= R; dz++) {
          for (let dy = -R; dy <= R; dy++) {
            for (let dx = -R; dx <= R; dx++) {
              if (!dx && !dy && !dz) continue
              const f = filled(x + dx, y + dy, z + dz)
              gx += dx * f
              gy += dy * f
              gz += dz * f
              if (dz >= 0) {
                tot++
                cnt += f
              }
            }
          }
        }
        // ground counts as solid for normals of the bottom slice
        let ex = -gx, ey = -gy, ez = -gz + (z === 0 ? 0 : 0)
        const len = Math.hypot(ex, ey, ez)
        if (len < 1e-3) {
          ex = 0
          ey = 0
          ez = 1
        } else {
          ex /= len
          ey /= len
          ez /= len
        }
        nx[i] = ex
        ny[i] = ey
        nz[i] = ez
        occ[i] = cnt / tot
      }
    }
  }
  return {
    name, w, h, n, mat, nx, ny, nz, occ, jit,
    px: px ?? (w - 1) * 0.5,
    py: py ?? (h - 1) * 0.5
  }
}
