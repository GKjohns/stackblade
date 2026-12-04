// Hero animation clips: keyframed poses held on a stepped 16-bit cadence (ticks @ 60 Hz).
// Joint channels are [rx, ry, rz, tx, ty, tz, sx, sy, sz] (see rig.ts for the sign conventions).
// Cloth joints (cape1/2, tailA/B) are authored "in phase" with the body; the rig delays them
// 1-2 frames so they overlap and follow through.
import type { Actor } from './actors'
import type { HeroCtl } from './hero'
import { HERO_BLADE, makeHeroRig } from './heroRig'
import { pose, RigBank, type Clip, type Frame, type Pose } from './rig'

// ---- helpers
const leg = (side: 'L' | 'R', thigh: number, knee: number, foot?: number, out = 0, yaw = 0): Pose => ({
  ['thigh' + side]: [thigh, out, yaw],
  ['shin' + side]: [knee],
  // foot defaults to flat on the ground
  ['foot' + side]: [foot ?? -(thigh + knee)]
})
// swap the legs left/right (for the second half of a walk cycle)
function mirrorLegs(p: Pose): Pose {
  const out: Pose = { ...p }
  for (const j of ['thigh', 'shin', 'foot']) {
    const l = p[j + 'L'], r = p[j + 'R']
    const flip = (v?: number[]) => v ? [v[0] ?? 0, -(v[1] ?? 0), -(v[2] ?? 0), ...v.slice(3)] : undefined
    const fl = flip(r), fr = flip(l)
    out[j + 'L'] = fl ?? []
    out[j + 'R'] = fr ?? []
  }
  return out
}
const f = (p: Pose, ticks: number, extra: Partial<Frame> = {}): Frame => ({ pose: p, ticks, ...extra })

// ---- ready stance: left foot forward, body turned a little toward the sword side, blade low
const STANCE: Pose = pose(
  leg('L', 12, -16, undefined, 5, 8),
  leg('R', -10, -8, undefined, -6, -12),
  {
    root: [0, 0, 0],
    torso: [-4, 0, -12],
    head: [2, 0, 10],
    armL: [6, 14, 0], foreL: [28],
    armR: [12, -10, 0], foreR: [35], sword: [-72, 0, -25],
    cape1: [-5], cape2: [-4], tailA: [-8], tailB: [-6]
  }
)

// ---- idle: breathing, cape and band tails settling (4 frames, 14-tick holds)
const idle: Clip = {
  name: 'idle', loop: true,
  frames: [
    f(STANCE, 14),
    f(pose(STANCE, { torso: [-4, 0, -12, 0, 0, 0, 1, 1, 1.04], armL: [6, 15, 0, 0, 0, 1], armR: [12, -11, 0, 0, 0, 1], foreR: [38], cape1: [-7], cape2: [-7], tailA: [-12], tailB: [-9] }), 14),
    f(pose(STANCE, { torso: [-3, 0, -12, 0, 0, 0, 1, 1, 1.06], head: [0, 0, 10, 0, 0, 1], armL: [6, 16, 0, 0, 0, 1], armR: [12, -12, 0, 0, 0, 1], foreR: [40], cape1: [-8], cape2: [-9], tailA: [-14], tailB: [-12] }), 14),
    f(pose(STANCE, { torso: [-4, 0, -12, 0, 0, 0, 1, 1, 1.03], armL: [6, 15, 0], armR: [12, -11, 0], foreR: [37], cape1: [-6], cape2: [-6], tailA: [-10], tailB: [-8] }), 14)
  ]
}

// ---- run: contact / down / pass / up, twice (8 frames, 5-tick holds = 12 fps)
// The sword arm trails the blade low behind him and counter-swings less than the free arm.
const RUN_BODY = (k: number): Pose => {
  // k = 0..7 frame; phase quantities
  const ph = k / 8 * Math.PI * 2
  const down = k % 4 === 1, up = k % 4 === 3
  const sw = Math.cos(ph) // +1 at contact with the LEFT leg forward
  return {
    root: [0, -2 * sw, -6 * sw],
    torso: [down ? -20 : up ? -12 : -16, 3 * sw, 14 * sw],
    head: [down ? 12 : 8, 0, -8 * sw],
    // free arm pumps opposite its leg
    armL: [-42 * sw + 4, 10, 0], foreL: [72 + 10 * sw],
    armR: [-26 + 20 * sw, -12, 0], foreR: [24 - 6 * sw], sword: [-18, 0, 200],
    // cloth streams back; the hem and the band tails whip up on the down beat and curl under on the up
    cape1: [down ? -44 : up ? -28 : -36], cape2: [down ? -38 : up ? 12 : k % 4 === 0 ? -12 : -4],
    tailA: [down ? -66 : up ? -36 : -52], tailB: [down ? -40 : up ? 16 : -14]
  }
}
const RUN_LEGS: Pose[] = [
  pose(leg('L', 30, -6, -14), leg('R', -26, -42, 44)), // contact: left heel strikes
  pose(leg('L', 36, -72), leg('R', -8, -84, 40)), // down: weight sinks into the left leg
  pose(leg('L', -4, -12), leg('R', 34, -86, 24)), // pass: right knee drives through
  pose(leg('L', -30, -14, 52), leg('R', 54, -62, 0)) // up: left toe pushes off, airborne
]
const run: Clip = {
  name: 'run', loop: true,
  frames: Array.from({ length: 8 }, (_, k) => {
    const legs = k < 4 ? RUN_LEGS[k]! : mirrorLegs(RUN_LEGS[k - 4]!)
    return f(pose(legs, RUN_BODY(k)), 5, { lift: k % 4 === 3 ? 2 : 0 })
  })
}

// ---- attacks. Tick sums match SWINGS in hero.ts: windup | active | recover.
const LUNGE = pose(leg('L', 38, -44, undefined, 4, 6), leg('R', -30, -12, 44, -4, -10))
const COIL = pose(leg('L', 24, -34, undefined, 5, 4), leg('R', -18, -30, undefined, -6, -14))
const IN_LINE = -80 // sword continues the forearm

// 1: horizontal slash, right to left (3 | 3+2 | 4+6)
const atk0: Clip = {
  name: 'atk0', loop: false,
  frames: [
    f(pose(COIL, { // anticipation: coil to the right, blade drawn back
      root: [0, 0, -14], torso: [-6, 0, -40], head: [4, 0, 40],
      armR: [84, 0, -86], foreR: [6], sword: [IN_LINE, 0, 0],
      armL: [30, 20, 30], foreL: [50], cape1: [-10], cape2: [-8], tailA: [-14], tailB: [-10]
    }), 3),
    f(pose(LUNGE, { // active: blade passes the front
      root: [-4, 0, 0, 0, 2, 0], torso: [-10, 0, 8], head: [6, 0, -4],
      armR: [88, 0, 6], foreR: [4], sword: [IN_LINE, 0, 0],
      armL: [-20, 26, 0], foreL: [40], cape1: [-26], cape2: [-18], tailA: [-34], tailB: [-20]
    }), 3, { smear: {} }),
    f(pose(LUNGE, { // active: end of the cut, far left
      root: [-4, 0, 12, 0, 3, 0], torso: [-10, 0, 44], head: [6, 0, -40],
      armR: [84, 0, 52], foreR: [4], sword: [IN_LINE, 0, 0],
      armL: [-34, 30, 0], foreL: [30], cape1: [-30], cape2: [-24], tailA: [-40], tailB: [-26]
    }), 2, { smear: {} }),
    f(pose(LUNGE, { // follow-through: the blade wraps past the shoulder
      root: [-4, 0, 18, 0, 3, 0], torso: [-12, 0, 58], head: [8, 0, -52],
      armR: [70, 0, 72], foreR: [20], sword: [IN_LINE + 10, 0, 0],
      armL: [-40, 32, 0], foreL: [26], cape1: [-18], cape2: [-10], tailA: [-24], tailB: [-12]
    }), 4, { smear: { from: 1, to: 2, fade: true } }),
    f(pose(COIL, { // recover: settling back toward the stance
      root: [0, 0, 8, 0, 1, 0], torso: [-6, 0, 30], head: [4, 0, -26],
      armR: [50, -4, 40], foreR: [30], sword: [-70, 0, -10],
      armL: [-10, 20, 0], foreL: [30], cape1: [-8], cape2: [-4], tailA: [-10], tailB: [-6]
    }), 6)
  ]
}

// 2: rising backhand, left to right (3 | 3+2 | 4+6)
const LUNGE_R = mirrorLegs(LUNGE)
const atk1: Clip = {
  name: 'atk1', loop: false,
  frames: [
    f(pose(COIL, { // anticipation: wound up across the body, blade low on the left
      root: [0, 0, 16], torso: [-10, 0, 50], head: [6, 0, -48],
      armR: [62, 0, 70], foreR: [10], sword: [IN_LINE, 0, 0],
      armL: [-30, 30, 0], foreL: [30], cape1: [-12], cape2: [-8], tailA: [-14], tailB: [-10]
    }), 3),
    f(pose(LUNGE_R, { // active: rising through the front
      root: [-2, 0, 0, 0, 2, 0], torso: [-6, 0, -6], head: [4, 0, 6],
      armR: [92, 0, -10], foreR: [4], sword: [IN_LINE, 0, 0],
      armL: [10, 40, 0], foreL: [40], cape1: [-28], cape2: [-20], tailA: [-36], tailB: [-22]
    }), 3, { smear: {} }),
    f(pose(LUNGE_R, { // active: high on the right
      root: [0, 0, -12, 0, 3, 0], torso: [-2, 0, -44], head: [2, 0, 42],
      armR: [112, 0, -60], foreR: [4], sword: [IN_LINE, 0, 0],
      armL: [30, 50, 0], foreL: [50], cape1: [-32], cape2: [-26], tailA: [-42], tailB: [-28]
    }), 2, { smear: {} }),
    f(pose(LUNGE_R, { // follow-through: blade carries up and back over the right shoulder
      root: [0, 0, -16, 0, 3, 0], torso: [2, 0, -56], head: [0, 0, 52],
      armR: [128, 0, -84], foreR: [16], sword: [IN_LINE + 12, 0, 0],
      armL: [36, 54, 0], foreL: [54], cape1: [-18], cape2: [-10], tailA: [-24], tailB: [-12]
    }), 4, { smear: { from: 1, to: 2, fade: true } }),
    f(pose(COIL, { // recover
      root: [0, 0, -8, 0, 1, 0], torso: [-4, 0, -30], head: [2, 0, 28],
      armR: [70, -10, -50], foreR: [34], sword: [-74, 0, -10],
      armL: [14, 26, 0], foreL: [36], cape1: [-8], cape2: [-4], tailA: [-10], tailB: [-6]
    }), 6)
  ]
}

// 3: leaping overhead chop (3+3 | 3+5 | 5+5+6)
const CROUCH = pose(leg('L', 46, -84, undefined, 6, 8), leg('R', 30, -80, undefined, -6, -10))
const atk2: Clip = {
  name: 'atk2', loop: false,
  frames: [
    f(pose(CROUCH, { // anticipation: sink, both hands bring the blade up
      root: [0, 0, 0, 0, 0, 0, 1.05, 1.05, 0.93], torso: [-14, 0, 0], head: [6, 0, 0],
      armR: [118, 22, 0], foreR: [20], sword: [-50, 0, 0],
      armL: [118, -22, 0], foreL: [20], cape1: [-4], cape2: [-2], tailA: [-6], tailB: [-4]
    }), 3),
    f(pose(leg('L', 6, -8, 40, 4, 6), leg('R', -6, -6, 46, -4, -8), { // peak: stretched tall, blade behind the head
      root: [6, 0, 0, 0, 0, 0, 0.95, 0.95, 1.08], torso: [14, 0, 0], head: [-8, 0, 0],
      armR: [186, 20, 0], foreR: [-14], sword: [-40, 0, 0],
      armL: [186, -20, 0], foreL: [-14], cape1: [10], cape2: [8], tailA: [14], tailB: [10]
    }), 3, { lift: 3 }),
    f(pose(leg('L', 50, -40, 20, 4, 6), leg('R', -20, -50, 50, -4, -8), { // active: the blade comes over, airborne
      root: [-10, 0, 0, 0, 3, 0], torso: [-18, 0, 0], head: [10, 0, 0],
      armR: [104, 18, 0], foreR: [0], sword: [-84, 0, 0],
      armL: [104, -18, 0], foreL: [0], cape1: [-40], cape2: [-20], tailA: [-56], tailB: [-24]
    }), 3, { lift: 4, smear: {} }),
    f(pose(leg('L', 62, -76, undefined, 6, 8), leg('R', -28, -40, 62, -6, -10), { // impact: slammed down, deep lunge
      root: [-12, 0, 0, 0, 5, 0, 1.06, 1.06, 0.9], torso: [-34, 0, 0], head: [22, 0, 0],
      armR: [58, 16, 0], foreR: [0], sword: [-78, 0, 0],
      armL: [58, -16, 0], foreL: [0], cape1: [-55], cape2: [25], tailA: [-70], tailB: [20]
    }), 5, { smear: {} }),
    f(pose(leg('L', 62, -78, undefined, 6, 8), leg('R', -26, -44, 62, -6, -10), { // hold the impact
      root: [-12, 0, 0, 0, 5, 0], torso: [-36, 0, 0], head: [24, 0, 0],
      armR: [54, 16, 0], foreR: [0], sword: [-76, 0, 0],
      armL: [54, -16, 0], foreL: [0], cape1: [-20], cape2: [-5], tailA: [-30], tailB: [-6]
    }), 5, { smear: { from: 2, to: 3, fade: true } }),
    f(pose(leg('L', 46, -60, undefined, 6, 8), leg('R', -18, -34, 50, -6, -10), { // rise
      root: [-6, 0, 0, 0, 3, 0], torso: [-20, 0, -4], head: [14, 0, 4],
      armR: [44, 4, 0], foreR: [14], sword: [-74, 0, -8],
      armL: [20, 10, 0], foreL: [30], cape1: [-2], cape2: [0], tailA: [-6], tailB: [-2]
    }), 5),
    f(pose(STANCE, { // settle
      torso: [-8, 0, -10], armR: [24, -8, 0], foreR: [30], sword: [-72, 0, -18],
      cape1: [-6], cape2: [-6], tailA: [-10], tailB: [-8]
    }), 6)
  ]
}

// ---- roll: a real forward tuck-and-roll (6 frames x 4 ticks = ROLL_T)
const TUCK = (tight: number): Pose => pose(
  leg('L', 80 + 50 * tight, -100 - 45 * tight, 20), leg('R', 74 + 50 * tight, -96 - 45 * tight, 20),
  {
    torso: [-30 - 30 * tight, 0, 0], head: [-20 - 20 * tight, 0, 0],
    armL: [60 + 20 * tight, -8, 0], foreL: [100],
    armR: [40 + 30 * tight, 6, 0], foreR: [100], sword: [58, 0, 0],
    // cloth is pinned against the back while he tumbles
    cape1: [12], cape2: [28], tailA: [8], tailB: [16]
  }
)
const roll: Clip = {
  name: 'roll', loop: false,
  frames: [
    f(pose(TUCK(0.3), { root: [-62, 0, 0, 0, 2, 0], cape1: [-20], cape2: [10] }), 4), // dive
    f(pose(TUCK(1), { root: [-140, 0, 0, 0, 2, 0] }), 4), // over the shoulders
    f(pose(TUCK(1), { root: [-215, 0, 0, 0, 0, 0] }), 4), // on the back
    f(pose(TUCK(0.9), { root: [-290, 0, 0, 0, 0, 0] }), 4), // coming round
    f(pose(TUCK(0.35), { root: [-350, 0, 0, 0, 0, 0], sword: [-30, 0, 160], cape1: [-30], cape2: [-10], tailA: [-40], tailB: [-10] }), 4), // feet under him
    f(pose(CROUCH, { // rising out of it
      root: [0, 0, 0], torso: [-18, 0, -6], head: [10, 0, 6], armL: [10, 16, 0], foreL: [40],
      armR: [-10, -12, 0], foreR: [30], sword: [-30, 0, 190], cape1: [-10], cape2: [-10], tailA: [-14], tailB: [-10]
    }), 4)
  ]
}

// ---- hop: frames are picked by phase in heroAnim (crouch, launch, apex, fall); then 'land'
const hop: Clip = {
  name: 'hop', loop: false,
  frames: [
    f(pose(leg('L', 56, -100, undefined, 6, 8), leg('R', 44, -96, undefined, -6, -10), { // crouch
      root: [0, 0, 0, 0, 0, 0, 1.06, 1.06, 0.9], torso: [-22, 0, -6], head: [12, 0, 6],
      armL: [-34, 16, 0], foreL: [30], armR: [-24, -12, 0], foreR: [30], sword: [-24, 0, 195],
      cape1: [-4], cape2: [-2], tailA: [-6], tailB: [-4]
    }), 2),
    f(pose(leg('L', 4, -4, 50, 3, 4), leg('R', -8, -6, 56, -3, -6), { // launch: full stretch
      root: [0, 0, 0, 0, 0, 0, 0.94, 0.94, 1.1], torso: [4, 0, -6], head: [-6, 0, 6],
      armL: [150, 24, 0], foreL: [10], armR: [20, -16, 0], foreR: [40], sword: [-60, 0, -20],
      cape1: [6], cape2: [4], tailA: [10], tailB: [6]
    }), 6),
    f(pose(leg('L', 66, -84, 30, 6, 8), leg('R', 40, -70, 40, -6, -10), { // apex: knees tucked, cloth floating
      root: [-4, 0, 0], torso: [-8, 0, -8], head: [4, 0, 8],
      armL: [40, 70, 0], foreL: [30], armR: [40, -50, 0], foreR: [30], sword: [-70, 0, -30],
      cape1: [-45], cape2: [-15], tailA: [-60], tailB: [-20]
    }), 10),
    f(pose(leg('L', 26, -30, 30, 8, 8), leg('R', -6, -26, 44, -8, -10), { // fall: legs reaching, cloth thrown up
      root: [2, 0, 0], torso: [2, 0, -6], head: [-4, 0, 6],
      armL: [60, 110, 0], foreL: [30], armR: [50, -80, 0], foreR: [20], sword: [-76, 0, -20],
      cape1: [-70], cape2: [20], tailA: [-90], tailB: [10]
    }), 8)
  ]
}
const land: Clip = {
  name: 'land', loop: false,
  frames: [
    f(pose(leg('L', 64, -112, undefined, 8, 10), leg('R', 54, -108, undefined, -8, -12), { // squash
      root: [0, 0, 0, 0, 0, 0, 1.1, 1.1, 0.86], torso: [-30, 0, -6], head: [18, 0, 6],
      armL: [-10, 40, 0], foreL: [40], armR: [0, -34, 0], foreR: [40], sword: [-50, 0, -40],
      cape1: [-50], cape2: [30], tailA: [-60], tailB: [20]
    }), 3),
    f(pose(leg('L', 34, -54, undefined, 6, 8), leg('R', 16, -44, undefined, -6, -12), { // recover
      torso: [-12, 0, -10], head: [8, 0, 8], armL: [4, 20, 0], foreL: [34], armR: [8, -16, 0], foreR: [36], sword: [-68, 0, -28],
      cape1: [-10], cape2: [-4], tailA: [-14], tailB: [-6]
    }), 3)
  ]
}

// ---- hurt: recoil, then a hunched stagger (6 + 7 ticks)
const hurt: Clip = {
  name: 'hurt', loop: false,
  frames: [
    f(pose(leg('L', 30, -20, 10, 8, 8), leg('R', -22, -40, 40, -8, -10), {
      root: [8, 0, 0, 0, -2, 0], torso: [16, 0, -14], head: [8, 0, 10],
      armL: [-20, 76, 0], foreL: [30], armR: [-10, -70, 0], foreR: [30], sword: [-40, 0, -60],
      cape1: [6], cape2: [6], tailA: [10], tailB: [14]
    }), 6),
    f(pose(leg('L', 26, -44, undefined, 8, 8), leg('R', -4, -34, undefined, -8, -10), {
      root: [-2, 0, 0, 0, -1, 0], torso: [-16, 0, -10], head: [-10, 0, 8],
      armL: [10, 26, 0], foreL: [50], armR: [6, -24, 0], foreR: [30], sword: [-60, 0, -30],
      cape1: [-14], cape2: [-10], tailA: [-20], tailB: [-12]
    }), 7)
  ]
}

// ---- death: recoil, buckle, kneel, pitch forward, down, settle (last frame holds)
const death: Clip = {
  name: 'death', loop: false,
  frames: [
    f(pose(leg('L', 28, -18, 10, 8, 8), leg('R', -24, -36, 40, -8, -10), {
      root: [10, 0, 0, 0, -2, 0], torso: [20, 0, -10], head: [12, 0, 8],
      armL: [-30, 84, 0], foreL: [20], armR: [-20, -80, 0], foreR: [20], sword: [-30, 0, -70],
      cape1: [6], cape2: [8], tailA: [10], tailB: [16]
    }), 7),
    f(pose(leg('L', 44, -84, 30, 8, 8), leg('R', 30, -80, 40, -8, -10), { // knees buckle
      root: [0, 0, 0], torso: [8, 0, -6], head: [-24, 0, 4],
      armL: [0, 20, 0], foreL: [10], armR: [0, -22, 0], foreR: [10], sword: [-100, 0, -30],
      cape1: [0], cape2: [0], tailA: [-10], tailB: [-6]
    }), 7),
    f(pose(leg('L', 14, -100, 60, 8, 8), leg('R', 8, -98, 60, -8, -10), { // on his knees, sword point in the dirt
      root: [0, 0, 0], torso: [-18, 0, -4], head: [-34, 0, 0],
      armL: [0, 12, 0], foreL: [4], armR: [10, -14, 0], foreR: [10], sword: [-110, 0, -20],
      cape1: [-4], cape2: [-2], tailA: [-6], tailB: [-4]
    }), 8),
    f(pose(leg('L', 30, -80, 60, 8, 8), leg('R', 20, -70, 60, -8, -10), { // pitching forward
      root: [-46, 0, 0, 0, 2, 0], torso: [-14, 0, 0], head: [-10, 0, 20],
      armL: [70, 30, 0], foreL: [30], armR: [80, -40, 0], foreR: [20], sword: [-90, 0, -50],
      cape1: [-30], cape2: [-20], tailA: [-40], tailB: [-20]
    }), 8),
    f(pose(leg('L', 6, -10, 40, 10, 14), leg('R', 0, -4, 40, -10, -16), { // face down
      root: [-88, 0, 0, 0, 6, 0], torso: [-2, 0, 0], head: [0, 0, 60],
      armL: [150, 40, 0], foreL: [40], armR: [130, -60, 0], foreR: [10], sword: [-90, 0, -70],
      cape1: [-16], cape2: [-10], tailA: [-20], tailB: [-10]
    }), 9),
    f(pose(leg('L', 4, -6, 44, 12, 16), leg('R', 0, -2, 44, -12, -18), { // settled
      root: [-90, 0, 0, 0, 6, 0], torso: [0, 0, 0], head: [0, 0, 64],
      armL: [156, 44, 0], foreL: [44], armR: [134, -64, 0], foreR: [8], sword: [-90, 0, -76],
      cape1: [-2], cape2: [-2], tailA: [-4], tailB: [-2]
    }), 30)
  ]
}

// ---- sink: flailing while the stream takes him (2 frames x 4 ticks, looped)
const sink: Clip = {
  name: 'sink', loop: true,
  frames: [
    f(pose(leg('L', 20, -30, 30), leg('R', -10, -40, 40), {
      torso: [6, 0, -14], head: [14, 0, 10], armL: [150, 40, 0], foreL: [20], armR: [70, -70, 0], foreR: [40], sword: [-70, 0, -30],
      cape1: [-66], cape2: [20], tailA: [-90], tailB: [10]
    }), 4),
    f(pose(leg('L', -10, -40, 40), leg('R', 20, -30, 30), {
      torso: [6, 0, 14], head: [14, 0, -10], armL: [80, 70, 0], foreL: [40], armR: [140, -40, 0], foreR: [20], sword: [-70, 0, -30],
      cape1: [-74], cape2: [26], tailA: [-100], tailB: [16]
    }), 4)
  ]
}

// ---- charge attack (hold-to-charge; clips only — gameplay wiring is the next pass, see
// docs/legendary_gear_spec.md "Charge-up move"). Suggested hookup:
//   'charge'      loop while attack is held (low wind-up, trembling)
//   'chargeTier'  one-shot overlay each time a tier is reached (snap), then back to 'charge'
//   'chargeL1' | 'chargeL2' | 'chargeL3'  release clips; smear frames mark the active window
const WIDE = pose(leg('L', 44, -70, undefined, 12, 14), leg('R', -6, -62, undefined, -14, -24))
const CHARGE = (rz: number, sw: number, cape: number, sz = 1): Pose => pose(WIDE, {
  root: [-4, 0, -16, 0, 0, 0, 1, 1, sz], torso: [-16, 0, -38 + rz], head: [10, 0, 46 - rz],
  // blade drawn back low behind the right hip, free hand reaching forward for balance
  armR: [-34, -16, 0], foreR: [30], sword: [-14 + sw, 0, 196],
  armL: [52, 8, 30], foreL: [34],
  cape1: [cape], cape2: [cape * 0.6], tailA: [cape * 1.4], tailB: [cape * 0.7]
})
const charge: Clip = {
  name: 'charge', loop: true,
  frames: [
    f(CHARGE(0, 0, -18), 5),
    f(CHARGE(-2, 3, -26, 1.02), 5),
    f(CHARGE(0, -2, -34), 5),
    f(CHARGE(2, 2, -24, 0.98), 5)
  ]
}
const chargeTier: Clip = {
  name: 'chargeTier', loop: false,
  frames: [
    f(pose(CHARGE(-6, 14, -60, 1.07), { head: [-2, 0, 50], armL: [70, 20, 30] }), 3, { lift: 1 }), // snap: the power kicks
    f(CHARGE(4, -6, -44, 0.95), 4), // sinks deeper than before
    f(CHARGE(0, 0, -26), 4)
  ]
}

// L1: heavy rising cut from the hip, right to left, with a long follow-through (3 | 3+3 | 5+6+6)
const chargeL1: Clip = {
  name: 'chargeL1', loop: false,
  frames: [
    f(pose(WIDE, {
      root: [-4, 0, -22], torso: [-18, 0, -50], head: [10, 0, 60],
      armR: [60, 0, -110], foreR: [6], sword: [IN_LINE, 0, 0], armL: [60, 10, 40], foreL: [30],
      cape1: [-30], cape2: [-18], tailA: [-40], tailB: [-20]
    }), 3),
    f(pose(LUNGE, {
      root: [-6, 0, 4, 0, 4, 0], torso: [-12, 0, 14], head: [8, 0, -10],
      armR: [92, 0, 10], foreR: [2], sword: [IN_LINE, 0, 0], armL: [-30, 30, 0], foreL: [30],
      cape1: [-36], cape2: [-24], tailA: [-50], tailB: [-26]
    }), 3, { smear: {} }),
    f(pose(LUNGE, {
      root: [-6, 0, 20, 0, 6, 0], torso: [-8, 0, 56], head: [6, 0, -56],
      armR: [116, 0, 70], foreR: [2], sword: [IN_LINE, 0, 0], armL: [-44, 36, 0], foreL: [24],
      cape1: [-44], cape2: [-30], tailA: [-60], tailB: [-30]
    }), 3, { smear: {} }),
    f(pose(LUNGE, { // the blade carries on up and round behind the left shoulder
      root: [-4, 0, 28, 0, 6, 0], torso: [-4, 0, 70], head: [4, 0, -66],
      armR: [134, 0, 100], foreR: [24], sword: [IN_LINE + 14, 0, 0], armL: [-50, 40, 0], foreL: [20],
      cape1: [-24], cape2: [10], tailA: [-30], tailB: [14]
    }), 5, { smear: { from: 1, to: 2, fade: true } }),
    f(pose(COIL, {
      root: [0, 0, 16, 0, 3, 0], torso: [-8, 0, 44], head: [6, 0, -40],
      armR: [84, -4, 60], foreR: [30], sword: [-70, 0, -6], armL: [-20, 26, 0], foreL: [30],
      cape1: [-10], cape2: [-4], tailA: [-14], tailB: [-6]
    }), 6),
    f(pose(STANCE, { torso: [-6, 0, 10], head: [4, 0, -8], armR: [36, -8, 20], foreR: [34], sword: [-72, 0, -16] }), 6)
  ]
}

// L2: full spin slash — the whole body turns under an out-held blade (3 | 3x4 | 5+6)
const SPIN = (turn: number, extra: Pose = {}): Pose => pose(
  leg('L', 14, -26, 30, 6, 10), leg('R', -4, -30, 40, -8, -14),
  {
    root: [-2, 0, turn], torso: [-8, 0, -20], head: [6, 0, -10],
    armR: [86, 0, -70], foreR: [4], sword: [IN_LINE, 0, 0], armL: [70, 30, 70], foreL: [10],
    cape1: [-56], cape2: [-20], tailA: [-76], tailB: [-24]
  }, extra)
const chargeL2: Clip = {
  name: 'chargeL2', loop: false,
  frames: [
    f(pose(WIDE, { // coil the other way first
      root: [-4, 0, 30], torso: [-16, 0, 30], head: [10, 0, -50],
      armR: [70, 0, 60], foreR: [10], sword: [IN_LINE, 0, 0], armL: [-20, 40, 0], foreL: [30],
      cape1: [-20], cape2: [-10], tailA: [-26], tailB: [-12]
    }), 3),
    f(SPIN(-50), 3, { lift: 1, smear: {} }),
    f(SPIN(-140), 3, { lift: 2, smear: {} }),
    f(SPIN(-230), 3, { lift: 2, smear: {} }),
    f(SPIN(-320), 3, { lift: 1, smear: {} }),
    f(pose(LUNGE_R, { // skid to a stop, blade trailing out to the right
      root: [-4, 0, -372, 0, 2, 0], torso: [-14, 0, -30], head: [10, 0, 40],
      armR: [70, 0, -84], foreR: [10], sword: [IN_LINE + 8, 0, 0], armL: [20, 44, 0], foreL: [40],
      cape1: [-30], cape2: [16], tailA: [-40], tailB: [20]
    }), 5, { smear: { from: 3, to: 4, fade: true } }),
    f(pose(COIL, {
      root: [0, 0, -366], torso: [-8, 0, -20], head: [4, 0, 22],
      armR: [40, -10, -30], foreR: [34], sword: [-74, 0, -14], armL: [10, 20, 0], foreL: [34],
      cape1: [-8], cape2: [-4], tailA: [-10], tailB: [-6]
    }), 6)
  ]
}

// L3: the big one — sink, leap, hang at the top, bring the blade down through everything
// (3+4+3 | 3+6 | 8+6+6)
const chargeL3: Clip = {
  name: 'chargeL3', loop: false,
  frames: [
    f(pose(CROUCH, {
      root: [0, 0, 0, 0, 0, 0, 1.08, 1.08, 0.88], torso: [-20, 0, 0], head: [10, 0, 0],
      armR: [100, 22, 0], foreR: [30], sword: [-40, 0, 0], armL: [100, -22, 0], foreL: [30],
      cape1: [-4], cape2: [-2], tailA: [-6], tailB: [-4]
    }), 3),
    f(pose(leg('L', 30, -50, 40, 4, 6), leg('R', -10, -30, 50, -4, -8), { // leaping, blade climbing
      root: [4, 0, 0, 0, 0, 0, 0.94, 0.94, 1.1], torso: [8, 0, 0], head: [-4, 0, 0],
      armR: [160, 20, 0], foreR: [-6], sword: [-56, 0, 0], armL: [160, -20, 0], foreL: [-6],
      cape1: [8], cape2: [10], tailA: [10], tailB: [14]
    }), 4, { lift: 7 }),
    f(pose(leg('L', 60, -96, 30, 6, 8), leg('R', 20, -100, 40, -6, -10), { // hang: knees up, arched back, blade far behind
      root: [12, 0, 0], torso: [20, 0, 0], head: [-10, 0, 0],
      armR: [196, 20, 0], foreR: [-24], sword: [-30, 0, 0], armL: [196, -20, 0], foreL: [-24],
      cape1: [-40], cape2: [-20], tailA: [-56], tailB: [-24]
    }), 3, { lift: 12 }),
    f(pose(leg('L', 56, -40, 20, 4, 6), leg('R', -24, -56, 50, -4, -8), { // the cut
      root: [-14, 0, 0, 0, 4, 0], torso: [-22, 0, 0], head: [12, 0, 0],
      armR: [96, 18, 0], foreR: [0], sword: [-86, 0, 0], armL: [96, -18, 0], foreL: [0],
      cape1: [-60], cape2: [10], tailA: [-80], tailB: [10]
    }), 3, { lift: 6, smear: {} }),
    f(pose(leg('L', 66, -84, undefined, 6, 8), leg('R', -30, -46, 66, -6, -10), { // impact: blade buried
      root: [-14, 0, 0, 0, 6, 0, 1.08, 1.08, 0.86], torso: [-40, 0, 0], head: [26, 0, 0],
      armR: [50, 16, 0], foreR: [0], sword: [-80, 0, 0], armL: [50, -16, 0], foreL: [0],
      cape1: [-60], cape2: [30], tailA: [-76], tailB: [24]
    }), 6, { smear: {} }),
    f(pose(leg('L', 66, -86, undefined, 6, 8), leg('R', -28, -50, 66, -6, -10), { // hold
      root: [-14, 0, 0, 0, 6, 0], torso: [-42, 0, 0], head: [28, 0, 0],
      armR: [46, 16, 0], foreR: [0], sword: [-78, 0, 0], armL: [46, -16, 0], foreL: [0],
      cape1: [-16], cape2: [-4], tailA: [-24], tailB: [-6]
    }), 8, { smear: { from: 3, to: 4, fade: true } }),
    f(pose(leg('L', 46, -60, undefined, 6, 8), leg('R', -18, -34, 50, -6, -10), {
      root: [-6, 0, 0, 0, 3, 0], torso: [-20, 0, -4], head: [14, 0, 4],
      armR: [44, 4, 0], foreR: [14], sword: [-74, 0, -8], armL: [20, 10, 0], foreL: [30],
      cape1: [-2], cape2: [0], tailA: [-6], tailB: [-2]
    }), 6),
    f(pose(STANCE, { torso: [-8, 0, -10], armR: [24, -8, 0], foreR: [30], sword: [-72, 0, -18] }), 6)
  ]
}

// the bind pose, for the check sheet
const rest: Clip = { name: 'rest', loop: false, frames: [f({}, 60)] }

export const HERO_CLIPS: Clip[] = [idle, run, atk0, atk1, atk2, roll, hop, land, hurt, death, sink,
  charge, chargeTier, chargeL1, chargeL2, chargeL3, rest]

let bank: RigBank | null = null
export function heroBank(): RigBank {
  if (!bank) bank = new RigBank(makeHeroRig(), HERO_CLIPS, HERO_BLADE)
  return bank
}

export const LAND_TICKS = 6

// Which frame the hero shows right now. Driven only by sim state on the game clock, so hit
// stop freezes it. `z` overrides the draw height (the hop's crouch frame stays planted).
export function heroAnim(a: Actor, hc: HeroCtl, squash: boolean): { clip: string, tick: number, z?: number } {
  const t = a.stateT * 60 + 1e-4
  switch (a.state) {
    case 'run':
    case 'idle':
      if (squash && hc.landT * 60 < (a.state === 'run' ? 3 : LAND_TICKS)) return { clip: 'land', tick: hc.landT * 60 + 1e-4 }
      return a.state === 'run' ? { clip: 'run', tick: a.walk * 5 + 1e-4 } : { clip: 'idle', tick: t }
    case 'attack': return { clip: 'atk' + Math.max(0, hc.combo), tick: t }
    case 'roll': return { clip: 'roll', tick: t }
    case 'hop':
      if (squash && t < 2) return { clip: 'hop', tick: 0, z: 0 }
      return { clip: 'hop', tick: a.vz > 60 ? 2 : a.vz > -60 ? 8 : 18 }
    case 'hurt': return { clip: 'hurt', tick: t }
    case 'dead': return { clip: 'death', tick: t }
    case 'fall': return { clip: 'sink', tick: t }
  }
  return { clip: 'idle', tick: t }
}
