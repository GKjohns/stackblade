// Voxel rig: articulated characters for the sprite-stack renderer.
//
// A rig is a tree of PARTS. Each part is a small voxel volume authored in one shared rest space
// (so the rest pose is just "the model"), with a pivot (its joint). A POSE gives every joint a
// rotation (+ optional offset / scale). Posing never interleaves slices: all parts are inverse-
// mapped into ONE combined volume, which is then lit and stacked like any other model.
//
// The animation unit is a pose, not a facing: rotation is free. Clips are lists of held frames
// (ticks @ 60 Hz, SNES-style 8-15 fps cadence). Baked (pose, angle bucket, light) sprites live
// in an LRU; models are rebuilt on demand and prewarmed in idle time.
import { BUCKETS, camLight, camShadowDir } from './bake'
import { MAT, OUTLINE } from './palette'
import { hash3 } from './rng'
import { bakeShadow, cropSprite, makeScratch, outline, renderPart, rimLight, SQUASH, type ShadowMask, type Sprite } from './stack'
import { finalize, VoxelBuilder, type VoxelModel } from './voxel'

// Joint channel: [rx, ry, rz, tx, ty, tz, sx, sy, sz] — degrees, voxels, scale. Trailing values
// may be omitted (rotations default 0, scale 1). Rotation order is Rz · Rx · Ry.
//   rx > 0: a hanging limb swings FORWARD (+y); something above its pivot leans BACK.
//   ry > 0: a hanging limb swings to -x (the character's left); the top tilts to +x.
//   rz > 0: turns to the character's left (forward +y goes toward -x).
export type J = number[]
export type Pose = Record<string, J>

export interface PartSpec {
  name: string
  parent: string | null
  pivot: [number, number, number] // joint position in rest space
  build: (b: VoxelBuilder) => void // draws the part in rest space
}

export interface RigDef {
  name: string
  grid: [number, number, number] // rest-space authoring grid
  center: [number, number] // ground point (x, y) the actor stands on, in rest space
  parts: PartSpec[] // parents before children
  draw: string[] // composite order: later parts overwrite earlier ones
  lag?: Record<string, number> // secondary motion: joints that trail the clip by N frames
  float?: string[] // parts that never define the ground (cloth, weapons); they clip at it instead
}

interface Part {
  name: string
  parent: number
  pivot: [number, number, number]
  x0: number
  y0: number
  z0: number
  w: number
  h: number
  n: number
  mat: Uint8Array
  jit: Int8Array
}

export interface SmearSpec {
  part: string // the part that carries the blade
  a: [number, number, number] // blade base (rest space)
  b: [number, number, number] // blade tip (rest space)
  from: Pose
  to: Pose
  fade: boolean // afterglow: thinner + dithered
  mats?: [number, number, number] // smear sheet materials: hot edge, mid, deep (default white / cyan / sky)
}

const D2R = Math.PI / 180
// combined volume: rest space translated so the ground point sits at the middle
const OW = 144, OH = 144, ON = 112, OZ = 20

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const out: Pose = {}
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const ja = a[k] ?? [], jb = b[k] ?? []
    const j: number[] = []
    for (let i = 0; i < 9; i++) {
      const d = i >= 6 ? 1 : 0
      j.push((ja[i] ?? d) + ((jb[i] ?? d) - (ja[i] ?? d)) * t)
    }
    out[k] = j
  }
  return out
}

// Layer partial poses: later arguments replace whole joints.
export function pose(...layers: Pose[]): Pose {
  return Object.assign({}, ...layers)
}

export class Rig {
  def: RigDef
  parts: Part[] = []
  index = new Map<string, number>()
  order: number[]
  private floats = new Set<number>()
  private ox: number
  private oy: number
  private vol = new Uint8Array(OW * OH * ON)
  private vjit = new Int8Array(OW * OH * ON)
  private T = new Float64Array(0)
  lastGround = 0 // rest-space z of the ground plane in the most recent build()

  constructor(def: RigDef) {
    this.def = def
    const [gw, gh, gn] = def.grid
    def.parts.forEach((spec, i) => {
      const b = new VoxelBuilder(gw, gh, gn)
      spec.build(b)
      let x0 = gw, y0 = gh, z0 = gn, x1 = -1, y1 = -1, z1 = -1
      for (let z = 0; z < gn; z++) for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        if (!b.mat[b.idx(x, y, z)]) continue
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
        if (z < z0) z0 = z
        if (z > z1) z1 = z
      }
      if (x1 < 0) x0 = y0 = z0 = x1 = y1 = z1 = 0
      const w = x1 - x0 + 1, h = y1 - y0 + 1, n = z1 - z0 + 1
      const mat = new Uint8Array(w * h * n), jit = new Int8Array(w * h * n)
      for (let z = 0; z < n; z++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const si = b.idx(x + x0, y + y0, z + z0), di = (z * h + y) * w + x
        mat[di] = b.mat[si]!
        jit[di] = b.jit[si]!
      }
      const parent = spec.parent === null ? -1 : this.index.get(spec.parent)
      if (parent === undefined) throw new Error(`rig ${def.name}: parent of ${spec.name} must come first`)
      this.index.set(spec.name, i)
      this.parts.push({ name: spec.name, parent, pivot: spec.pivot, x0, y0, z0, w, h, n, mat, jit })
    })
    this.order = def.draw.map((n) => {
      const i = this.index.get(n)
      if (i === undefined) throw new Error(`rig ${def.name}: unknown part ${n} in draw order`)
      return i
    })
    for (const n of def.float ?? []) this.floats.add(this.index.get(n)!)
    this.ox = Math.round(OW / 2 - def.center[0] - 0.5)
    this.oy = Math.round(OH / 2 - def.center[1] - 0.5)
    this.T = new Float64Array(this.parts.length * 12)
  }

  // World transform per part: q = A·p + b (rest space → posed space), 12 numbers each.
  solve(p: Pose): Float64Array {
    const T = this.T
    for (let i = 0; i < this.parts.length; i++) {
      const part = this.parts[i]!
      const j = p[part.name]
      const rx = (j?.[0] ?? 0) * D2R, ry = (j?.[1] ?? 0) * D2R, rz = (j?.[2] ?? 0) * D2R
      const tx = j?.[3] ?? 0, ty = j?.[4] ?? 0, tz = j?.[5] ?? 0
      const sx = j?.[6] ?? 1, sy = j?.[7] ?? 1, sz = j?.[8] ?? 1
      const cx = Math.cos(rx), sxn = Math.sin(rx), cy = Math.cos(ry), syn = Math.sin(ry), cz = Math.cos(rz), szn = Math.sin(rz)
      // Rx·Ry
      const a0 = cy, a1 = 0, a2 = syn
      const a3 = sxn * syn, a4 = cx, a5 = -sxn * cy
      const a6 = -cx * syn, a7 = sxn, a8 = cx * cy
      // L = Rz·(Rx·Ry)·S
      const l0 = (cz * a0 - szn * a3) * sx, l1 = (cz * a1 - szn * a4) * sy, l2 = (cz * a2 - szn * a5) * sz
      const l3 = (szn * a0 + cz * a3) * sx, l4 = (szn * a1 + cz * a4) * sy, l5 = (szn * a2 + cz * a5) * sz
      const l6 = a6 * sx, l7 = a7 * sy, l8 = a8 * sz
      const [px, py, pz] = part.pivot
      // local: q = L·(p - P) + P + t
      const bx = px + tx - (l0 * px + l1 * py + l2 * pz)
      const by = py + ty - (l3 * px + l4 * py + l5 * pz)
      const bz = pz + tz - (l6 * px + l7 * py + l8 * pz)
      const o = i * 12
      if (part.parent < 0) {
        T.set([l0, l1, l2, l3, l4, l5, l6, l7, l8, bx, by, bz], o)
      } else {
        const q = part.parent * 12
        const p0 = T[q]!, p1 = T[q + 1]!, p2 = T[q + 2]!, p3 = T[q + 3]!, p4 = T[q + 4]!, p5 = T[q + 5]!
        const p6 = T[q + 6]!, p7 = T[q + 7]!, p8 = T[q + 8]!
        T[o] = p0 * l0 + p1 * l3 + p2 * l6
        T[o + 1] = p0 * l1 + p1 * l4 + p2 * l7
        T[o + 2] = p0 * l2 + p1 * l5 + p2 * l8
        T[o + 3] = p3 * l0 + p4 * l3 + p5 * l6
        T[o + 4] = p3 * l1 + p4 * l4 + p5 * l7
        T[o + 5] = p3 * l2 + p4 * l5 + p5 * l8
        T[o + 6] = p6 * l0 + p7 * l3 + p8 * l6
        T[o + 7] = p6 * l1 + p7 * l4 + p8 * l7
        T[o + 8] = p6 * l2 + p7 * l5 + p8 * l8
        T[o + 9] = p0 * bx + p1 * by + p2 * bz + T[q + 9]!
        T[o + 10] = p3 * bx + p4 * by + p5 * bz + T[q + 10]!
        T[o + 11] = p6 * bx + p7 * by + p8 * bz + T[q + 11]!
      }
    }
    return T
  }

  // Where a rest-space point of `part` ends up under pose `p` (rest-space coords).
  point(p: Pose, part: string, pt: [number, number, number]): [number, number, number] {
    const T = this.solve(p), o = this.index.get(part)! * 12
    return [
      T[o]! * pt[0] + T[o + 1]! * pt[1] + T[o + 2]! * pt[2] + T[o + 9]!,
      T[o + 3]! * pt[0] + T[o + 4]! * pt[1] + T[o + 5]! * pt[2] + T[o + 10]!,
      T[o + 6]! * pt[0] + T[o + 7]! * pt[1] + T[o + 8]! * pt[2] + T[o + 11]!
    ]
  }

  // Pose → one combined, ground-snapped, cropped VoxelModel (pivot = the actor's ground point).
  build(name: string, p: Pose, smear?: SmearSpec): VoxelModel {
    const vol = this.vol, vjit = this.vjit
    vol.fill(0)
    const T = this.solve(p)
    const ox = this.ox, oy = this.oy
    let bx0 = OW, by0 = OH, bz0 = ON, bx1 = -1, by1 = -1, bz1 = -1
    let gz = ON // lowest voxel of the grounded parts
    for (const pi of this.order) {
      const part = this.parts[pi]!
      const grounded = !this.floats.has(pi)
      const o = pi * 12
      const a0 = T[o]!, a1 = T[o + 1]!, a2 = T[o + 2]!, a3 = T[o + 3]!, a4 = T[o + 4]!, a5 = T[o + 5]!
      const a6 = T[o + 6]!, a7 = T[o + 7]!, a8 = T[o + 8]!, tx = T[o + 9]!, ty = T[o + 10]!, tz = T[o + 11]!
      const det = a0 * (a4 * a8 - a5 * a7) - a1 * (a3 * a8 - a5 * a6) + a2 * (a3 * a7 - a4 * a6)
      if (Math.abs(det) < 1e-9) continue
      const id = 1 / det
      const i0 = (a4 * a8 - a5 * a7) * id, i1 = (a2 * a7 - a1 * a8) * id, i2 = (a1 * a5 - a2 * a4) * id
      const i3 = (a5 * a6 - a3 * a8) * id, i4 = (a0 * a8 - a2 * a6) * id, i5 = (a2 * a3 - a0 * a5) * id
      const i6 = (a3 * a7 - a4 * a6) * id, i7 = (a1 * a6 - a0 * a7) * id, i8 = (a0 * a4 - a1 * a3) * id
      // posed AABB of the part's box
      let mnx = 1e9, mny = 1e9, mnz = 1e9, mxx = -1e9, mxy = -1e9, mxz = -1e9
      for (let c = 0; c < 8; c++) {
        const lx = c & 1 ? part.x0 + part.w - 0.5 : part.x0 - 0.5
        const ly = c & 2 ? part.y0 + part.h - 0.5 : part.y0 - 0.5
        const lz = c & 4 ? part.z0 + part.n - 0.5 : part.z0 - 0.5
        const qx = a0 * lx + a1 * ly + a2 * lz + tx, qy = a3 * lx + a4 * ly + a5 * lz + ty, qz = a6 * lx + a7 * ly + a8 * lz + tz
        if (qx < mnx) mnx = qx
        if (qx > mxx) mxx = qx
        if (qy < mny) mny = qy
        if (qy > mxy) mxy = qy
        if (qz < mnz) mnz = qz
        if (qz > mxz) mxz = qz
      }
      const X0 = Math.max(-ox, Math.floor(mnx)), X1 = Math.min(OW - 1 - ox, Math.ceil(mxx))
      const Y0 = Math.max(-oy, Math.floor(mny)), Y1 = Math.min(OH - 1 - oy, Math.ceil(mxy))
      const Z0 = Math.max(-OZ, Math.floor(mnz)), Z1 = Math.min(ON - 1 - OZ, Math.ceil(mxz))
      const { w, h, n, x0, y0, z0, mat, jit } = part
      for (let qz = Z0; qz <= Z1; qz++) {
        for (let qy = Y0; qy <= Y1; qy++) {
          const dx = X0 - tx, dy = qy - ty, dz = qz - tz
          let lx = i0 * dx + i1 * dy + i2 * dz - x0
          let ly = i3 * dx + i4 * dy + i5 * dz - y0
          let lz = i6 * dx + i7 * dy + i8 * dz - z0
          let di = ((qz + OZ) * OH + qy + oy) * OW + X0 + ox
          for (let qx = X0; qx <= X1; qx++, di++, lx += i0, ly += i3, lz += i6) {
            const sx = Math.round(lx)
            if (sx < 0 || sx >= w) continue
            const sy = Math.round(ly)
            if (sy < 0 || sy >= h) continue
            const sz = Math.round(lz)
            if (sz < 0 || sz >= n) continue
            const si = (sz * h + sy) * w + sx
            const m = mat[si]!
            if (!m) continue
            vol[di] = m
            vjit[di] = jit[si]!
            if (qx < bx0) bx0 = qx
            if (qx > bx1) bx1 = qx
            if (qy < by0) by0 = qy
            if (qy > by1) by1 = qy
            if (qz < bz0) bz0 = qz
            if (qz > bz1) bz1 = qz
            if (grounded && qz < gz) gz = qz
          }
        }
      }
    }
    if (bx1 < 0) {
      bx0 = by0 = bz0 = 0
      bx1 = by1 = bz1 = 0
    }
    const ground = gz < ON ? gz : bz0 // the lowest grounded voxel stands on the ground
    this.lastGround = ground
    if (smear) {
      const put = (x: number, y: number, z: number, m: number) => {
        x = Math.round(x)
        y = Math.round(y)
        z = Math.round(z)
        if (z < ground || x < -ox || y < -oy || x >= OW - ox || y >= OH - oy || z >= ON - OZ) return
        const di = ((z + OZ) * OH + y + oy) * OW + x + ox
        if (vol[di]) return
        vol[di] = m
        vjit[di] = 0
        if (x < bx0) bx0 = x
        if (x > bx1) bx1 = x
        if (y < by0) by0 = y
        if (y > by1) by1 = y
        if (z > bz1) bz1 = z
      }
      const pi = this.index.get(smear.part)!
      const tip0 = this.point(smear.from, smear.part, smear.b), tip1 = this.point(smear.to, smear.part, smear.b)
      const travel = Math.hypot(tip1[0] - tip0[0], tip1[1] - tip0[1], tip1[2] - tip0[2])
      const K = Math.max(8, Math.ceil(travel * 2.4))
      const len = Math.hypot(smear.b[0] - smear.a[0], smear.b[1] - smear.a[1], smear.b[2] - smear.a[2])
      const L = Math.ceil(len * 1.6)
      const [mW, mC, mS] = smear.mats ?? [MAT.smearW, MAT.smearC, MAT.smearS]
      for (let k = 0; k <= K; k++) {
        const t = k / K
        const Tk = this.solve(lerpPose(smear.from, smear.to, t)), o = pi * 12
        for (let s = 0; s <= L; s++) {
          const u = s / L // 0 base → 1 tip
          // the sheet narrows toward the oldest edge, like a brushed arc
          const inner = smear.fade ? 0.62 : 0.3 + (1 - t) * 0.35
          if (u < inner) continue
          const lx = smear.a[0] + (smear.b[0] - smear.a[0]) * u
          const ly = smear.a[1] + (smear.b[1] - smear.a[1]) * u
          const lz = smear.a[2] + (smear.b[2] - smear.a[2]) * u
          const qx = Tk[o]! * lx + Tk[o + 1]! * ly + Tk[o + 2]! * lz + Tk[o + 9]!
          const qy = Tk[o + 3]! * lx + Tk[o + 4]! * ly + Tk[o + 5]! * lz + Tk[o + 10]!
          const qz = Tk[o + 6]! * lx + Tk[o + 7]! * ly + Tk[o + 8]! * lz + Tk[o + 11]!
          const edge = (u - inner) / (1 - inner)
          const h = hash3(Math.round(qx), Math.round(qy), Math.round(qz), 91)
          // dither out the old end of the sweep (and the whole afterglow)
          if (smear.fade ? h < 0.5 : t < 0.35 && h > t / 0.35 + 0.15) continue
          const m = edge > 0.66 ? mW : edge > 0.3 ? mC : mS
          put(qx, qy, qz, m)
          put(qx, qy, qz + 1, m)
          put(qx + 1, qy, qz, m)
        }
      }
    }
    const w = bx1 - bx0 + 1, h = by1 - by0 + 1, n = bz1 - ground + 1
    const mat = new Uint8Array(w * h * n), jit = new Int8Array(w * h * n)
    for (let z = 0; z < n; z++) {
      for (let y = 0; y < h; y++) {
        const si = ((z + ground + OZ) * OH + y + by0 + oy) * OW + bx0 + ox
        mat.set(vol.subarray(si, si + w), (z * h + y) * w)
        jit.set(vjit.subarray(si, si + w), (z * h + y) * w)
      }
    }
    return finalize(name, w, h, n, mat, jit, this.def.center[0] - bx0, this.def.center[1] - by0)
  }
}

// ------------------------------------------------------------------ clips

export interface Frame {
  pose: Pose
  ticks: number // hold, in 60 Hz game ticks
  lift?: number // extra height in px (both feet off the ground)
  smear?: { from?: number, to?: number, fade?: boolean } // sweep the blade between two frames of this clip (default: previous → this)
}

export interface Clip {
  name: string
  loop: boolean
  frames: Frame[]
}

export interface CFrame {
  id: number
  clip: string
  index: number
  pose: Pose
  ticks: number
  lift: number
  smear: SmearSpec | null
}

export interface CClip {
  name: string
  loop: boolean
  frames: CFrame[]
  total: number
}

export interface Blade { part: string, a: [number, number, number], b: [number, number, number], mats?: [number, number, number] }

let bankUid = 0

// A rig + its clips + the caches. One per character type.
export class RigBank {
  rig: Rig
  clips = new Map<string, CClip>()
  frames: CFrame[] = []
  modelCap = 24
  spriteCap = 2400
  builds = 0
  bakes = 0
  private models = new Map<number, VoxelModel>()
  private sprites = new Map<number, Sprite>()
  private shadows = new Map<number, ShadowMask>()
  private queue: number[] = []
  private blade: Blade | null
  private grounds = new Map<number, number>()
  private anchors = new Map<string, [number, number, number]>()
  uid = ++bankUid

  constructor(rig: Rig, clips: Clip[], blade: Blade | null = null) {
    this.rig = rig
    this.blade = blade
    const lag = rig.def.lag ?? {}
    for (const c of clips) {
      const n = c.frames.length
      const lagged = c.frames.map((f, i) => {
        const p: Pose = { ...f.pose }
        for (const [joint, by] of Object.entries(lag)) {
          const src = c.loop ? (((i - by) % n) + n) % n : Math.max(0, i - by)
          const v = c.frames[src]!.pose[joint]
          p[joint] = v ?? []
        }
        return p
      })
      const frames: CFrame[] = c.frames.map((f, i) => {
        let smear: SmearSpec | null = null
        if (f.smear && blade) {
          const from = lagged[f.smear.from ?? i - 1]!, to = lagged[f.smear.to ?? i]!
          smear = { ...blade, from, to, fade: !!f.smear.fade }
        }
        const cf: CFrame = { id: this.frames.length, clip: c.name, index: i, pose: lagged[i]!, ticks: f.ticks, lift: f.lift ?? 0, smear }
        this.frames.push(cf)
        return cf
      })
      this.clips.set(c.name, { name: c.name, loop: c.loop, frames, total: frames.reduce((s, f) => s + f.ticks, 0) })
    }
  }

  // The held frame at `tick` (60 Hz game ticks since the clip started).
  at(clip: string, tick: number): CFrame {
    const c = this.clips.get(clip)!
    let t = c.loop ? ((tick % c.total) + c.total) % c.total : Math.max(0, tick)
    for (const f of c.frames) {
      if (t < f.ticks) return f
      t -= f.ticks
    }
    return c.frames[c.frames.length - 1]!
  }

  model(f: CFrame, smear = true): VoxelModel {
    const withSmear = smear && !!f.smear
    const k = f.id * 2 + (withSmear ? 1 : 0)
    let m = this.models.get(k)
    if (m) {
      this.models.delete(k)
      this.models.set(k, m)
      return m
    }
    m = this.rig.build(`${this.rig.def.name}:${f.clip}${f.index}`, f.pose, withSmear ? f.smear! : undefined)
    this.grounds.set(f.id, this.rig.lastGround)
    this.builds++
    this.models.set(k, m)
    if (this.models.size > this.modelCap) this.models.delete(this.models.keys().next().value!)
    return m
  }

  // Baked, outlined, rim-lit sprite of a frame at an angle bucket, lit for camera octant cam8.
  sprite(f: CFrame, bucket: number, cam8: number, smear = true): Sprite {
    const k = ((f.id * 2 + (smear && f.smear ? 1 : 0)) * BUCKETS + bucket) * 8 + cam8
    let sp = this.sprites.get(k)
    if (sp) {
      this.sprites.delete(k)
      this.sprites.set(k, sp)
      return sp
    }
    sp = bakeRigSprite(this.model(f, smear), bucket / BUCKETS * Math.PI * 2, cam8 * Math.PI / 4)
    this.bakes++
    this.sprites.set(k, sp)
    if (this.sprites.size > this.spriteCap) this.sprites.delete(this.sprites.keys().next().value!)
    return sp
  }

  // Pose-accurate ground shadow (the blade and cape cast too; the smear never does).
  shadow(f: CFrame, bucket: number, cam8: number): ShadowMask {
    const k = (f.id * BUCKETS + bucket) * 8 + cam8
    let sh = this.shadows.get(k)
    if (sh) {
      this.shadows.delete(k)
      this.shadows.set(k, sh)
      return sh
    }
    const [sx, sy] = camShadowDir(cam8 * Math.PI / 4)
    sh = bakeShadow(this.model(f, false), bucket / BUCKETS * Math.PI * 2, sx, sy)
    this.shadows.set(k, sh)
    if (this.shadows.size > this.spriteCap) this.shadows.delete(this.shadows.keys().next().value!)
    return sh
  }

  // Where a rest-space point of `part` sits in frame f, relative to the actor's ground point
  // (model x, y; z = height above the ground). For effects that hang off the pose (glints, glow).
  anchor(f: CFrame, part: string, pt: [number, number, number]): [number, number, number] {
    const k = `${f.id}|${part}|${pt[0]},${pt[1]},${pt[2]}`
    let a = this.anchors.get(k)
    if (!a) {
      if (!this.grounds.has(f.id)) this.model(f, false)
      const q = this.rig.point(f.pose, part, pt)
      const [cx, cy] = this.rig.def.center
      a = [q[0] - cx, q[1] - cy, q[2] - this.grounds.get(f.id)!]
      this.anchors.set(k, a)
    }
    return a
  }

  get bladeDef() { return this.blade }

  has(f: CFrame, bucket: number, cam8: number, smear = true) {
    return this.sprites.has(((f.id * 2 + (smear && f.smear ? 1 : 0)) * BUCKETS + bucket) * 8 + cam8)
  }

  // Queue every frame at (bucket, cam8) for idle-time baking; newest request goes first.
  prime(bucket: number, cam8: number) {
    const key = bucket * 8 + cam8
    this.queue = this.queue.filter(q => (q & 1023) !== key)
    const add: number[] = []
    for (const f of this.frames) add.push(f.id * 1024 + key)
    this.queue = add.concat(this.queue).slice(0, this.frames.length * 12)
  }

  drain(budgetMs: number) {
    const t0 = performance.now()
    while (this.queue.length && performance.now() - t0 < budgetMs) {
      const q = this.queue.shift()!
      const f = this.frames[Math.floor(q / 1024)]!
      const key = q & 1023
      if (!this.has(f, key >> 3, key & 7)) {
        this.sprite(f, key >> 3, key & 7)
        this.shadow(f, key >> 3, key & 7)
      }
    }
  }

  get pending() { return this.queue.length }
}

export function bucketOf(angle: number) {
  const b = Math.round(angle / (Math.PI * 2) * BUCKETS) % BUCKETS
  return b < 0 ? b + BUCKETS : b
}

export function cam8Of(cam: number) {
  const b = Math.round(cam / (Math.PI / 4)) % 8
  return b < 0 ? b + 8 : b
}

// angle: model rotation relative to the camera; lightCam: camera angle the light is resolved for
export function bakeRigSprite(m: VoxelModel, angle: number, lightCam: number): Sprite {
  const R = Math.hypot(Math.max(m.px, m.w - 1 - m.px), Math.max(m.py, m.h - 1 - m.py)) + 2
  const w = Math.ceil(2 * R) + 6
  const h = Math.ceil(2 * R * SQUASH + m.n) + 8
  const sc = makeScratch(w, h)
  const ax = Math.floor(w / 2), ay = Math.ceil(R * SQUASH + m.n) + 4
  renderPart(sc, m, { angle, ox: ax, oy: ay, light: camLight(lightCam), shadeBias: 0.06 })
  outline(sc, OUTLINE)
  rimLight(sc)
  return cropSprite(sc, ax, ay)
}
