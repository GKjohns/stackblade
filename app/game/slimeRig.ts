// Dew slime: a fat glossy jelly dome with huge eyes and a floppy two-segment cowlick that lags
// the body. It has no skeleton — every clip is squash and stretch on the body joint (volume is
// roughly preserved: wide = short, narrow = tall), the cowlick whipping after it, a swap of face
// (the expressions are separate parts; unused ones are scaled to zero) and five droplets that
// only exist in the splat / burst frames.
import { EM } from './enemyMats'
import { Rig, type Clip, type Frame, type PartSpec, type Pose, type RigDef } from './rig'
import { VoxelBuilder } from './voxel'

const G: [number, number, number] = [48, 48, 40]
const C = 23.5
const RX = 13, RY = 12, RZ = 16

function dome(b: VoxelBuilder) {
  b.ellipsoid(C, C, 0, RX, RY, RZ, (_x, _y, z) => z <= 1 ? EM.slimeD : EM.slime)
  // the base bulges like a settled drop
  b.ellipsoid(C, C, 1.5, RX + 1.3, RY + 1.3, 3.4, (_x, _y, z) => z <= 1 ? EM.slimeD : EM.slime)
}

// outermost voxel along a direction from the dome's centre
function surface(b: VoxelBuilder, dx: number, dy: number, dz: number): [number, number, number] | null {
  for (let t = 1.3; t > 0.3; t -= 0.02) {
    const x = Math.round(C + dx * RX * t), y = Math.round(C + dy * RY * t), z = Math.round(dz * RZ * t)
    if (b.get(x, y, z)) return [x, y, z]
  }
  return null
}

type Put = (x: number, z: number, m: number) => void
// faces are painted onto (and one voxel into) the dome's front surface, so they deform with it
function face(draw: (put: Put) => void) {
  return (b: VoxelBuilder) => {
    const t = new VoxelBuilder(...G)
    dome(t)
    draw((x, z, m) => {
      const y = t.front(x, z)
      if (y < 0) return
      b.set(x, y, z, m)
      b.set(x, y - 1, z, m)
    })
  }
}
const EYES = [16, 28] // left edge of each 4-wide eye
const blush = (put: Put) => {
  for (const x of [13, 14, 33, 34]) put(x, 4, EM.blush)
}
const smile = (put: Put) => {
  put(22, 4, EM.ink)
  put(25, 4, EM.ink)
  put(23, 3, EM.ink)
  put(24, 3, EM.ink)
}

const parts: PartSpec[] = [
  {
    name: 'body', parent: null, pivot: [C, C, 0],
    build(b) {
      dome(b)
      // specular: a fat highlight on the upper front-left, a smaller echo on the back-right
      for (const [dx, dy, dz, n] of [[-0.5, 0.42, 0.76, 3], [0.46, -0.5, 0.74, 2]] as [number, number, number, number][]) {
        const p = surface(b, dx, dy, dz)
        if (!p) continue
        for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) for (let d = -1; d <= 1; d++) if (b.get(p[0] + i, p[1] + d, p[2] - j)) b.set(p[0] + i, p[1] + d, p[2] - j, EM.white)
        for (let d = -2; d <= 0; d++) if (b.get(p[0] - 1, p[1] + d, p[2] - 4)) b.set(p[0] - 1, p[1] + d, p[2] - 4, EM.white)
      }
    }
  },
  {
    name: 'faceIdle', parent: 'body', pivot: [C, C + RY, 6],
    build: face((put) => {
      for (const ex of EYES) {
        for (let z = 5; z <= 10; z++) for (let x = ex; x < ex + 4; x++) {
          if ((z === 5 || z === 10) && (x === ex || x === ex + 3)) continue // rounded corners
          put(x, z, EM.ink)
        }
        for (const [x, z] of [[1, 9], [2, 9], [1, 8], [2, 8], [2, 6]] as [number, number][]) put(ex + (ex === 16 ? x : x - 0), z, EM.white)
      }
      smile(put)
      blush(put)
    })
  },
  {
    name: 'faceBlink', parent: 'body', pivot: [C, C + RY, 6],
    build: face((put) => {
      // happy shut eyes: two little arches
      for (const ex of EYES) {
        put(ex, 6, EM.ink)
        put(ex + 1, 7, EM.ink)
        put(ex + 2, 7, EM.ink)
        put(ex + 3, 6, EM.ink)
      }
      smile(put)
      blush(put)
    })
  },
  {
    name: 'faceStrain', parent: 'body', pivot: [C, C + RY, 6],
    build: face((put) => {
      // > < and a gritted line
      for (const [ex, s] of [[16, 1], [31, -1]] as [number, number][]) {
        put(ex, 9, EM.ink)
        put(ex + s, 8, EM.ink)
        put(ex + 2 * s, 7, EM.ink)
        put(ex + s, 6, EM.ink)
        put(ex, 5, EM.ink)
      }
      for (let x = 22; x <= 25; x++) put(x, 3, EM.ink)
      blush(put)
    })
  },
  {
    name: 'faceWow', parent: 'body', pivot: [C, C + RY, 6],
    build: face((put) => {
      // saucer eyes, round open mouth
      for (const ex of [16, 28]) {
        for (let z = 5; z <= 10; z++) for (let x = ex; x < ex + 4; x++) put(x, z, EM.ink)
        for (const [x, z] of [[0, 10], [1, 10], [0, 9], [1, 9], [3, 6]] as [number, number][]) put(ex + x, z, EM.white)
      }
      for (let z = 2; z <= 4; z++) for (let x = 22; x <= 25; x++) put(x, z, z === 4 || x === 22 || x === 25 ? EM.ink : EM.mouth)
    })
  },
  {
    name: 'faceDead', parent: 'body', pivot: [C, C + RY, 6],
    build: face((put) => {
      // x x and a wobbly mouth
      for (const ex of EYES) {
        for (const [x, z] of [[0, 9], [3, 9], [1, 8], [2, 8], [1, 7], [2, 7], [0, 6], [3, 6]] as [number, number][]) put(ex + x, z, EM.ink)
      }
      for (const [x, z] of [[21, 3], [22, 4], [23, 3], [24, 4], [25, 3], [26, 4]] as [number, number][]) put(x, z, EM.ink)
    })
  },
  {
    // the cowlick: a fat jelly curl that flops to the slime's right
    name: 'tip1', parent: 'body', pivot: [C + 1, C - 1, 15],
    build(b) {
      b.capsule(C + 0.5, C - 1, 14, C + 2, C - 1, 21, 2.7, 2, EM.slime)
    }
  },
  {
    name: 'tip2', parent: 'tip1', pivot: [C + 2, C - 1, 21],
    build(b) {
      b.capsule(C + 2, C - 1, 21, C + 6.5, C - 1, 23, 2.1, 1.7, EM.slime)
      b.capsule(C + 6.5, C - 1, 23, C + 9, C - 1, 20, 1.7, 1.2, EM.slimeL) // the curl hooks back down
    }
  },
  ...[0, 1, 2, 3, 4].map((k): PartSpec => ({
    name: 'drop' + k, parent: null, pivot: [C, C, 2],
    build(b) {
      const r = k % 2 ? 1.7 : 2.3
      b.ellipsoid(C, C, 2, r, r, r, (_x, _y, z) => z >= 3 ? EM.slimeL : EM.slime)
    }
  }))
]

export const SLIME_RIG_DEF: RigDef = {
  name: 'slime',
  grid: G,
  center: [C, C],
  parts,
  draw: ['body', 'tip1', 'tip2', 'faceIdle', 'faceBlink', 'faceStrain', 'faceWow', 'faceDead', 'drop0', 'drop1', 'drop2', 'drop3', 'drop4'],
  lag: { tip1: 1, tip2: 2 },
  float: ['tip1', 'tip2', 'faceIdle', 'faceBlink', 'faceStrain', 'faceWow', 'faceDead', 'drop0', 'drop1', 'drop2', 'drop3', 'drop4']
}

export function makeSlimeRig() {
  return new Rig(SLIME_RIG_DEF)
}

// ------------------------------------------------------------------ clips

type Face = 'idle' | 'blink' | 'strain' | 'wow' | 'dead' | 'none'
const FACES: Record<Face, string> = { idle: 'faceIdle', blink: 'faceBlink', strain: 'faceStrain', wow: 'faceWow', dead: 'faceDead', none: '' }
const HIDE = [0, 0, 0, 0, 0, 0, 0, 0, 0]

interface Opts {
  lean?: number // rx: > 0 leans back
  roll?: number // ry
  sy?: number // depth scale, if different from the width
  tip?: [number, number] // cowlick flop (deg): [root, curl]; > 0 flops further over
  drops?: [number, number, number][] // droplet offsets from the ground point
}

// sx: footprint scale, sz: height scale.
function P(sx: number, sz: number, fc: Face, o: Opts = {}): Pose {
  const sy = o.sy ?? sx
  const p: Pose = { body: [o.lean ?? 0, o.roll ?? 0, 0, 0, 0, 0, sx, sy, sz] }
  for (const [k, name] of Object.entries(FACES)) if (name) p[name] = k === fc ? [] : HIDE
  // the cowlick keeps its size while the body squashes under it
  const [t1, t2] = o.tip ?? [0, 0]
  // (but melts away with a puddle instead of stretching into a needle)
  const inv = (v: number) => Math.min(1.5, Math.max(0.7, 1 / v))
  p.tip1 = sz < 0.3 ? HIDE : [0, t1, 0, 0, 0, 0, inv(sx), inv(sy), inv(sz)]
  p.tip2 = [0, t2]
  for (let k = 0; k < 5; k++) {
    const d = o.drops?.[k]
    p['drop' + k] = d ? [0, 0, 0, d[0], d[1], d[2]] : HIDE
  }
  return p
}
const f = (p: Pose, ticks: number, extra: Partial<Frame> = {}): Frame => ({ pose: p, ticks, ...extra })
// droplets thrown out in a ring of radius r at height z (slightly irregular)
const ring = (r: number, z: number, turn = 0): [number, number, number][] =>
  [0, 1, 2, 3, 4].map((k) => {
    const a = turn + k * Math.PI * 2 / 5 + (k % 2) * 0.3
    return [Math.cos(a) * r * (k % 2 ? 0.9 : 1.08), Math.sin(a) * r, Math.max(0, z + (k % 3 - 1) * 2)]
  })

// idle: a slow jelly wobble with one happy blink per loop (8 frames, 8-tick holds)
const idle: Clip = {
  name: 'idle', loop: true,
  frames: [
    f(P(1, 1, 'idle'), 8),
    f(P(1.05, 0.93, 'idle', { tip: [8, 10] }), 8),
    f(P(1.01, 0.99, 'idle', { tip: [3, 4] }), 8),
    f(P(0.96, 1.07, 'idle', { tip: [-8, -8] }), 8),
    f(P(1, 1, 'idle'), 8),
    f(P(1.06, 0.92, 'blink', { tip: [10, 12] }), 8),
    f(P(1.01, 0.99, 'idle', { tip: [3, 4] }), 8),
    f(P(0.96, 1.07, 'idle', { tip: [-8, -8] }), 8)
  ]
}

// crouch: the 0.28 s telegraph — sinks, spreads, strains (5 + 6 + 6 ticks)
const crouch: Clip = {
  name: 'crouch', loop: false,
  frames: [
    f(P(1.1, 0.84, 'idle', { tip: [12, 14] }), 5),
    f(P(1.2, 0.68, 'strain', { tip: [24, 26] }), 6),
    f(P(1.27, 0.57, 'strain', { tip: [34, 36], lean: 5 }), 6)
  ]
}

// leap: picked by vertical speed — launch (full stretch), rise, apex (round), fall (teardrop)
const leap: Clip = {
  name: 'leap', loop: false,
  frames: [
    f(P(0.76, 1.44, 'wow', { tip: [-16, -14], lean: -8 }), 4),
    f(P(0.88, 1.2, 'wow', { tip: [-10, -6], lean: -5 }), 4),
    f(P(1.05, 0.96, 'wow', { tip: [6, 14] }), 4),
    f(P(0.9, 1.17, 'wow', { tip: [-26, -30], lean: 6 }), 4)
  ]
}

// land: splat with droplets, rebound, settle (3 + 4 + 4 + 3 ticks)
const land: Clip = {
  name: 'land', loop: false,
  frames: [
    f(P(1.44, 0.4, 'strain', { tip: [56, 40], drops: ring(19, 2) }), 3),
    f(P(0.88, 1.25, 'blink', { tip: [-18, -14], drops: ring(23, 0, 0.2).slice(0, 3) }), 4),
    f(P(1.09, 0.89, 'idle', { tip: [16, 18] }), 4),
    f(P(0.98, 1.03, 'idle', { tip: [-5, -4] }), 3)
  ]
}

// hurt: dented away from the blow, then a rubbery rebound (5 + 7 ticks)
const hurt: Clip = {
  name: 'hurt', loop: false,
  frames: [
    f(P(1.2, 0.88, 'strain', { sy: 0.8, lean: 18, tip: [-36, -30], drops: [[-9, 12, 9], [10, 13, 6]] }), 5),
    f(P(0.9, 1.12, 'strain', { sy: 1.08, lean: -9, tip: [28, 30] }), 7)
  ]
}

// death: tenses, bursts, and the puddle soaks away (4 + 4 + 5 + 6 + 8 + 8 ticks)
const death: Clip = {
  name: 'death', loop: false,
  frames: [
    f(P(0.8, 1.38, 'dead', { tip: [-20, -20] }), 4),
    f(P(1.5, 0.5, 'dead', { tip: [50, 40], drops: ring(13, 8) }), 4),
    f(P(1.75, 0.22, 'none', { tip: [80, 40], drops: ring(22, 11, 0.3) }), 5),
    f(P(1.55, 0.14, 'none', { tip: [88, 30], drops: ring(28, 3, 0.5) }), 6),
    f(P(1.1, 0.1, 'none', { tip: [90, 20], drops: ring(30, 0, 0.6).slice(0, 3) }), 8),
    f(P(0.6, 0.08, 'none', { tip: [90, 10] }), 8)
  ]
}

// spawn: wells up out of a puddle (8 + 8 + 6 + 6 + 5 ticks)
const spawn: Clip = {
  name: 'spawn', loop: false,
  frames: [
    f(P(0.6, 0.14, 'none', { tip: [90, 20] }), 8),
    f(P(1.25, 0.5, 'blink', { tip: [50, 30] }), 8),
    f(P(0.84, 1.3, 'wow', { tip: [-18, -14] }), 6),
    f(P(1.08, 0.9, 'idle', { tip: [14, 16] }), 6),
    f(P(1, 1, 'idle'), 5)
  ]
}

const rest: Clip = { name: 'rest', loop: false, frames: [f(P(1, 1, 'idle'), 60)] }

export const SLIME_CLIPS: Clip[] = [idle, crouch, leap, land, hurt, death, spawn, rest]
