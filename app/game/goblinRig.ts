// Club goblin: 16 parts in a 64x64x56 rest space (+y is his front, +x his right / club hand).
// ~40 slices to the hood. A hunched bow-legged brute with a head as wide as his shoulders,
// long ears (the right one notched) that flap a frame behind him, a plum hood whose beaded tip
// trails two frames behind, a bone-spiked pauldron, a tooth necklace and a studded cudgel he
// carries over the shoulder.
import { EM } from './enemyMats'
import { pose, Rig, type Blade, type Clip, type Frame, type PartSpec, type Pose, type RigDef } from './rig'
import type { VoxelBuilder } from './voxel'

const C = 31.5
const LEG = 4.5, ARM = 9.5
const HIP_Z = 11, KNEE_Z = 6, ANKLE_Z = 1.5
const SHOULDER_Z = 21, ELBOW_Z = 15, HAND_Z = 9

function thigh(s: number) {
  return (b: VoxelBuilder) => b.capsule(C + s * LEG, C, HIP_Z, C + s * LEG, C, KNEE_Z, 2.6, 2.2, EM.gSkin)
}
function shin(s: number) {
  return (b: VoxelBuilder) => {
    const x = C + s * LEG
    b.capsule(x, C, KNEE_Z, x, C, 2.4, 2.2, 2, (_x, _y, z) => z === 3 || z === 4 ? EM.gRag : EM.gSkin)
  }
}
function foot(s: number) {
  return (b: VoxelBuilder) => {
    const x = C + s * LEG
    // big flat bare foot with three pale claws
    b.box(x - 2, C - 2, 0, x + 2, C + 5, 1, EM.gSkinD)
    b.box(x - 1, C - 1, 2, x + 1, C + 2, 2, EM.gSkinD)
    for (const dx of [-2, 0, 2]) b.set(x + dx, C + 6, 0, EM.gBone)
  }
}
function upperArm(s: number) {
  return (b: VoxelBuilder) => b.capsule(C + s * ARM, C, SHOULDER_Z, C + s * ARM, C, ELBOW_Z, 2.4, 2.1, EM.gSkin)
}
function foreArm(s: number) {
  return (b: VoxelBuilder) => {
    const x = C + s * ARM
    b.capsule(x, C, ELBOW_Z, x, C, 10.5, 2.1, 2.4, (_x, _y, z) => z >= 11 && z <= 13 ? EM.gLeather : EM.gSkin)
    b.ellipsoid(x, C, HAND_Z, 2.8, 2.8, 2.6, EM.gSkinL)
  }
}
function ear(s: number) {
  return (b: VoxelBuilder) => {
    b.capsule(C + s * 8, C + 3, 29, C + s * 19, C - 1, 32.5, 2.6, 0.8, (_x, y, z, t) => t > 0.2 && z <= 30 && y >= C + 1 ? EM.gSkinD : EM.gSkin)
    if (s > 0) {
      // a notch bitten out of the right ear
      for (let z = 28; z <= 30; z++) for (let y = 28; y <= 36; y++) b.set(C + 14, y, z, 0)
      b.set(C + 13, C + 1, 29, 0)
    } else {
      b.ellipsoid(C - 12.5, C + 2, 27.8, 1.3, 1.3, 1.3, EM.gBone) // bone earring
    }
  }
}

const parts: PartSpec[] = [
  {
    name: 'root', parent: null, pivot: [C, C, HIP_Z],
    build(b) {
      b.ellipsoid(C, C, 11.5, 7, 4.8, 3, EM.gLeather)
      // ragged loincloth, front and back
      for (let z = 5; z <= 11; z++) for (let x = 29; x <= 34; x++) {
        if (z <= 6 && x % 2 === (z === 5 ? 0 : 1)) continue
        for (const y of [C + 4, C + 5, C - 4, C - 5]) b.set(x, y, z, EM.gHood)
      }
      // belt with a bone buckle
      for (let z = 12; z <= 13; z++) for (let y = 24; y <= 39; y++) for (let x = 24; x <= 39; x++) {
        const dx = (x - C) / 7.6, dy = (y - C) / 5.4
        if (dx * dx + dy * dy <= 1) b.set(x, y, z, EM.gWoodD)
      }
      for (const x of [31, 32]) for (const z of [12, 13]) b.paintFront(x, z, EM.gBone)
    }
  },
  { name: 'thighL', parent: 'root', pivot: [C - LEG, C, HIP_Z], build: thigh(-1) },
  { name: 'shinL', parent: 'thighL', pivot: [C - LEG, C, KNEE_Z], build: shin(-1) },
  { name: 'footL', parent: 'shinL', pivot: [C - LEG, C, ANKLE_Z], build: foot(-1) },
  { name: 'thighR', parent: 'root', pivot: [C + LEG, C, HIP_Z], build: thigh(1) },
  { name: 'shinR', parent: 'thighR', pivot: [C + LEG, C, KNEE_Z], build: shin(1) },
  { name: 'footR', parent: 'shinR', pivot: [C + LEG, C, ANKLE_Z], build: foot(1) },
  {
    name: 'torso', parent: 'root', pivot: [C, C, 12.5],
    build(b) {
      // barrel chest in a leather jerkin, open down the front
      b.ellipsoid(C, C, 17.5, 8.4, 5.8, 6.6, (_x, _y, z) => z < 13 ? 0 : EM.gLeather)
      for (let z = 15; z <= 22; z++) for (const x of [30, 31, 32, 33]) {
        if ((x === 30 || x === 33) && z < 19) continue
        b.paintFront(x, z, EM.gSkin)
      }
      // the hood's mantle over the hump
      b.ellipsoid(C, C - 1.6, 21.4, 8.2, 5.2, 3.6, (x, y, z) => z >= 19 && !(z === 19 && (x + y) % 3 === 0) ? EM.gHood : 0)
      // necklace of teeth
      for (const x of [28, 31, 32, 35]) b.paintFront(x, 20, EM.gBone)
      // left pauldron with a bone spike
      b.ellipsoid(C - 9.4, C, 22.4, 3.6, 3.8, 2.7, (_x, _y, z) => z <= 21 ? EM.gWoodD : EM.gLeather)
      b.capsule(C - 10, C, 24, C - 14, C - 0.5, 27.5, 1.4, 0.6, EM.gBone)
    }
  },
  {
    name: 'head', parent: 'torso', pivot: [C, C + 1.5, 22],
    build(b) {
      const hy = C + 3, hz = 28.5
      b.ellipsoid(C, hy, hz, 9.2, 7.4, 6.6, EM.gSkin)
      b.ellipsoid(C, hy + 1, 25.2, 7.8, 6.4, 3.6, EM.gSkin) // heavy jaw
      // hood pushed back off the brow: the crown and the back of the skull only
      b.ellipsoid(C, hy - 1, hz + 1, 10, 8.2, 7, (_x, y, z) => {
        if (z < 25) return 0
        const edge = hy + 1.5 - (z - 30) * 0.9 // the rim sweeps back as it comes down
        if (y > Math.min(hy + 1.5, edge + 2.5)) return 0
        return y > Math.min(hy + 1.5, edge + 2.5) - 1.6 ? EM.gHoodD : EM.gHood
      })
      // face: heavy brow, big slanted lamp eyes, hooked nose, underbite with fangs
      for (let x = 24; x <= 39; x++) b.paintFront(x, 31, x >= 30 && x <= 33 ? EM.gSkinD : EM.ink)
      for (const [ex, s] of [[25, 1], [35, -1]] as [number, number][]) {
        for (let x = ex; x < ex + 4; x++) for (const z of [28, 29, 30]) b.paintFront(x, z, EM.gEye)
        const inner = s > 0 ? ex + 3 : ex
        b.paintFront(inner, 30, EM.ink) // the brow cuts the inner corner: a glare
        for (let x = ex; x < ex + 4; x++) b.paintFront(x, 27, EM.gSkinD) // socket shadow
        b.paintFront(inner - s, 28, EM.ink)
        b.paintFront(inner - s, 29, EM.ink)
        b.paintFront(inner - 3 * s, 28, EM.gSkin)
      }
      // a wide grin: ink gum line over a row of teeth, two fangs jutting up from the underbite
      for (let x = 26; x <= 37; x++) {
        b.paintFront(x, 25, EM.ink)
        b.paintFront(x, 24, x % 2 ? EM.gBone : EM.ink)
      }
      for (const x of [27, 36]) for (const z of [24, 25, 26]) b.paintFront(x, z, EM.gBone)
      b.capsule(C, hy + 6.8, 27.4, C, hy + 10.6, 25.4, 2.2, 1.5, EM.gSkinL)
    }
  },
  { name: 'earL', parent: 'head', pivot: [C - 8, C + 3, 29], build: ear(-1) },
  { name: 'earR', parent: 'head', pivot: [C + 8, C + 3, 29], build: ear(1) },
  {
    name: 'hoodTip', parent: 'head', pivot: [C, C - 2.5, 34.5],
    build(b) {
      b.capsule(C, C - 2, 34.5, C, C - 10, 31, 2.9, 1.3, EM.gHood)
      b.ellipsoid(C, C - 11, 30.4, 1.6, 1.6, 1.6, EM.gBone)
    }
  },
  { name: 'armL', parent: 'torso', pivot: [C - ARM, C, SHOULDER_Z], build: upperArm(-1) },
  { name: 'foreL', parent: 'armL', pivot: [C - ARM, C, ELBOW_Z], build: foreArm(-1) },
  { name: 'armR', parent: 'torso', pivot: [C + ARM, C, SHOULDER_Z], build: upperArm(1) },
  { name: 'foreR', parent: 'armR', pivot: [C + ARM, C, ELBOW_Z], build: foreArm(1) },
  {
    name: 'club', parent: 'foreR', pivot: [C + ARM, C, HAND_Z],
    build(b) {
      const x = C + ARM
      b.capsule(x, C - 3, HAND_Z, x, C + 9, HAND_Z, 1.3, 1.6, (_x, y) => y <= C + 2 ? EM.gLeather : EM.gWoodD)
      b.capsule(x, C + 9, HAND_Z, x, C + 20, HAND_Z, 2.4, 4.3, EM.gWood)
      b.ellipsoid(x, C + 20.5, HAND_Z, 4.4, 2.8, 4.4, EM.gWoodD)
      b.speckle(EM.gWood, 5, 0.16)
      // iron band and bone studs
      for (let z = 3; z <= 15; z++) for (let xx = 34; xx <= 48; xx++) for (const y of [42, 43]) if (b.get(xx, y, z)) b.set(xx, y, z, EM.gIron)
      for (const [dx, y, dz] of [[4, 17, 0], [-4, 18, 0], [0, 15, 4], [0, 19, -4], [3, 13, 2], [-3, 14, -2], [2, 20, 3]] as [number, number, number][]) {
        b.set(x + dx, C + y, HAND_Z + dz, EM.gBone)
        b.set(x + dx + Math.sign(dx), C + y, HAND_Z + dz + Math.sign(dz), EM.gBone)
      }
    }
  }
]

export const GOBLIN_CLUB: Blade = { part: 'club', a: [C + ARM, C + 13, HAND_Z], b: [C + ARM, C + 23, HAND_Z] }

export const GOBLIN_RIG_DEF: RigDef = {
  name: 'goblin',
  grid: [64, 64, 56],
  center: [C, C],
  parts,
  draw: ['thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'root', 'torso', 'hoodTip', 'head', 'earL', 'earR',
    'armL', 'foreL', 'armR', 'foreR', 'club'],
  lag: { earL: 1, earR: 1, hoodTip: 2 },
  float: ['club', 'earL', 'earR', 'hoodTip']
}

export function makeGoblinRig() {
  return new Rig(GOBLIN_RIG_DEF)
}

// ------------------------------------------------------------------ clips

const leg = (side: 'L' | 'R', th: number, knee: number, ft?: number, out = 0, yaw = 0): Pose => ({
  ['thigh' + side]: [th, out, yaw],
  ['shin' + side]: [knee],
  ['foot' + side]: [ft ?? -(th + knee)]
})
function mirrorLegs(p: Pose): Pose {
  const out: Pose = { ...p }
  for (const j of ['thigh', 'shin', 'foot']) {
    const flip = (v?: number[]) => v ? [v[0] ?? 0, -(v[1] ?? 0), -(v[2] ?? 0), ...v.slice(3)] : []
    out[j + 'L'] = flip(p[j + 'R'])
    out[j + 'R'] = flip(p[j + 'L'])
  }
  return out
}
// up: tips lift; back: tips sweep behind the head
const ears = (up: number, back: number, twitch = 0): Pose => ({ earL: [0, up, back], earR: [0, -up - twitch, -back] })
const f = (p: Pose, ticks: number, extra: Partial<Frame> = {}): Frame => ({ pose: p, ticks, ...extra })
const IN_LINE = -90 // the club continues the forearm

// bow-legged slouch, cudgel over the right shoulder
const BASE: Pose = pose(
  leg('L', 22, -36, undefined, 12, 10),
  leg('R', 16, -32, undefined, -12, -12),
  {
    torso: [-22, 0, 0], head: [28, 0, 0], hoodTip: [6],
    armL: [16, 16, 0], foreL: [26],
    armR: [52, -12, 0], foreR: [104], club: [20, 0, -8]
  },
  ears(0, 0)
)

// idle: wheezy breathing, a suspicious look left and right, the club bouncing on his shoulder
const idle: Clip = {
  name: 'idle', loop: true,
  frames: [
    f(BASE, 12),
    f(pose(BASE, { torso: [-22, 0, 4, 0, 0, 0, 1, 1, 1.04], head: [14, 0, 16], club: [26, 0, -8], armL: [16, 18, 0], hoodTip: [2] }, ears(8, 4)), 12),
    f(pose(BASE, { torso: [-20, 0, 0, 0, 0, 0, 1, 1, 1.06], head: [12, 0, 0], club: [30, 0, -8], armL: [16, 20, 0], hoodTip: [0] }, ears(12, 6, 14)), 12),
    f(pose(BASE, { torso: [-22, 0, -4, 0, 0, 0, 1, 1, 1.03], head: [16, 0, -14], club: [24, 0, -8], armL: [16, 18, 0], hoodTip: [4] }, ears(4, 2)), 12)
  ]
}

// walk: a hunched waddle — contact / down / pass / up, twice (8 frames, 4-tick holds)
const WALK_LEGS: Pose[] = [
  pose(leg('L', 38, -14, -18, 12, 8), leg('R', -18, -34, 38, -12, -8)), // left heel reaches
  pose(leg('L', 34, -62, undefined, 14, 8), leg('R', -2, -74, 34, -12, -8)), // sinks onto it
  pose(leg('L', 4, -22, undefined, 12, 6), leg('R', 34, -84, 30, -10, -6)), // right knee swings through
  pose(leg('L', -24, -18, 40, 12, 6), leg('R', 50, -52, 0, -10, -6)) // pushes off
]
const WALK_BODY = (k: number): Pose => {
  const sw = Math.cos(k / 8 * Math.PI * 2) // +1 with the left leg forward
  const down = k % 4 === 1, up = k % 4 === 3
  return {
    root: [0, -4 * sw, -8 * sw],
    torso: [down ? -30 : up ? -22 : -26, 5 * sw, 12 * sw],
    head: [down ? 22 : 16, -3 * sw, -8 * sw],
    hoodTip: [down ? -20 : up ? 24 : 4],
    armL: [-34 * sw + 8, 14, 0], foreL: [34 + 12 * sw],
    armR: [52 + 6 * sw, -12, 0], foreR: [104], club: [down ? 12 : up ? 30 : 20, 0, -8],
    ...ears(down ? -14 : up ? 22 : 4, down ? -6 : up ? 16 : 6)
  }
}
const walk: Clip = {
  name: 'walk', loop: true,
  frames: Array.from({ length: 8 }, (_, k) => {
    const legs = k < 4 ? WALK_LEGS[k]! : mirrorLegs(WALK_LEGS[k - 4]!)
    return f(pose(legs, WALK_BODY(k)), 4)
  })
}

// attack: one clip, three states. windup 0-27 (4+5+9+9), swing 27-38 (3+4+4), recover 38-71 (8+8+8+9).
const WIDE = pose(leg('L', 34, -52, undefined, 16, 14), leg('R', -8, -44, undefined, -18, -26))
const LUNGE = pose(leg('L', 48, -56, undefined, 12, 10), leg('R', -34, -18, 50, -10, -14))
const attack: Clip = {
  name: 'attack', loop: false,
  frames: [
    // --- windup
    f(pose(WIDE, { // dips, the club comes off the shoulder
      root: [0, 0, -10], torso: [-30, 0, -16], head: [22, 0, 14],
      armR: [84, 0, -40], foreR: [50], club: [-40, 0, 0], armL: [30, 20, 10], foreL: [40], hoodTip: [10]
    }, ears(-10, -4)), 4),
    f(pose(WIDE, { // twists away, club drawn back and up
      root: [0, 0, -22], torso: [-14, 0, -40], head: [14, 0, 44],
      armR: [118, 0, -76], foreR: [24], club: [IN_LINE + 20, 0, 0], armL: [56, 16, 30], foreL: [30], hoodTip: [-10]
    }, ears(10, 12)), 5),
    f(pose(WIDE, { // coiled at the top, pointing at you
      root: [4, 0, -28], torso: [-6, 0, -52], head: [8, 0, 62],
      armR: [136, 0, -96], foreR: [14], club: [IN_LINE + 26, 0, 0], armL: [74, 10, 46], foreL: [14], hoodTip: [-24]
    }, ears(20, 18)), 9),
    f(pose(WIDE, { // ...and trembling with it
      root: [4, 0, -30, 0, 0, 0, 1.03, 1.03, 0.96], torso: [-4, 0, -56], head: [6, 0, 66],
      armR: [142, 0, -100], foreR: [8], club: [IN_LINE + 34, 0, 6], armL: [70, 12, 46], foreL: [20], hoodTip: [-14]
    }, ears(26, 22, 10)), 9),
    // --- swing
    f(pose(LUNGE, { // the club comes round past his right side
      root: [-4, 0, -4, 0, 2, 0], torso: [-26, 0, -8], head: [20, 0, 10],
      armR: [104, 0, -16], foreR: [6], club: [IN_LINE, 0, 0], armL: [10, 30, 0], foreL: [40], hoodTip: [-34]
    }, ears(-10, 30)), 3, { smear: {} }),
    f(pose(LUNGE, { // across the front, low
      root: [-6, 0, 16, 0, 4, 0], torso: [-34, 0, 40], head: [26, 0, -36],
      armR: [84, 0, 46], foreR: [6], club: [IN_LINE, 0, 0], armL: [-30, 34, 0], foreL: [30], hoodTip: [-40]
    }, ears(-16, 34)), 4, { smear: {} }),
    f(pose(LUNGE, { // wraps round his left side
      root: [-6, 0, 26, 0, 4, 0], torso: [-38, 0, 62], head: [28, 0, -54],
      armR: [70, 0, 84], foreR: [22], club: [IN_LINE + 12, 0, 0], armL: [-40, 36, 0], foreL: [26], hoodTip: [-10]
    }, ears(-6, 20)), 4, { smear: { from: 4, to: 5, fade: true } }),
    // --- recover
    f(pose(leg('L', 54, -70, undefined, 12, 10), leg('R', -20, -40, 40, -12, -14), { // overbalanced, club head in the dirt
      root: [-8, 0, 22, 0, 3, 0], torso: [-46, 0, 50], head: [34, 0, -30],
      armR: [44, 0, 70], foreR: [16], club: [-64, 0, 0], armL: [-20, 30, 0], foreL: [50], hoodTip: [30]
    }, ears(-24, -10)), 8),
    f(pose(leg('L', 44, -66, undefined, 12, 10), leg('R', 4, -50, undefined, -12, -14), { // winded
      root: [-4, 0, 14, 0, 2, 0, 1, 1, 0.96], torso: [-50, 0, 30], head: [22, 0, -12],
      armR: [36, -6, 50], foreR: [20], club: [-60, 0, 0], armL: [20, 20, 0], foreL: [60], hoodTip: [20]
    }, ears(-30, -14)), 8),
    f(pose(leg('L', 34, -52, undefined, 12, 10), leg('R', 10, -40, undefined, -12, -14), { // heaves it back up
      root: [0, 0, 6, 0, 1, 0], torso: [-30, 0, 8], head: [20, 0, 0],
      armR: [70, -8, 20], foreR: [60], club: [-30, 0, -4], armL: [24, 18, 0], foreL: [40], hoodTip: [-10]
    }, ears(6, 6)), 8),
    f(pose(BASE, { // onto the shoulder
      torso: [-18, 0, 0], head: [14, 0, 0], armR: [60, -12, 0], foreR: [96], club: [4, 0, -8], hoodTip: [-6]
    }, ears(14, 8)), 9)
  ]
}

// hurt: head snaps back with the ears whipping forward, then a clutching hunch (5 + 7 ticks)
const hurt: Clip = {
  name: 'hurt', loop: false,
  frames: [
    f(pose(leg('L', 34, -22, 10, 14, 10), leg('R', -20, -44, 40, -14, -12), {
      root: [10, 0, 0, 0, -2, 0], torso: [8, 0, -12], head: [30, 0, 10], hoodTip: [40],
      armL: [-10, 70, 0], foreL: [30], armR: [80, -50, 0], foreR: [50], club: [-30, 0, -30]
    }, ears(-30, -30)), 5),
    f(pose(leg('L', 30, -50, undefined, 14, 10), leg('R', 2, -40, undefined, -14, -12), {
      root: [-2, 0, 0, 0, -1, 0], torso: [-38, 0, -8], head: [4, 0, 6], hoodTip: [-30],
      armL: [40, 10, 30], foreL: [80], armR: [40, -16, 0], foreR: [70], club: [-20, 0, -20]
    }, ears(24, 20)), 7)
  ]
}

// death: knocked off his feet, the club spinning away, flat on his back (5 + 5 + 6 + 6 + 8 + 10)
const SPRAWL = { armL: [150, 50, 0], foreL: [30], armR: [140, -60, 0], foreR: [20] }
const death: Clip = {
  name: 'death', loop: false,
  frames: [
    f(pose(leg('L', 40, -24, 10, 14, 10), leg('R', -10, -50, 40, -14, -12), {
      root: [16, 0, 10, 0, -2, 0], torso: [14, 0, -10], head: [34, 0, 10], hoodTip: [40],
      armL: [-20, 80, 0], foreL: [20], armR: [90, -60, 0], foreR: [30], club: [-40, 0, -40]
    }, ears(-34, -34)), 5, { lift: 2 }),
    f(pose(leg('L', 60, -40, 20, 16, 10), leg('R', 30, -70, 40, -16, -12), {
      root: [44, 0, 24, 0, -4, 0], torso: [10, 0, 0], head: [20, 0, 0], hoodTip: [20],
      armL: [60, 70, 0], foreL: [20], armR: [130, -60, 0], foreR: [10], club: [-80, 0, -70, 6, -2, 8]
    }, ears(-20, -20)), 5, { lift: 3 }),
    f(pose(leg('L', 80, -50, 30, 16, 10), leg('R', 60, -70, 40, -16, -12), {
      root: [74, 0, 30, 0, -6, 0], torso: [6, 0, 0], head: [6, 0, 0], hoodTip: [0],
      ...SPRAWL, club: [-90, 0, -120, 12, -6, 10]
    }, ears(10, 10)), 6, { lift: 1 }),
    f(pose(leg('L', 96, -70, 30, 18, 10), leg('R', 80, -80, 40, -18, -12), { // lands flat, legs in the air
      root: [90, 0, 32, 0, -8, 0, 1.05, 1.05, 0.92], torso: [0, 0, 0], head: [-10, 0, 0], hoodTip: [-20],
      ...SPRAWL, club: [-90, 0, -170, 16, -10, 4]
    }, ears(30, 20)), 6),
    f(pose(leg('L', 30, -20, 30, 20, 16), leg('R', 16, -30, 40, -20, -16), { // legs flop
      root: [90, 0, 32, 0, -8, 0], torso: [0, 0, 0], head: [-4, 0, 20], hoodTip: [0],
      ...SPRAWL, club: [-90, 0, -180, 18, -12, 0]
    }, ears(4, 4)), 8),
    f(pose(leg('L', 10, -8, 30, 22, 18), leg('R', 6, -12, 40, -22, -18), {
      root: [90, 0, 32, 0, -8, 0], torso: [0, 0, 0], head: [-2, 0, 26], hoodTip: [4],
      ...SPRAWL, club: [-90, 0, -180, 18, -12, 0]
    }, ears(-6, 0)), 10)
  ]
}

// spawn: pops out of the ground with a flourish (6 + 6 + 6 + 15 ticks)
const spawn: Clip = {
  name: 'spawn', loop: false,
  frames: [
    f(pose(BASE, { root: [0, 0, 0, 0, 0, 0, 1.3, 1.3, 0.24] }), 6),
    f(pose(leg('L', 10, -10, 30, 10, 8), leg('R', 4, -8, 34, -10, -10), {
      root: [0, 0, 0, 0, 0, 0, 0.84, 0.84, 1.24], torso: [-6, 0, 0], head: [4, 0, 0], hoodTip: [40],
      armL: [150, 30, 0], foreL: [10], armR: [150, -20, 0], foreR: [10], club: [IN_LINE + 10, 0, 0]
    }, ears(-30, 0)), 6, { lift: 3 }),
    f(pose(BASE, { root: [0, 0, 0, 0, 0, 0, 1.1, 1.1, 0.88], torso: [-30, 0, 0], hoodTip: [-30] }, ears(26, 10)), 6),
    f(BASE, 15)
  ]
}

const rest: Clip = { name: 'rest', loop: false, frames: [f({}, 60)] }

export const GOBLIN_CLIPS: Clip[] = [idle, walk, attack, hurt, death, spawn, rest]
export const GOBLIN_T = { windup: 0, swing: 27, recover: 38, end: 71 }
