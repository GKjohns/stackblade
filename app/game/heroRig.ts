// The hero's rig: 18 parts authored in one 48x64x64 rest space (body footprint ~28x28 around
// x,y = 23.5; +y is his front, +x his right / sword hand). ~56 slices tall to the hair tips.
//
// Design: a young wandering blade — swept-back gold spikes under a crimson headband whose two
// long tails stream behind him, a crimson cape with a gold hem, navy-to-cyan tunic cinched by
// a belt, steel pauldrons, leather bracers, pale trousers in cuffed boots, and a broad
// gold-hilted sword with a white ridge.
import { MAT } from './palette'
import { Rig, type Blade, type PartSpec, type RigDef } from './rig'
import type { VoxelBuilder } from './voxel'

export const C = 23.5
export const LEG = 3 // leg centre offset from C
export const ARM = 7.5 // shoulder offset from C
const HIP_Z = 18, KNEE_Z = 11, ANKLE_Z = 2.5
const SHOULDER_Z = 32, ELBOW_Z = 25.5
export const HAND_Z = 18

function thigh(side: number) {
  return (b: VoxelBuilder) => {
    const x = C + side * LEG
    b.capsule(x, C, HIP_Z, x, C, KNEE_Z, 2.25, 2.2, MAT.hPants)
  }
}
function shin(side: number) {
  return (b: VoxelBuilder) => {
    const x = C + side * LEG
    b.capsule(x, C, KNEE_Z, x, C, 3, 2.2, 2.25, (_x, _y, z) => z >= 9 ? MAT.hPants : MAT.hBoot)
    // turned-down cuff
    b.capsule(x, C, 8, x, C, 7, 2.9, 2.9, (_x, _y, z) => z === 8 || z === 7 ? MAT.hTrim : 0)
  }
}
function foot(side: number) {
  return (b: VoxelBuilder) => {
    const x = C + side * LEG
    b.box(x - 1.5, 21, 0, x + 1.5, 26, 1, MAT.hBoot)
    b.box(x - 0.5, 27, 0, x + 0.5, 27, 1, MAT.hBoot) // rounded toe
    b.box(x - 1.5, 21, 2, x + 1.5, 24, 2, MAT.hBoot)
    b.box(x - 1.5, 21, 0, x + 1.5, 27, 0, MAT.hLeather) // sole
    b.box(x - 1.5, 27, 0, x - 1.5, 27, 0, 0)
    b.box(x + 1.5, 27, 0, x + 1.5, 27, 0, 0)
  }
}
function upperArm(side: number) {
  return (b: VoxelBuilder) => {
    const x = C + side * ARM
    b.capsule(x, C, SHOULDER_Z, x, C, ELBOW_Z, 1.9, 1.75, (_x, _y, z) => z <= 26 ? MAT.hTunic : MAT.hTrim)
  }
}
function foreArm(side: number) {
  return (b: VoxelBuilder) => {
    const x = C + side * ARM
    b.capsule(x, C, ELBOW_Z, x, C, 20, 1.75, 1.9, (_x, _y, z) => z === 21 ? MAT.hGold : z >= 25 ? MAT.hTrim : MAT.hLeather)
    b.ellipsoid(x, C, HAND_Z, 2.2, 2.2, 2.1, MAT.hSkin)
  }
}

// Fresh part list (heroGear.ts wraps / swaps builds per loadout).
export function baseHeroParts(): PartSpec[] {
  return [
    {
      name: 'root', parent: null, pivot: [C, C, 19],
      build(b) {
        // tunic skirt flaring below the belt, cream hem
        for (let z = 16; z <= 21; z++) {
          const rx = 6.7 - (z - 16) * 0.1, ry = 4.8 - (z - 16) * 0.08
          for (let y = 14; y <= 33; y++) for (let x = 12; x <= 35; x++) {
            const dx = (x - C) / rx, dy = (y - C) / ry
            if (dx * dx + dy * dy <= 1) b.set(x, y, z, z === 16 ? MAT.hTrim : MAT.hTunic)
          }
        }
        // belt + buckle
        for (let z = 21; z <= 22; z++) for (let y = 14; y <= 33; y++) for (let x = 12; x <= 35; x++) {
          const dx = (x - C) / 6.4, dy = (y - C) / 4.6
          if (dx * dx + dy * dy <= 1) b.set(x, y, z, MAT.hLeather)
        }
        for (const x of [23, 24]) for (const z of [21, 22]) b.paintFront(x, z, MAT.hGold)
        // hip pouch (left) and a short scabbard angled back off the left hip
        b.ellipsoid(16.6, 25, 18.5, 1.7, 2.1, 2, MAT.hLeather)
        b.capsule(17, 22, 20, 15, 15, 14.5, 1.25, 1.1, (_x, y) => y <= 15 ? MAT.hGold : MAT.hBoot)
      }
    },
    { name: 'thighL', parent: 'root', pivot: [C - LEG, C, HIP_Z], build: thigh(-1) },
    { name: 'shinL', parent: 'thighL', pivot: [C - LEG, C, KNEE_Z], build: shin(-1) },
    { name: 'footL', parent: 'shinL', pivot: [C - LEG, C, ANKLE_Z], build: foot(-1) },
    { name: 'thighR', parent: 'root', pivot: [C + LEG, C, HIP_Z], build: thigh(1) },
    { name: 'shinR', parent: 'thighR', pivot: [C + LEG, C, KNEE_Z], build: shin(1) },
    { name: 'footR', parent: 'shinR', pivot: [C + LEG, C, ANKLE_Z], build: foot(1) },
    {
      name: 'torso', parent: 'root', pivot: [C, C, 22],
      build(b) {
        b.ellipsoid(C, C, 29, 6.2, 4.4, 9.5, (_x, y, z) => {
          if (z < 22 || z > 35) return 0
          // the cape's mantle wraps the shoulders and the upper back
          if (z >= 34 || (z >= 31 && y <= 21)) return MAT.hCape
          return MAT.hTunic
        })
        b.cylinder(C, C, 35, 37, 2.3, MAT.hSkin) // neck
        // cream collar V with a gold clasp
        for (const [x, z] of [[21, 33], [22, 32], [23, 31], [24, 31], [25, 32], [26, 33]] as [number, number][]) b.paintFront(x, z, MAT.hTrim)
        for (const x of [23, 24]) b.paintFront(x, 33, MAT.hGold)
        // steel pauldrons with a gold rim
        for (const s of [-1, 1]) {
          b.ellipsoid(C + s * 7.7, C, 33.2, 3.4, 3.6, 2.6, (_x, _y, z) => z <= 31 ? MAT.hGold : MAT.hSteel)
        }
      }
    },
    {
      name: 'cape1', parent: 'torso', pivot: [C, 19.5, 34],
      build(b) {
        for (let z = 22; z <= 34; z++) {
          const hw = 6.6 + (34 - z) * 0.13
          for (let x = Math.ceil(C - hw); x <= Math.floor(C + hw); x++) {
            const wrap = Math.round(Math.pow(Math.abs(x - C) / hw, 2) * 2.2)
            b.set(x, 18 + wrap, z, MAT.hCape)
            b.set(x, 19 + wrap, z, MAT.hCape)
          }
        }
      }
    },
    {
      name: 'cape2', parent: 'cape1', pivot: [C, 18.5, 22],
      build(b) {
        for (let z = 7; z <= 22; z++) {
          const hw = 8.2 + (22 - z) * 0.11
          for (let x = Math.ceil(C - hw); x <= Math.floor(C + hw); x++) {
            // ragged hem: every third pair of columns hangs lower
            if (z <= 8 && (Math.floor((x + 1) / 2) % 3 === 0)) continue
            if (z === 7 && (Math.floor((x + 1) / 2) % 3 === 1)) continue
            const wrap = Math.round(Math.pow(Math.abs(x - C) / hw, 2) * 2.2)
            const m = z === 10 || z === 11 ? MAT.hGold : MAT.hCape
            b.set(x, 18 + wrap, z, m)
            b.set(x, 19 + wrap, z, MAT.hCape)
          }
        }
      }
    },
    {
      name: 'head', parent: 'torso', pivot: [C, C, 36],
      build(b) {
        const hx = C, hy = 24, hz = 43.5
        // skull: round on top, fuller through the jaw so the face keeps its width
        b.ellipsoid(hx, hy, hz, 7.2, 6.6, 7.2, (_x, _y, z) => z >= hz ? MAT.hSkin : 0)
        b.ellipsoid(hx, hy, hz, 7.2, 6.6, 9.5, (_x, _y, z) => z < hz && z >= 37 ? MAT.hSkin : 0)
        // hair: a slightly larger shell over the top, back and sides
        b.ellipsoid(hx, hy - 0.6, hz + 1.2, 8, 7.3, 7, (x, y, z) => {
          const side = Math.abs(x - hx) > 5.6 && y <= 26 && z >= 41
          if (b.get(x, y, z)) return z >= 48 || y <= 22 || side ? MAT.hHair : 0
          return z >= 48 || y <= 22 ? MAT.hHair : 0
        })
        // headband all the way round, knotted at the back
        for (let z = 46; z <= 47; z++) for (let y = 10; y <= 34; y++) for (let x = 12; x <= 35; x++) if (b.get(x, y, z)) b.set(x, y, z, MAT.hBand)
        b.box(22, 15, 45, 25, 16, 47, MAT.hBand)
        // bangs over the band: a centre forelock and two side locks
        for (const [x, z] of [[22, 45], [23, 45], [24, 45], [23, 44], [18, 45], [19, 45], [28, 45], [29, 45], [29, 44], [18, 44],
          [22, 46], [23, 46], [24, 46], [25, 46], [19, 46], [28, 46], [22, 47], [23, 47], [27, 47]] as [number, number][]) b.paintFront(x, z, MAT.hHair)
        // swept-back spikes (thick at the root, never thinner than 2 px)
        const spike = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r = 2.1) =>
          b.capsule(x0, y0, z0, x1, y1, z1, r, 1.0, MAT.hHair)
        spike(hx + 0.5, 23, 50, hx + 1.5, 15.5, 56.5, 2.4)
        spike(hx - 4, 22.5, 49, hx - 8.5, 17, 53.5, 2.2)
        spike(hx + 4.5, 22, 49, hx + 7.5, 15, 51.5)
        spike(hx - 3, 19, 46, hx - 5.5, 12.5, 47.5)
        spike(hx + 3, 19, 46, hx + 5.5, 12.5, 47.5)
        spike(hx + 1, 28, 50, hx + 2.5, 31.5, 49.5, 1.7) // forelock tuft
        // eyes: 2 wide x 3 tall, ink with a white catch-light
        for (const ex of [20, 26]) {
          for (let z = 40; z <= 42; z++) for (const x of [ex, ex + 1]) b.paintFront(x, z, MAT.hInk)
          b.paintFront(ex === 20 ? ex : ex + 1, 42, MAT.hWhite)
        }
        for (const x of [18, 29]) b.paintFront(x, 39, MAT.hBlush)
        b.speckle(MAT.hHair, 5, 0.1)
      }
    },
    {
      name: 'tailA', parent: 'head', pivot: [C, 16, 46],
      build(b) {
        for (let k = 0; k <= 6; k++) {
          const y = Math.round(15 - k * 0.34), z = 45 - k
          b.box(21, y - 1, z, 22, y, z, MAT.hBand)
          b.box(25, y - 1, z, 26, y, z, MAT.hBand)
        }
      }
    },
    {
      name: 'tailB', parent: 'tailA', pivot: [C, 12.5, 39],
      build(b) {
        for (let k = 0; k <= 7; k++) {
          const y = Math.round(13 - k * 0.2), z = 38 - k
          b.box(21, y - 1, z, 22, y, z, MAT.hBand)
          if (k <= 5) b.box(25, y - 1, z, 26, y, z, MAT.hBand)
        }
      }
    },
    { name: 'armL', parent: 'torso', pivot: [C - ARM, C, SHOULDER_Z], build: upperArm(-1) },
    { name: 'foreL', parent: 'armL', pivot: [C - ARM, C, ELBOW_Z], build: foreArm(-1) },
    { name: 'armR', parent: 'torso', pivot: [C + ARM, C, SHOULDER_Z], build: upperArm(1) },
    { name: 'foreR', parent: 'armR', pivot: [C + ARM, C, ELBOW_Z], build: foreArm(1) },
    {
      name: 'sword', parent: 'foreR', pivot: [C + ARM, C, HAND_Z],
      build(b) {
        const x = C + ARM // 31
        b.box(x - 1, 19, 17, x + 1, 20, 18, MAT.hGold) // pommel
        b.box(x, 21, 17, x, 26, 18, MAT.hLeather) // grip (inside the fist)
        b.box(x - 4, 27, 17, x + 4, 28, 18, MAT.hGold) // crossguard
        b.box(x - 4, 29, 17, x - 4, 29, 18, MAT.hGold)
        b.box(x + 4, 29, 17, x + 4, 29, 18, MAT.hGold)
        b.box(x - 1, 29, 17, x + 1, 50, 18, MAT.hBlade)
        b.box(x, 30, 17, x, 49, 18, MAT.hWhite) // ridge
        b.box(x, 51, 17, x, 52, 18, MAT.hBlade) // point
        b.box(x, 28, 17, x, 29, 18, MAT.hCape) // ricasso gem
      }
    }
  ]
}

export const HERO_BLADE: Blade = { part: 'sword', a: [C + ARM, 29, 17.5], b: [C + ARM, 52, 17.5] }

export const HERO_RIG_DEF: RigDef = {
  name: 'hero',
  grid: [48, 64, 64],
  center: [C, C],
  parts: baseHeroParts(),
  draw: ['cape2', 'cape1', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'root', 'torso', 'tailB', 'tailA', 'head',
    'armL', 'foreL', 'armR', 'foreR', 'sword'],
  // overlap / follow-through: cloth trails the body
  lag: { cape1: 1, cape2: 2, tailA: 1, tailB: 2 },
  float: ['sword', 'cape1', 'cape2', 'tailA', 'tailB']
}

export function makeHeroRig() {
  return new Rig(HERO_RIG_DEF)
}
