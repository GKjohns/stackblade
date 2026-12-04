// Endesga 32 — the one locked palette. Every pixel in the frame buffer is an index into it.
export const PAL_HEX = [
  'be4a2f', 'd77643', 'ead4aa', 'e4a672', 'b86f50', '733e39', '3e2731', 'a22633',
  'e43b44', 'f77622', 'feae34', 'fee761', '63c74d', '3e8948', '265c42', '193c3e',
  '124e89', '0099db', '2ce8f5', 'ffffff', 'c0cbdc', '8b9bb4', '5a6988', '3a4466',
  '262b44', '181425', 'ff0044', '68386c', 'b55088', 'f6757a', 'e8b796', 'c28569'
]

const C_ = {
  rust: 0, orange: 1, cream: 2, tan: 3, brownL: 4, brown: 5, brownD: 6, crimson: 7,
  red: 8, amber: 9, gold: 10, yellow: 11, greenL: 12, green: 13, greenD: 14, teal: 15,
  blue: 16, sky: 17, cyan: 18, white: 19, grey1: 20, grey2: 21, grey3: 22, grey4: 23,
  navy: 24, ink: 25, hot: 26, plum: 27, pink: 28, salmon: 29, skinL: 30, skin: 31
} as const
export const C: { readonly [K in keyof typeof C_]: number } = C_

export const TRANSPARENT = 255
export const OUTLINE = C.ink

export const PAL_RGB: [number, number, number][] = PAL_HEX.map(h => [
  parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)
])

// Hue-shifted one-step darker / lighter per colour (shadows drift cool/purple, lights drift warm).
export const DARKER = Uint8Array.from([
  7, 0, 3, 4, 5, 6, 25, 6, 7, 0, 9, 10, 13, 14, 15, 25,
  24, 16, 17, 20, 21, 22, 23, 24, 25, 25, 8, 24, 27, 28, 31, 4
])
export const LIGHTER = Uint8Array.from([
  1, 3, 19, 2, 3, 4, 5, 8, 29, 10, 11, 2, 11, 12, 13, 14,
  17, 18, 19, 19, 19, 20, 21, 22, 23, 24, 29, 28, 29, 30, 2, 30
])

// Forest-depth shade: one step darker but staying in-family (greens never turn orange).
export const SHADE = Uint8Array.from(DARKER)
SHADE[C.yellow] = C.greenL
SHADE[C.greenL] = C.green
SHADE[C.green] = C.greenD
SHADE[C.greenD] = C.teal
SHADE[C.teal] = C.ink
SHADE[C.cream] = C.grey1
SHADE[C.white] = C.grey1
SHADE[C.gold] = C.green
SHADE[C.red] = C.crimson
SHADE[C.ink] = C.ink

// Material ramps, dark → light. Index 0 of the material table is "empty".
export interface Material { ramp: number[], emissive?: boolean, bias?: number }

export const MAT = {
  empty: 0, leaf: 1, leafB: 2, bark: 3, rock: 4, moss: 5, pine: 6, slime: 7, slimeCore: 8,
  gobSkin: 9, gobCloth: 10, wood: 11, fur: 12, furD: 13, eye: 14, tunic: 15, cape: 16,
  skin: 17, hair: 18, blade: 19, hilt: 20, boot: 21, grass: 22, grassB: 23, berry: 24,
  stone: 25, mushroom: 26, stem: 27, eyeW: 28, belt: 29, petal: 30, petalB: 31, fang: 32, steel: 33, edge: 34, shine: 35, ruff: 36, birch: 37, leafY: 38,
  // hero rig
  hTunic: 39, hTunicD: 40, hTrim: 41, hPants: 42, hBoot: 43, hLeather: 44, hGold: 45, hSkin: 46, hHair: 47,
  hCape: 48, hCapeIn: 49, hSteel: 50, hBlade: 51, hInk: 52, hWhite: 53, smearW: 54, smearC: 55, smearS: 56, hBlush: 57, hBand: 58
} as const

export const MATERIALS: Material[] = []
MATERIALS[MAT.empty] = { ramp: [C.ink] }
MATERIALS[MAT.leaf] = { ramp: [C.teal, C.greenD, C.green, C.greenL, C.yellow], bias: -0.17 }
MATERIALS[MAT.leafB] = { ramp: [C.ink, C.teal, C.greenD, C.green, C.greenL], bias: 0.12 }
MATERIALS[MAT.pine] = { ramp: [C.ink, C.teal, C.greenD, C.green, C.greenL], bias: 0.02 }
MATERIALS[MAT.bark] = { ramp: [C.ink, C.brownD, C.brown, C.brownL], bias: 0.14 }
MATERIALS[MAT.rock] = { ramp: [C.navy, C.grey4, C.grey3, C.grey2, C.grey1], bias: 0.06 }
MATERIALS[MAT.stone] = { ramp: [C.navy, C.grey4, C.grey3, C.grey2, C.grey1] }
MATERIALS[MAT.moss] = { ramp: [C.teal, C.greenD, C.green, C.greenL] }
MATERIALS[MAT.slime] = { ramp: [C.navy, C.blue, C.sky, C.cyan], bias: 0.02 }
MATERIALS[MAT.slimeCore] = { ramp: [C.crimson, C.plum, C.pink] }
MATERIALS[MAT.gobSkin] = { ramp: [C.brown, C.rust, C.orange, C.tan], bias: 0.12 }
MATERIALS[MAT.gobCloth] = { ramp: [C.ink, C.plum, C.plum, C.pink], bias: 0.06 }
MATERIALS[MAT.wood] = { ramp: [C.brownD, C.brown, C.brownL, C.skin] }
MATERIALS[MAT.fur] = { ramp: [C.ink, C.navy, C.grey4, C.grey3], bias: 0.04 }
MATERIALS[MAT.furD] = { ramp: [C.ink, C.ink, C.navy, C.grey4] }
MATERIALS[MAT.eye] = { ramp: [C.yellow], emissive: true }
MATERIALS[MAT.eyeW] = { ramp: [C.ink], emissive: true }
MATERIALS[MAT.tunic] = { ramp: [C.navy, C.blue, C.sky, C.cyan] }
MATERIALS[MAT.cape] = { ramp: [C.brownD, C.crimson, C.red, C.salmon] }
MATERIALS[MAT.skin] = { ramp: [C.brown, C.skin, C.skinL, C.cream] }
MATERIALS[MAT.hair] = { ramp: [C.brown, C.amber, C.gold, C.yellow] }
MATERIALS[MAT.blade] = { ramp: [C.grey3, C.grey2, C.grey1, C.white] }
MATERIALS[MAT.hilt] = { ramp: [C.brown, C.amber, C.gold, C.yellow] }
MATERIALS[MAT.boot] = { ramp: [C.ink, C.brownD, C.brown, C.brownL] }
MATERIALS[MAT.belt] = { ramp: [C.brownD, C.brown, C.brownL, C.tan] }
MATERIALS[MAT.grass] = { ramp: [C.teal, C.greenD, C.green, C.greenL] }
MATERIALS[MAT.grassB] = { ramp: [C.greenD, C.green, C.greenL, C.greenL] }
MATERIALS[MAT.berry] = { ramp: [C.plum, C.crimson, C.red, C.salmon] }
MATERIALS[MAT.mushroom] = { ramp: [C.brownD, C.brown, C.brownL, C.tan] }
MATERIALS[MAT.stem] = { ramp: [C.tan, C.skinL, C.cream, C.white] }
MATERIALS[MAT.petal] = { ramp: [C.gold, C.yellow, C.yellow, C.white] }
MATERIALS[MAT.petalB] = { ramp: [C.plum, C.pink, C.salmon, C.skinL] }
MATERIALS[MAT.fang] = { ramp: [C.grey1, C.white], emissive: true }
MATERIALS[MAT.steel] = { ramp: [C.grey4, C.grey3, C.grey2, C.grey1, C.white], bias: 0.1 }
MATERIALS[MAT.edge] = { ramp: [C.white], emissive: true }
MATERIALS[MAT.shine] = { ramp: [C.white], emissive: true }
MATERIALS[MAT.birch] = { ramp: [C.grey3, C.grey1, C.cream, C.white], bias: 0.05 }
MATERIALS[MAT.leafY] = { ramp: [C.greenD, C.green, C.greenL, C.yellow], bias: -0.04 }
// Hero rig ramps: every ramp hue-shifts (shadows drift toward navy/plum, lights toward cream/yellow).
MATERIALS[MAT.hTunic] = { ramp: [C.blue, C.blue, C.sky, C.cyan], bias: 0.1 }
MATERIALS[MAT.hTunicD] = { ramp: [C.navy, C.grey4, C.blue, C.sky], bias: 0.06 }
MATERIALS[MAT.hTrim] = { ramp: [C.grey1, C.cream, C.white, C.white], bias: 0.14 }
MATERIALS[MAT.hPants] = { ramp: [C.grey3, C.grey2, C.grey1, C.white], bias: 0.1 }
MATERIALS[MAT.hBoot] = { ramp: [C.brown, C.brownL, C.skin, C.tan], bias: 0.08 }
MATERIALS[MAT.hLeather] = { ramp: [C.brown, C.rust, C.orange, C.tan], bias: 0.1 }
MATERIALS[MAT.hGold] = { ramp: [C.amber, C.gold, C.yellow, C.white], bias: 0.16 }
MATERIALS[MAT.hSkin] = { ramp: [C.skin, C.skinL, C.skinL, C.cream], bias: 0.3 }
MATERIALS[MAT.hHair] = { ramp: [C.rust, C.amber, C.gold, C.gold, C.yellow], bias: 0.12 }
MATERIALS[MAT.hCape] = { ramp: [C.crimson, C.red, C.red, C.red], bias: -0.08 }
MATERIALS[MAT.hCapeIn] = { ramp: [C.brownD, C.plum, C.crimson], bias: 0.1 }
MATERIALS[MAT.hSteel] = { ramp: [C.grey3, C.grey2, C.grey1, C.white, C.white], bias: 0.12 }
MATERIALS[MAT.hBlade] = { ramp: [C.grey2, C.grey1, C.grey1, C.white], bias: 0.2 }
MATERIALS[MAT.hInk] = { ramp: [C.ink], emissive: true }
MATERIALS[MAT.hWhite] = { ramp: [C.white], emissive: true }
MATERIALS[MAT.smearW] = { ramp: [C.white], emissive: true }
MATERIALS[MAT.smearC] = { ramp: [C.cyan], emissive: true }
MATERIALS[MAT.smearS] = { ramp: [C.sky], emissive: true }
MATERIALS[MAT.hBlush] = { ramp: [C.salmon, C.salmon, C.skinL], bias: 0.2 }
MATERIALS[MAT.hBand] = { ramp: [C.red, C.red, C.salmon, C.skinL], bias: 0.16 }
MATERIALS[MAT.ruff] = { ramp: [C.tan, C.skinL, C.cream, C.white], bias: 0.05 }

// Gentle colour grade: lift shadows toward teal/plum, warm the highlights a touch.
export function gradedPalette(): Uint8ClampedArray {
  const out = new Uint8ClampedArray(32 * 3)
  PAL_RGB.forEach(([r, g, b], i) => {
    const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    const Y = l * 255
    // pull saturation in ~8% (12% on the brightest greens/yellows, which read acid)
    const ds = i === C.greenL || i === C.yellow || i === C.cyan ? 0.14 : 0.08
    r += (Y - r) * ds
    g += (Y - g) * ds
    b += (Y - b) * ds
    const sh = (1 - l) * (1 - l)
    const hi = l * l
    out[i * 3] = r * 0.96 + sh * 6 + hi * 12
    out[i * 3 + 1] = g * 0.97 + sh * 5 + hi * 6
    out[i * 3 + 2] = b * 0.95 + sh * 18 - hi * 8
  })
  return out
}
