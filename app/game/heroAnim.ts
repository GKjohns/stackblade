// Hero animation clips: keyframed poses held on a stepped 16-bit cadence (ticks @ 60 Hz).
// Joint channels are [rx, ry, rz, tx, ty, tz, sx, sy, sz] (see rig.ts for the sign conventions).
// Cloth joints (cape1/2, tailA/B) are authored "in phase" with the body; the rig delays them
// 1-2 frames so they overlap and follow through.
import type { Actor } from './actors'
import { WEAPONS } from './gear'
import type { HeroCtl } from './hero'
import { heroRigDef } from './heroGear'
import { pose, Rig, RigBank, type Clip, type Frame, type Pose } from './rig'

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

// ---- spear set (Moonthorn): twin jabs, twin jabs, a piercing lunge. The shaft stays level:
// arm + forearm + spear pitch sum to ~10 degrees in every frame.
const JAB = (reach: number, twist: number, lift: number, extra: Pose = {}): Pose => pose(LUNGE, {
  root: [-4, 0, twist * 0.3, 0, 2 + reach * 0.03, 0], torso: [-10, 0, twist], head: [6, 0, -twist * 0.85],
  armR: [84 + lift, 0, 0], foreR: [4], sword: [-80 - lift * 0.6, 0, 0],
  armL: [-30, 26, 0], foreL: [40], cape1: [-26], cape2: [-18], tailA: [-34], tailB: [-20]
}, extra)
const JAB_COIL = (twist: number, extra: Pose = {}): Pose => pose(COIL, {
  root: [0, 0, twist * 0.3], torso: [-6, 0, twist], head: [4, 0, -twist * 0.9],
  armR: [-34, -8, 0], foreR: [96], sword: [-52, 0, 0],
  armL: [50, 10, 30], foreL: [30], cape1: [-10], cape2: [-8], tailA: [-14], tailB: [-10]
}, extra)
const thr0: Clip = {
  name: 'atk0', loop: false,
  frames: [
    f(JAB_COIL(-36), 2),
    f(JAB(40, 26, 0), 2, { smear: {} }),
    f(pose(JAB_COIL(-10), { armR: [10, -6, 0], foreR: [80], sword: [-80, 0, 0] }), 1),
    f(JAB(60, 30, 10, { root: [-4, 0, 9, 0, 4, 0] }), 2, { smear: {} }),
    f(pose(COIL, {
      root: [0, 0, 4, 0, 1, 0], torso: [-6, 0, 10], head: [4, 0, -8], armR: [40, -6, 0], foreR: [40], sword: [-72, 0, -10],
      armL: [10, 20, 0], foreL: [34], cape1: [-8], cape2: [-4], tailA: [-10], tailB: [-6]
    }), 5, { smear: { from: 2, to: 3, fade: true } })
  ]
}
const thr1: Clip = {
  name: 'atk1', loop: false,
  frames: [
    f(JAB_COIL(-30, { armR: [-20, -8, 0], foreR: [70], sword: [-30, 0, 0] }), 2),
    f(JAB(40, 22, -16, { root: [-8, 0, 6, 0, 2, 0] }), 2, { smear: {} }),
    f(pose(JAB_COIL(-8), { armR: [20, -6, 0], foreR: [70], sword: [-74, 0, 0] }), 1),
    f(JAB(60, 30, 18, { root: [-2, 0, 9, 0, 4, 0] }), 2, { smear: {} }),
    f(pose(COIL, {
      root: [0, 0, 4, 0, 1, 0], torso: [-6, 0, 10], head: [4, 0, -8], armR: [40, -6, 0], foreR: [40], sword: [-72, 0, -10],
      armL: [10, 20, 0], foreL: [34], cape1: [-8], cape2: [-4], tailA: [-10], tailB: [-6]
    }), 5, { smear: { from: 2, to: 3, fade: true } })
  ]
}
const PIERCE = (ty: number, extra: Pose = {}): Pose => pose(leg('L', 54, -50, undefined, 4, 6), leg('R', -42, -8, 50, -4, -10), {
  root: [-12, 0, 10, 0, ty, 0], torso: [-20, 0, 34], head: [16, 0, -30],
  armR: [94, 0, 0], foreR: [0], sword: [-84, 0, 0], armL: [-52, 30, 0], foreL: [20],
  cape1: [-58], cape2: [-24], tailA: [-76], tailB: [-28]
}, extra)
const thr2: Clip = {
  name: 'atk2', loop: false,
  frames: [
    f(pose(WIDE, { // deep coil, off hand sighting the target
      root: [-4, 0, -20, 0, -2, 0, 1.04, 1.04, 0.94], torso: [-14, 0, -48], head: [8, 0, 46],
      armR: [-44, -10, 0], foreR: [100], sword: [-46, 0, 0], armL: [70, 10, 34], foreL: [20],
      cape1: [-14], cape2: [-8], tailA: [-18], tailB: [-10]
    }), 4),
    f(PIERCE(6), 3, { lift: 1, smear: {} }),
    f(PIERCE(8, { armR: [98, 0, 0], sword: [-88, 0, 0] }), 3, { smear: { from: 0, to: 1, fade: true } }),
    f(pose(LUNGE, {
      root: [-6, 0, 8, 0, 4, 0], torso: [-12, 0, 20], head: [8, 0, -18], armR: [70, 0, 10], foreR: [20], sword: [-80, 0, 0],
      armL: [-30, 26, 0], foreL: [30], cape1: [-20], cape2: [8], tailA: [-26], tailB: [10]
    }), 6),
    f(pose(STANCE, { torso: [-6, 0, 4], head: [4, 0, -4], armR: [30, -8, 10], foreR: [34], sword: [-72, 0, -16] }), 6)
  ]
}
// Moonthorn L3 — comet lunge: coil to the ground, then the whole body goes flat behind the point
// (5+5 | 3+6 | 8+6+6)
const COMET_COIL = (sz: number, sw: number): Pose => pose(WIDE, {
  root: [-6, 0, -24, 0, -3, 0, 1.06, 1.06, sz], torso: [-18, 0, -54], head: [10, 0, 52],
  armR: [-50, -12, 0], foreR: [104], sword: [sw, 0, 0], armL: [76, 8, 36], foreL: [10],
  cape1: [-20], cape2: [-12], tailA: [-28], tailB: [-14]
})
const COMET = (ty: number): Pose => pose(leg('L', 60, -40, 10, 4, 6), leg('R', -52, -6, 60, -4, -10), {
  root: [-24, 0, 12, 0, ty, 0], torso: [-26, 0, 36], head: [30, 0, -34],
  armR: [100, 0, 0], foreR: [0], sword: [-76, 0, 0], armL: [-60, 34, 0], foreL: [10],
  cape1: [-74], cape2: [-30], tailA: [-96], tailB: [-34]
})
const cometL3: Clip = {
  name: 'chargeL3', loop: false,
  frames: [
    f(COMET_COIL(0.9, -44), 5),
    f(COMET_COIL(0.86, -40), 5),
    f(COMET(8), 3, { lift: 2, smear: {} }),
    f(COMET(10), 6, { lift: 2, smear: { from: 1, to: 2 } }),
    f(pose(LUNGE_R, { // skid
      root: [-8, 0, 20, 0, 4, 0], torso: [-16, 0, 30], head: [10, 0, -26], armR: [80, 0, 20], foreR: [10], sword: [-80, 0, 0],
      armL: [20, 44, 0], foreL: [40], cape1: [-30], cape2: [16], tailA: [-40], tailB: [20]
    }), 8, { smear: { from: 1, to: 2, fade: true } }),
    f(pose(COIL, {
      root: [0, 0, 10, 0, 2, 0], torso: [-8, 0, 16], head: [6, 0, -14], armR: [50, -6, 10], foreR: [34], sword: [-74, 0, -8],
      armL: [10, 20, 0], foreL: [34], cape1: [-8], cape2: [-4], tailA: [-10], tailB: [-6]
    }), 6),
    f(pose(STANCE, { torso: [-8, 0, -10], armR: [24, -8, 0], foreR: [30], sword: [-72, 0, -18] }), 6)
  ]
}

// ---- claiming a legendary: look up, reach, raise it overhead (held while the title card shows),
// then thrust the blade to the sky once the gear has assembled. Driven on REAL time by legend.ts.
const FEET = pose(leg('L', 6, -6, undefined, 7, 10), leg('R', -6, -4, undefined, -7, -12))
const RAISE = (cape: number, sz: number): Pose => pose(FEET, {
  root: [0, 0, 0, 0, 0, 0, 1, 1, sz], torso: [8, 0, 0], head: [22, 0, 0],
  armL: [178, 6, 0], foreL: [0], armR: [20, -30, 0], foreR: [20], sword: [-80, 0, -40],
  cape1: [cape], cape2: [cape * 0.7], tailA: [cape * 1.3], tailB: [cape * 0.8]
})
const claim: Clip = {
  name: 'claim', loop: false,
  frames: [
    f(pose(leg('L', 30, -50, undefined, 6, 8), leg('R', 20, -46, undefined, -6, -10), {
      root: [0, 0, 0, 0, 0, 0, 1.04, 1.04, 0.95], torso: [-6, 0, 0], head: [16, 0, 0],
      armL: [20, 22, 0], foreL: [20], armR: [10, -16, 0], foreR: [30], sword: [-72, 0, -25],
      cape1: [-6], cape2: [-4], tailA: [-8], tailB: [-6]
    }), 6),
    f(pose(FEET, {
      torso: [4, 0, 0], head: [20, 0, 0], armL: [118, 14, 0], foreL: [24], armR: [14, -18, 0], foreR: [26], sword: [-76, 0, -30],
      cape1: [-14], cape2: [-8], tailA: [-18], tailB: [-10]
    }), 5),
    f(RAISE(-30, 1.05), 6, { lift: 1 }),
    f(RAISE(-42, 1.03), 10),
    f(RAISE(-34, 1.04), 10)
  ]
}
const claimEnd: Clip = {
  name: 'claimEnd', loop: false,
  frames: [
    f(pose(WIDE, { // the new power answers: blade to the sky
      root: [0, 0, 0, 0, 0, 0, 1, 1, 1.03], torso: [6, 0, -10], head: [18, 0, 8],
      armR: [178, -8, 0], foreR: [0], sword: [-82, 0, 0], armL: [10, 30, 0], foreL: [92],
      cape1: [-56], cape2: [-34], tailA: [-70], tailB: [-40]
    }), 5, { lift: 1 }),
    f(pose(WIDE, {
      torso: [4, 0, -10], head: [14, 0, 8], armR: [174, -8, 0], foreR: [0], sword: [-80, 0, 0], armL: [10, 30, 0], foreL: [90],
      cape1: [-36], cape2: [-16], tailA: [-44], tailB: [-20]
    }), 30),
    f(STANCE, 6)
  ]
}

// the bind pose, for the check sheet
const rest: Clip = { name: 'rest', loop: false, frames: [f({}, 60)] }

export const HERO_CLIPS: Clip[] = [idle, run, atk0, atk1, atk2, roll, hop, land, hurt, death, sink,
  charge, chargeTier, chargeL1, chargeL2, chargeL3, claim, claimEnd, rest]

// Clip set for a weapon: heavy / swept blades reuse the sword clips on their own cadence, the
// spear brings its own attacks and finisher.
function clipsFor(weapon: number): Clip[] {
  const w = WEAPONS[weapon]!
  if (w.thrust) return HERO_CLIPS.map(c => c.name === 'atk0' ? thr0 : c.name === 'atk1' ? thr1 : c.name === 'atk2' ? thr2 : c.name === 'chargeL3' ? cometL3 : c)
  if (!w.ticks) return HERO_CLIPS
  return HERO_CLIPS.map((c) => {
    const m = /^atk(\d)$/.exec(c.name)
    if (!m) return c
    const tk = w.ticks![Number(m[1])]!
    return { ...c, frames: c.frames.map((fr, i) => ({ ...fr, ticks: tk[i] ?? fr.ticks })) }
  })
}

// One bank per loadout (weapon | worn gear << 2), built on first use. A handful stay warm.
const banks = new Map<number, RigBank>()
let active = 0
export function heroBank(key = active): RigBank {
  let b = banks.get(key)
  if (b) {
    banks.delete(key)
    banks.set(key, b)
    return b
  }
  const { def, blade } = heroRigDef(key & 3, key >> 2)
  b = new RigBank(new Rig(def), clipsFor(key & 3), blade)
  banks.set(key, b)
  if (banks.size > 5) {
    for (const k of banks.keys()) {
      if (k !== active && k !== key) {
        banks.delete(k)
        break
      }
    }
  }
  return b
}
export function setHeroLoadout(key: number) {
  active = key
}
export function heroLoadout() {
  return active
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
    case 'charge':
      // each tier reached snaps the pose, then he sinks back into the trembling wind-up
      if (hc.tier > 0 && hc.tierT * 60 < 11) return { clip: 'chargeTier', tick: hc.tierT * 60 + 1e-4 }
      return { clip: 'charge', tick: t }
    case 'release': return { clip: 'chargeL' + hc.relTier, tick: t }
    case 'claim': return { clip: hc.claimClip, tick: hc.claimTick + 1e-4 }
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
