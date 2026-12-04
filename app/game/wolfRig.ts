// Ridge wolf: 16 parts in a 40x72x48 rest space (+y is the nose). A stocky slate wolf with a
// head nearly as wide as its shoulders, flared cream cheek ruffs, tall pink-lined ears, a dark
// saddle with raised hackles, cream socks and a fat cream-tipped tail carried high.
//
// Seen end-on a quadruped collapses into a column, so the design leans on things that survive
// that view: the wide face mask and ears, shoulders broader than the waist, legs set outside
// the barrel, and a tail that never sits on the centre line (every clip swings it to one side).
import { EM } from './enemyMats'
import { pose, Rig, type Clip, type Frame, type PartSpec, type Pose, type RigDef } from './rig'
import type { VoxelBuilder } from './voxel'

const C = 19.5
const HIP_Y = 27, SH_Y = 38
const LEGX = 5.8

function foreUp(s: number) {
  return (b: VoxelBuilder) => b.capsule(C + s * LEGX, SH_Y, 14, C + s * LEGX, SH_Y - 0.5, 7.5, 2.5, 1.9, EM.wFur)
}
function foreLo(s: number) {
  return (b: VoxelBuilder) => {
    const x = C + s * LEGX
    b.capsule(x, SH_Y - 0.5, 7.5, x, SH_Y, 2, 1.8, 1.6, (_x, _y, z) => z <= 4 ? EM.wPaw : EM.wFur)
    b.ellipsoid(x, SH_Y + 1, 1, 2.2, 3, 1.5, EM.wPaw)
  }
}
function hindUp(s: number) {
  return (b: VoxelBuilder) => b.capsule(C + s * LEGX, HIP_Y, 14.5, C + s * LEGX, HIP_Y + 2, 8, 3.3, 2.1, EM.wFur)
}
function hindLo(s: number) {
  return (b: VoxelBuilder) => {
    const x = C + s * LEGX
    // hock: back and down, then the long foot
    b.capsule(x, HIP_Y + 2, 8, x, HIP_Y - 1.5, 4.5, 2, 1.6, EM.wFur)
    b.capsule(x, HIP_Y - 1.5, 4.5, x, HIP_Y - 0.5, 1.6, 1.6, 1.5, (_x, _y, z) => z <= 3 ? EM.wPaw : EM.wFur)
    b.ellipsoid(x, HIP_Y + 0.6, 1, 2.2, 3, 1.5, EM.wPaw)
  }
}
function ear(s: number) {
  return (b: VoxelBuilder) => {
    const x = C + s * 5
    // tall triangles leaning outward, pink inside
    for (let z = 25; z <= 33; z++) {
      const hw = Math.max(0.5, 2.6 - (z - 25) * 0.3)
      const cx = x + s * (z - 25) * 0.25
      for (let xx = Math.round(cx - hw); xx <= Math.round(cx + hw); xx++) {
        b.set(xx, 45, z, EM.wFurD)
        b.set(xx, 44, z, EM.wFurD)
        b.set(xx, 46, z, z <= 31 && Math.abs(xx - cx) < hw - 0.6 ? EM.wEar : EM.wFurD)
      }
    }
  }
}

const parts: PartSpec[] = [
  {
    name: 'root', parent: null, pivot: [C, HIP_Y + 1, 16],
    build(b) {
      // haunches
      b.ellipsoid(C, HIP_Y, 15.5, 6.8, 6.2, 5.2, (_x, _y, z) => z >= 18 ? EM.wFurD : z <= 11 ? EM.wRuff : EM.wFur)
    }
  },
  {
    name: 'chest', parent: 'root', pivot: [C, 31, 16],
    build(b) {
      b.ellipsoid(C, 32, 15.5, 5.8, 5, 4.6, (_x, _y, z) => z >= 18 ? EM.wFurD : z <= 12 ? EM.wRuff : EM.wFur) // waist
      b.ellipsoid(C, 36.5, 16.5, 8.2, 6.6, 6.2, (_x, _y, z) => z >= 19 ? EM.wFurD : EM.wFur) // deep chest
      b.ellipsoid(C, 40.5, 14, 7, 4, 5, (_x, y, z) => z <= 17 && y >= 39 ? EM.wRuff : 0) // cream bib
      // hackles: a ragged crest along the spine
      for (let y = 30; y <= 41; y++) {
        const hgt = y % 3 === 0 ? 2 : y % 3 === 1 ? 1 : 0
        for (let z = 20; z <= 22 + hgt; z++) for (const x of [19, 20]) if (!b.get(x, y, z) || z >= 22) b.set(x, y, z, EM.wFurD)
      }
    }
  },
  {
    name: 'head', parent: 'chest', pivot: [C, 41, 18.5],
    build(b) {
      b.capsule(C, 40, 18, C, 45, 21, 5, 5.4, (_x, _y, z) => z >= 22 ? EM.wFurD : EM.wFur) // neck
      b.ellipsoid(C, 47, 22.5, 7.2, 5.6, 5.2, (_x, _y, z) => z >= 25 ? EM.wFurD : EM.wFur) // skull
      // cheek ruffs: cream tufts flaring out and back — the mask that reads from the front
      for (const s of [-1, 1]) {
        b.ellipsoid(C + s * 6.8, 46.5, 20.4, 3.4, 3.2, 3, EM.wRuff)
        b.capsule(C + s * 8, 46, 19.6, C + s * 12, 43.5, 18.6, 1.9, 0.7, EM.wRuff)
        b.capsule(C + s * 8, 46, 21.5, C + s * 11, 44, 22.8, 1.5, 0.6, EM.wRuff)
      }
      // muzzle: dark bridge, cream sides, black nose, upper fangs
      b.capsule(C, 51, 21.2, C, 56.6, 20.4, 3.2, 2.2, (_x, _y, z) => z >= 22 ? EM.wFurD : EM.wRuff)
      b.box(19, 58, 20, 20, 59, 21, EM.ink)
      b.box(19, 58, 22, 20, 58, 22, EM.ink)
      for (const x of [18, 21]) b.set(x, 56, 18, EM.white)
      // amber eyes under a slanted brow
      for (const [ex, s] of [[15, -1], [24, 1]] as [number, number][]) {
        for (const z of [23, 24]) {
          b.paintFront(ex, z, EM.wEye)
          b.paintFront(ex + s, z, EM.wEye)
        }
        b.paintFront(ex, 25, EM.ink)
        b.paintFront(ex + s, 25, EM.ink)
        b.paintFront(ex - s, 24, EM.ink)
        b.paintFront(ex, 23, EM.ink) // pupil
      }
    }
  },
  {
    name: 'jaw', parent: 'head', pivot: [C, 50, 19.4],
    build(b) {
      b.box(18, 50, 17, 21, 56, 18, EM.wRuff)
      b.box(18, 51, 19, 21, 55, 19, EM.mouth)
      for (const x of [18, 21]) b.set(x, 56, 19, EM.white)
    }
  },
  { name: 'earL', parent: 'head', pivot: [C - 5, 45.5, 26.5], build: ear(-1) },
  { name: 'earR', parent: 'head', pivot: [C + 5, 45.5, 26.5], build: ear(1) },
  {
    name: 'tail1', parent: 'root', pivot: [C, 22.5, 17],
    build(b) {
      b.capsule(C, 23, 17, C, 16, 19, 3, 4, (_x, _y, z, t) => z >= 19 + t * 2 ? EM.wFurD : EM.wFur)
    }
  },
  {
    name: 'tail2', parent: 'tail1', pivot: [C, 16, 19],
    build(b) {
      b.capsule(C, 16, 19, C, 9, 20, 4, 1.8, (_x, y, z) => y <= 11 ? EM.wRuff : z >= 21 ? EM.wFurD : EM.wFur)
    }
  },
  { name: 'fUpL', parent: 'chest', pivot: [C - LEGX, SH_Y, 13.5], build: foreUp(-1) },
  { name: 'fLoL', parent: 'fUpL', pivot: [C - LEGX, SH_Y - 0.5, 7.5], build: foreLo(-1) },
  { name: 'fUpR', parent: 'chest', pivot: [C + LEGX, SH_Y, 13.5], build: foreUp(1) },
  { name: 'fLoR', parent: 'fUpR', pivot: [C + LEGX, SH_Y - 0.5, 7.5], build: foreLo(1) },
  { name: 'hUpL', parent: 'root', pivot: [C - LEGX, HIP_Y, 14], build: hindUp(-1) },
  { name: 'hLoL', parent: 'hUpL', pivot: [C - LEGX, HIP_Y + 2, 8], build: hindLo(-1) },
  { name: 'hUpR', parent: 'root', pivot: [C + LEGX, HIP_Y, 14], build: hindUp(1) },
  { name: 'hLoR', parent: 'hUpR', pivot: [C + LEGX, HIP_Y + 2, 8], build: hindLo(1) }
]

export const WOLF_RIG_DEF: RigDef = {
  name: 'wolf',
  grid: [40, 72, 48],
  center: [C, 34],
  parts,
  draw: ['tail2', 'tail1', 'hLoL', 'hLoR', 'hUpL', 'hUpR', 'root', 'fLoL', 'fLoR', 'fUpL', 'fUpR', 'chest', 'head', 'jaw', 'earL', 'earR'],
  lag: { tail1: 1, tail2: 2, earL: 1, earR: 1 },
  float: ['tail1', 'tail2', 'earL', 'earR', 'jaw']
}

export function makeWolfRig() {
  return new Rig(WOLF_RIG_DEF)
}

// ------------------------------------------------------------------ clips
// Leg joints: rx > 0 swings the leg forward. `spread` splays it outward.

const fore = (side: 'L' | 'R', up: number, lo: number, spread = 5): Pose => ({
  ['fUp' + side]: [up, side === 'L' ? spread : -spread], ['fLo' + side]: [lo]
})
const hind = (side: 'L' | 'R', up: number, lo: number, spread = 5): Pose => ({
  ['hUp' + side]: [up, side === 'L' ? spread : -spread], ['hLo' + side]: [lo]
})
// fores then hinds, [upper, lower] each; the right leg of a pair leads by `lead` degrees
const legs = (fu: number, fl: number, hu: number, hl: number, lead = 0, spread = 5): Pose => pose(
  fore('L', fu - lead, fl, spread), fore('R', fu + lead, fl, spread),
  hind('L', hu + lead, hl, spread), hind('R', hu - lead, hl, spread)
)
// tail: lift > 0 raises it, side > 0 swings the tip to the wolf's left; curl bends the tip further
const tail = (lift: number, side: number, curl = 0): Pose => ({ tail1: [-lift, 0, -side], tail2: [-lift * 0.5 - curl, 0, -side * 0.8] })
// ears: back > 0 pins them flat; splay > 0 spreads the tips
const ears = (back: number, splay = 0, twitch = 0): Pose => ({ earL: [back, -splay, 0], earR: [back + twitch, splay, 0] })
const f = (p: Pose, ticks: number, extra: Partial<Frame> = {}): Frame => ({ pose: p, ticks, ...extra })

const STAND: Pose = pose(legs(4, -6, -4, 4, 4), { root: [0, 0, 0], chest: [0, 0, 0], head: [14, 0, 0], jaw: [0] }, tail(6, 44, 0), ears(0, 6))

// idle: breathing, the tail sweeping, an ear flick and a glance (4 frames, 12-tick holds)
const idle: Clip = {
  name: 'idle', loop: true,
  frames: [
    f(STAND, 12),
    f(pose(STAND, { chest: [0, 0, 0, 0, 0, 0, 1.03, 1, 1.05], head: [16, 0, 10] }, tail(8, 30, 4), ears(0, 8)), 12),
    f(pose(STAND, { chest: [1, 0, 0, 0, 0, 0, 1.04, 1, 1.07], head: [12, 0, 14] }, tail(10, -36, 6), ears(-6, 10, 30)), 12),
    f(pose(STAND, { chest: [0, 0, 0, 0, 0, 0, 1.02, 1, 1.03], head: [14, 0, -6] }, tail(8, -20, 2), ears(0, 6)), 12)
  ]
}

// run: a bounding gallop (6 frames, 4-tick holds = 15 fps). gather (air) → hinds strike → full
// extension (air) → fores strike → fores pass under → hinds swing through.
const run: Clip = {
  name: 'run', loop: true,
  frames: [
    f(pose(legs(-52, -50, 62, -54, 8), { root: [10, 0, 0], chest: [-20, 0, 0], head: [16, 0, 0] }, tail(40, 16, 20), ears(30)), 4, { lift: 2 }),
    f(pose(legs(30, -30, 24, -22, 10), { root: [8, 0, 0], chest: [-6, 0, 0], head: [6, 0, 0] }, tail(20, 10, 0), ears(40)), 4),
    f(pose(legs(72, 8, -62, 30, 8), { root: [-2, 0, 0], chest: [8, 0, 0], head: [-4, 0, 0] }, tail(4, 4, -10), ears(56)), 4, { lift: 4 }),
    f(pose(legs(36, -4, -46, -26, 10), { root: [-10, 0, 0], chest: [0, 0, 0], head: [8, 0, 0] }, tail(-6, -6, -4), ears(40)), 4),
    f(pose(legs(-14, -26, -8, -66, 10), { root: [-6, 0, 0], chest: [-12, 0, 0], head: [16, 0, 0] }, tail(10, -10, 10), ears(26)), 4),
    f(pose(legs(-46, -56, 40, -70, 8), { root: [4, 0, 0], chest: [-20, 0, 0], head: [20, 0, 0] }, tail(30, 6, 20), ears(24)), 4, { lift: 1 })
  ]
}

// crouch: the 0.38 s telegraph — drops into a bow, hackles and tail up, snarling (6 + 8 + 9)
const BOW = legs(62, -118, 14, -30, 0, 10)
const crouch: Clip = {
  name: 'crouch', loop: false,
  frames: [
    f(pose(legs(34, -66, 14, -26, 0, 8), { root: [-10, 0, 0, 0, -1, 0], chest: [-8, 0, 0], head: [20, 0, 0], jaw: [-10] }, tail(40, 20, 10), ears(30)), 6),
    f(pose(BOW, { root: [-20, 0, 0, 0, -3, 0], chest: [-12, 0, 0], head: [38, 0, 0], jaw: [-30] }, tail(80, 14, 20), ears(60, 10)), 8),
    f(pose(BOW, { root: [-23, 0, 5, 0, -5, 0, 1.03, 1, 0.97], chest: [-12, 0, -8], head: [40, 0, 4], jaw: [-38] }, tail(86, -14, 24), ears(66, 14)), 9)
  ]
}

// lunge: launch, a flat open-jawed flight, fores slam down (5 + 8 + 6 ticks)
const lunge: Clip = {
  name: 'lunge', loop: false,
  frames: [
    f(pose(legs(56, -20, -40, 20, 6), { root: [14, 0, 0], chest: [6, 0, 0], head: [-10, 0, 0], jaw: [-38] }, tail(30, 6, -10), ears(60)), 5, { lift: 1 }),
    f(pose(legs(84, 4, -72, 34, 6), { root: [4, 0, 0, 0, 2, 0], chest: [6, 0, 0], head: [-8, 0, 0], jaw: [-46] }, tail(6, 0, -14), ears(70)), 8, { lift: 3 }),
    f(pose(legs(40, -10, -50, -30, 8), { root: [-14, 0, 0, 0, 2, 0], chest: [-4, 0, 0], head: [14, 0, 0], jaw: [-8] }, tail(-10, -8, -6), ears(40)), 6)
  ]
}

// rest: skids to a stop, shakes it off, pants (10 + 12 + 14 ticks)
const restC: Clip = {
  name: 'rest', loop: false,
  frames: [
    f(pose(legs(46, -10, 40, -70, 4, 8), { root: [6, 0, -6, 0, 1, 0], chest: [-10, 0, -6], head: [20, 0, 0], jaw: [-6] }, tail(50, -30, 20), ears(30)), 10),
    f(pose(legs(20, -24, 20, -40, 2, 8), { root: [0, 0, 4], chest: [-4, 0, 6], head: [14, 20, 26], jaw: [-14] }, tail(30, 34, 10), ears(10, 20, -40)), 12),
    f(pose(legs(8, -10, 4, -8, 4, 6), { root: [0, 0, 0], chest: [0, 0, 0, 0, 0, 0, 1.03, 1, 1.05], head: [8, -10, -16], jaw: [-18] }, tail(26, -20, 10), ears(0, 8)), 14)
  ]
}

// hurt: a yelp — front end thrown up and back — then a cowering crouch (5 + 7 ticks)
const hurt: Clip = {
  name: 'hurt', loop: false,
  frames: [
    f(pose(legs(50, 30, -20, -10, 14, 12), { root: [20, 0, -8, 0, -2, 0], chest: [10, 0, 0], head: [34, 0, 16], jaw: [-34] }, tail(-30, 20, -20), ears(70, 20)), 5, { lift: 1 }),
    f(pose(legs(30, -60, 30, -56, 4, 10), { root: [-4, 0, 6], chest: [-6, 0, 6], head: [2, 0, -10], jaw: [-6] }, tail(-40, -10, -30), ears(76, 16)), 7)
  ]
}

// death: knocked spinning off its feet, lands on its side, one last kick (5 + 5 + 6 + 8 + 12)
const death: Clip = {
  name: 'death', loop: false,
  frames: [
    f(pose(legs(60, 20, -40, 20, 16, 12), { root: [16, 24, -10, 0, -2, 0], chest: [10, 0, 0], head: [36, 0, 20], jaw: [-40] }, tail(-20, 30, -20), ears(70, 20)), 5, { lift: 3 }),
    f(pose(legs(40, -40, -30, -30, 20, 10), { root: [6, 62, -16, 0, -3, 0], chest: [4, 0, -10], head: [20, 0, 10], jaw: [-30] }, tail(10, 40, 10), ears(40, 10)), 5, { lift: 2 }),
    f(pose(legs(60, -20, -50, 10, 24, 6), { root: [0, 90, -20, 0, -4, 0, 1.04, 1.04, 0.94], chest: [0, 0, -14], head: [10, 0, -10], jaw: [-20] }, tail(0, 30, 30), ears(20, 0)), 6),
    f(pose(legs(30, -40, -20, -40, 10, 6), { root: [0, 90, -20, 0, -4, 0], chest: [0, 0, -8], head: [0, 0, -20], jaw: [-12] }, tail(-10, 10, 10), ears(10, 0)), 8),
    f(pose(legs(20, -30, -10, -30, 4, 6), { root: [0, 90, -20, 0, -4, 0], chest: [0, 0, -6], head: [-4, 0, -24], jaw: [-6] }, tail(-14, 0, 0), ears(30, 0)), 12)
  ]
}

// spawn: pops up out of the ground and howls (6 + 6 + 6 + 15 ticks)
const spawn: Clip = {
  name: 'spawn', loop: false,
  frames: [
    f(pose(STAND, { root: [0, 0, 0, 0, 0, 0, 1.25, 1.1, 0.26] }), 6),
    f(pose(legs(20, 10, -20, 10, 4), { root: [0, 0, 0, 0, 0, 0, 0.86, 0.96, 1.22], head: [20, 0, 0] }, tail(50, 10, 10), ears(-10)), 6, { lift: 2 }),
    f(pose(legs(14, -30, 10, -24, 4, 7), { root: [0, 0, 0, 0, 0, 0, 1.08, 1.02, 0.9], head: [30, 0, 0], jaw: [-10] }, tail(40, -10, 10), ears(20)), 6),
    f(pose(legs(4, -6, 14, -34, 4, 6), { root: [8, 0, 0], chest: [10, 0, 0], head: [52, 0, 0], jaw: [-30] }, tail(44, 20, 20), ears(50, 6)), 15)
  ]
}

const bind: Clip = { name: 'bind', loop: false, frames: [f({}, 60)] }

export const WOLF_CLIPS: Clip[] = [idle, run, crouch, lunge, restC, hurt, death, spawn, bind]
