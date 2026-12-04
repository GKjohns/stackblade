// Materials for the enemy rigs and the native-scale forest props. They live in the upper half
// of the material table (ids 128+) so they never collide with ids handed out in palette.ts.
import { C, MATERIALS } from './palette'

export const EM = {
  // slime
  slime: 128, slimeD: 129, slimeL: 130, ink: 131, white: 132, blush: 133, mouth: 134,
  // goblin
  gSkin: 140, gSkinD: 141, gSkinL: 142, gHood: 143, gHoodD: 144, gLeather: 145, gBone: 146, gWood: 147, gWoodD: 148,
  gEye: 149, gIron: 150, gRag: 151,
  // wolf
  wFur: 160, wFurD: 161, wRuff: 162, wEye: 163, wEar: 164, wPaw: 165,
  // warm club smear
  smW: 170, smC: 171, smT: 172,
  // forest props
  leaf: 190, leafD: 191, leafY: 192, pine: 193, pineD: 194, bark: 195, barkD: 196, birch: 197, birchD: 198,
  bush: 199, berry: 200, bloom: 201, rock: 202, rockD: 203, moss: 204, lichen: 205, wood: 206, woodD: 207,
  cap: 208, capP: 209, stem: 210, spot: 211, fern: 212, fernL: 213,
  // dressing props (props/dressing.ts) and the stepping-stone top
  reed: 214, reedL: 215, cattail: 216, lily: 217, hedge: 218, hedgeTop: 219, menhir: 220, menhirD: 221, ash: 222, char: 223,
  ember: 224, canvas: 225, petalW: 226, petalC: 227, slab: 228, blanket: 229
} as const

const M = MATERIALS
// Everything facing the camera is in shade (the sun is NW), so the darkest step of every ramp is
// a readable shadow colour, never ink.
M[EM.slime] = { ramp: [C.blue, C.sky, C.sky, C.sky, C.cyan], bias: 0.1 }
M[EM.slimeD] = { ramp: [C.blue, C.blue, C.blue, C.sky], bias: 0.06 }
M[EM.slimeL] = { ramp: [C.sky, C.cyan, C.cyan, C.white], bias: 0.12 }
M[EM.ink] = { ramp: [C.ink], emissive: true }
M[EM.white] = { ramp: [C.white], emissive: true }
M[EM.blush] = { ramp: [C.pink], emissive: true }
M[EM.mouth] = { ramp: [C.crimson], emissive: true }

M[EM.gSkin] = { ramp: [C.rust, C.orange, C.orange, C.tan], bias: 0.14 }
M[EM.gSkinD] = { ramp: [C.brown, C.rust, C.rust, C.orange], bias: 0.08 }
M[EM.gSkinL] = { ramp: [C.orange, C.tan, C.tan, C.skinL], bias: 0.14 }
M[EM.gHood] = { ramp: [C.plum, C.plum, C.pink, C.pink], bias: 0.1 }
M[EM.gHoodD] = { ramp: [C.grey4, C.plum, C.plum, C.pink], bias: 0.02 }
M[EM.gLeather] = { ramp: [C.brownD, C.brownD, C.brown, C.brownL], bias: 0.1 }
M[EM.gBone] = { ramp: [C.grey1, C.cream, C.white, C.white], bias: 0.16 }
M[EM.gWood] = { ramp: [C.skin, C.tan, C.skinL, C.cream], bias: 0.1 }
M[EM.gWoodD] = { ramp: [C.brown, C.brownL, C.skin, C.tan], bias: 0.08 }
M[EM.gEye] = { ramp: [C.yellow], emissive: true }
M[EM.gIron] = { ramp: [C.grey4, C.grey3, C.grey2, C.grey1], bias: 0.1 }
M[EM.gRag] = { ramp: [C.grey3, C.grey1, C.cream, C.cream], bias: 0.1 }

M[EM.wFur] = { ramp: [C.grey4, C.grey3, C.grey2, C.grey2], bias: 0.14 }
M[EM.wFurD] = { ramp: [C.navy, C.grey4, C.grey4, C.grey3], bias: 0.06 }
M[EM.wRuff] = { ramp: [C.grey1, C.cream, C.cream, C.white], bias: 0.14 }
M[EM.wEye] = { ramp: [C.gold], emissive: true }
M[EM.wEar] = { ramp: [C.salmon, C.salmon, C.skinL], bias: 0.1 }
M[EM.wPaw] = { ramp: [C.grey2, C.grey1, C.cream, C.white], bias: 0.1 }

M[EM.smW] = { ramp: [C.white], emissive: true }
M[EM.smC] = { ramp: [C.cream], emissive: true }
M[EM.smT] = { ramp: [C.tan], emissive: true }

M[EM.leaf] = { ramp: [C.teal, C.greenD, C.green, C.greenL, C.yellow], bias: -0.1 }
M[EM.leafD] = { ramp: [C.ink, C.teal, C.greenD, C.green, C.greenL], bias: 0.02 }
M[EM.leafY] = { ramp: [C.greenD, C.green, C.greenL, C.greenL, C.yellow], bias: -0.04 }
M[EM.pine] = { ramp: [C.ink, C.teal, C.greenD, C.green, C.greenL], bias: 0.04 }
M[EM.pineD] = { ramp: [C.ink, C.teal, C.teal, C.greenD], bias: 0.02 }
M[EM.bark] = { ramp: [C.brownD, C.brown, C.brown, C.brownL], bias: 0.14 }
M[EM.barkD] = { ramp: [C.ink, C.brownD, C.brownD, C.brown], bias: 0.1 }
M[EM.birch] = { ramp: [C.grey2, C.grey1, C.cream, C.white], bias: 0.08 }
M[EM.birchD] = { ramp: [C.navy, C.grey4, C.grey3], bias: 0.1 }
M[EM.bush] = { ramp: [C.teal, C.greenD, C.green, C.greenL], bias: 0.1 }
M[EM.berry] = { ramp: [C.crimson, C.red, C.red, C.salmon], bias: 0.1 }
M[EM.bloom] = { ramp: [C.grey1, C.cream, C.white, C.white], bias: 0.2 }
M[EM.rock] = { ramp: [C.grey4, C.grey3, C.grey2, C.grey1], bias: 0.08 }
M[EM.rockD] = { ramp: [C.navy, C.grey4, C.grey3, C.grey2], bias: 0.04 }
M[EM.moss] = { ramp: [C.greenD, C.green, C.greenL, C.greenL], bias: 0.04 }
M[EM.lichen] = { ramp: [C.grey2, C.grey1, C.cream], bias: 0.1 }
M[EM.wood] = { ramp: [C.brownL, C.skin, C.tan, C.cream], bias: 0.1 }
M[EM.woodD] = { ramp: [C.brown, C.brownL, C.skin, C.tan], bias: 0.06 }
M[EM.cap] = { ramp: [C.brown, C.brownL, C.skin, C.tan], bias: 0.1 }
M[EM.capP] = { ramp: [C.plum, C.pink, C.pink, C.salmon], bias: 0.1 }
M[EM.stem] = { ramp: [C.tan, C.skinL, C.cream, C.white], bias: 0.1 }
M[EM.spot] = { ramp: [C.cream], emissive: true }
M[EM.fern] = { ramp: [C.teal, C.greenD, C.green, C.greenL], bias: 0.12 }
M[EM.fernL] = { ramp: [C.greenD, C.green, C.greenL, C.yellow], bias: 0.1 }

M[EM.reed] = { ramp: [C.greenD, C.green, C.green, C.greenL], bias: 0.1 }
M[EM.reedL] = { ramp: [C.green, C.green, C.greenL, C.greenL], bias: 0.08 }
M[EM.cattail] = { ramp: [C.brownD, C.brownD, C.brown, C.brown], bias: 0.1 }
M[EM.lily] = { ramp: [C.greenD, C.green, C.greenL, C.greenL], bias: 0.16 }
// clipped hedge: flatter and a step bluer than the bush, so a hedge never reads as wild growth
M[EM.hedge] = { ramp: [C.teal, C.greenD, C.green, C.green], bias: 0.12 }
M[EM.hedgeTop] = { ramp: [C.greenD, C.green, C.green, C.greenL], bias: 0.06 }
// worked stone: paler and warmer than the boulders
M[EM.menhir] = { ramp: [C.grey3, C.grey2, C.grey1, C.cream], bias: 0.08 }
M[EM.menhirD] = { ramp: [C.grey4, C.grey3, C.grey3, C.grey2], bias: 0.04 }
M[EM.ash] = { ramp: [C.grey4, C.grey3, C.grey2, C.grey2], bias: 0.14 }
M[EM.char] = { ramp: [C.ink, C.ink, C.brownD, C.grey4], bias: 0.02 }
M[EM.ember] = { ramp: [C.orange], emissive: true }
M[EM.canvas] = { ramp: [C.skin, C.tan, C.skinL, C.cream], bias: 0.1 }
M[EM.blanket] = { ramp: [C.navy, C.blue, C.blue, C.sky], bias: 0.1 }
M[EM.petalW] = { ramp: [C.grey1, C.white, C.white, C.white], bias: 0.2 }
M[EM.petalC] = { ramp: [C.gold], emissive: true }
M[EM.slab] = { ramp: [C.grey2, C.grey1, C.grey1, C.cream], bias: 0.08 }
