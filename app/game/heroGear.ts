// Legendary weapons + gear as voxels. Weapons are drawn against an abstract (along, across,
// thick) frame so the same form serves the rig (lying along the hand's +y) and the shrine item
// (standing upright). Gear pieces wrap the hero's base part builders, so they pose, cast shadows
// and rotate with him for free. One Rig per loadout (weapon x worn-gear mask).
import { GearBit, loadoutKey, WEAPONS } from './gear'
import { GM } from './gearMats'
import { ARM, baseHeroParts, C, HERO_RIG_DEF, LEG } from './heroRig'
import { gradedPalette, MAT, TRANSPARENT } from './palette'
import { bakeRigSprite, type Blade, type PartSpec, type RigDef } from './rig'
import { hash2 } from './rng'
import type { Sprite } from './stack'
import { finalize, VoxelBuilder, type VoxelModel } from './voxel'

type Put = (al: number, ac: number, th: number, m: number) => void
interface WeaponForm { draw: (put: Put) => void, a: number, b: number, lo: number, hi: number }

const row = (put: Put, al: number, ac0: number, ac1: number, m: number) => {
  for (let ac = ac0; ac <= ac1; ac++) for (const th of [0, 1]) put(al, ac, th, m)
}

// ---- 0: the starter sword (same voxels as heroRig's `sword` part)
const wayfarer: WeaponForm = {
  a: 6, b: 29, lo: -4, hi: 29,
  draw(put) {
    for (const al of [-4, -3]) row(put, al, -1, 1, MAT.hGold)
    for (let al = -2; al <= 3; al++) row(put, al, 0, 0, MAT.hLeather)
    for (const al of [4, 5]) row(put, al, -4, 4, MAT.hGold)
    row(put, 6, -4, -4, MAT.hGold)
    row(put, 6, 4, 4, MAT.hGold)
    for (let al = 6; al <= 27; al++) row(put, al, -1, 1, MAT.hBlade)
    for (let al = 7; al <= 26; al++) row(put, al, 0, 0, MAT.hWhite)
    for (const al of [28, 29]) row(put, al, 0, 0, MAT.hBlade)
    for (const al of [5, 6]) row(put, al, 0, 0, MAT.hCape)
  }
}

// ---- 1: Rootbreaker — a greatsword grown, not forged: pale heartwood, a vein of living amber,
// a crossguard of curling roots that still puts out leaves.
const rootbreaker: WeaponForm = {
  a: 8, b: 43, lo: -8, hi: 43,
  draw(put) {
    row(put, -8, 0, 0, GM.amberCore)
    for (const al of [-7, -6]) row(put, al, -1, 1, GM.gold)
    for (let al = -5; al <= 4; al++) row(put, al, 0, 0, al === -5 || al === 4 ? GM.gold : al % 3 === 0 ? GM.rootBark : MAT.hLeather)
    // root crossguard, curling forward at the tips
    for (const al of [5, 6, 7]) row(put, al, al === 7 ? -4 : -6, al === 7 ? 4 : 6, GM.rootBark)
    for (const s of [-1, 1]) {
      row(put, 8, 5 * s, 5 * s, GM.rootBark)
      row(put, 8, 6 * s, 6 * s, GM.rootBark)
      row(put, 9, 6 * s, 6 * s, GM.rootBark)
      row(put, 10, 6 * s, 6 * s, GM.leafGlow)
      row(put, 9, 7 * s, 7 * s, GM.leafGlow)
    }
    for (let al = 8; al <= 43; al++) {
      const hw = al >= 43 ? 0 : al >= 42 ? 1 : al >= 40 ? 2 : al >= 37 ? 3 : al >= 28 ? 4 : 3
      for (let ac = -hw; ac <= hw; ac++) {
        const edge = Math.abs(ac) === hw && hw > 0
        const vein = ac === 0 && al >= 10 && al <= 40 && al % 8 !== 3
        const branch = Math.abs(ac) === 1 && al % 8 === 6 && hw >= 3 && al < 38
        // dark bark flats, a hard resin edge, the living vein down the middle
        const m = vein || branch ? GM.amberCore : edge ? GM.gold : Math.abs(ac) === hw - 1 && hw >= 3 ? GM.heartwood : GM.rootBark
        for (const th of [0, 1]) put(al, ac, th, m)
        if (Math.abs(ac) < hw - 1) put(al, ac, 2, vein ? GM.amberCore : GM.rootBark)
      }
    }
    // a sprig that never stopped growing
    row(put, 12, 3, 3, GM.leafGlow)
    row(put, 13, 3, 4, GM.leafGlow)
  }
}

// ---- 2: Moonthorn — a spirit spear: dusk-violet shaft, silver bands, a crescent cradle and a
// long thorn of moon-steel.
const moonthorn: WeaponForm = {
  a: 12, b: 46, lo: -19, hi: 46,
  draw(put) {
    row(put, -19, 0, 0, GM.moonGlow)
    row(put, -18, -1, 1, GM.moonGlow)
    row(put, -17, 0, 0, MAT.hWhite)
    for (let al = -16; al <= 29; al++) {
      const band = al === -10 || al === 8 || al === 20 || al === 27
      row(put, al, 0, 0, band ? GM.moonSteel : al >= -3 && al <= 3 ? MAT.hLeather : GM.moonShaft)
      if (al > 3 || al < -3) put(al, 0, 2, band ? GM.moonSteel : GM.moonShaft)
    }
    // crescent cradle, horns forward
    for (let ac = -5; ac <= 5; ac++) {
      const t = ac / 5
      const al = 28 + Math.round(t * t * 6)
      const tip = Math.abs(ac) === 5
      row(put, al, ac, ac, tip ? MAT.hWhite : GM.moonGlow)
      row(put, al - 1, ac, ac, GM.moonGlow)
      if (Math.abs(ac) >= 4) row(put, al + 1, ac, ac, tip ? MAT.hWhite : GM.moonGlow)
    }
    for (let al = 30; al <= 46; al++) {
      const hw = al >= 44 ? 0 : al >= 40 ? 1 : al >= 34 ? 2 : 1
      for (let ac = -hw; ac <= hw; ac++) row(put, al, ac, ac, ac === 0 && al < 44 ? MAT.hWhite : GM.moonSteel)
    }
  }
}

// ---- 3: Cinderwake — a swept blade of banked iron with a live ember edge.
const cinderwake: WeaponForm = {
  a: 6, b: 35, lo: -5, hi: 35,
  draw(put) {
    row(put, -5, 0, 0, GM.emberCore)
    for (const al of [-4, -3]) row(put, al, -1, 1, GM.cinderIron)
    for (let al = -2; al <= 3; al++) row(put, al, 0, 0, al % 2 ? MAT.hLeather : GM.cinderIron)
    for (const al of [4, 5]) row(put, al, -3, 4, GM.cinderIron)
    row(put, 6, 4, 5, GM.cinderIron)
    row(put, 7, 5, 5, GM.cinderIron)
    row(put, 3, -3, -3, GM.cinderIron)
    for (const al of [4, 5]) row(put, al, 0, 0, GM.emberHot)
    for (let al = 6; al <= 35; al++) {
      const k = (al - 6) / 29
      const c = Math.round(k * k * 4) // the blade sweeps toward the cutting edge
      const lo = c - 1, hi = al >= 35 ? c : al >= 33 ? c + 1 : al >= 22 ? c + 2 : c + 1
      for (let ac = lo; ac <= hi; ac++) {
        // banked iron spine, a seam of red heat, a clean live edge
        const m = ac === hi ? GM.emberHot : ac === hi - 1 ? (hi - lo >= 2 ? GM.emberEdge : GM.emberHot) : ac === lo ? GM.cinderIron : GM.emberCore
        for (const th of [0, 1]) put(al, ac, th, m)
      }
    }
  }
}

const FORMS = [wayfarer, rootbreaker, moonthorn, cinderwake]
const HX = C + ARM // the sword hand

function weaponPart(w: number): PartSpec['build'] {
  return b => FORMS[w]!.draw((al, ac, th, m) => b.set(HX + ac, 23 + al, 17 + th, m))
}

export function weaponBlade(w: number): Blade {
  const f = FORMS[w]!
  return { part: 'sword', a: [HX, 23 + f.a, 17.5], b: [HX, 23 + f.b, 17.5], mats: WEAPONS[w]!.smear }
}

// ------------------------------------------------------------------ gear

const HX0 = C, HY0 = 24

function antlers(b: VoxelBuilder) {
  for (const s of [-1, 1]) {
    const cap = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r0: number, r1: number) =>
      b.capsule(HX0 + x0 * s, y0, z0, HX0 + x1 * s, y1, z1, r0, r1, GM.antler)
    cap(5, 23, 49, 9.5, 20, 56, 1.6, 1.25) // beam
    cap(9.5, 20, 56, 11, 21.5, 62.5, 1.25, 1.0)
    cap(7, 21.5, 52.5, 7.5, 27.5, 56.5, 1.15, 1.0) // brow tine, forward
    cap(9.5, 20, 56, 14, 17, 59.5, 1.15, 1.0) // back tine, outward
    cap(10.4, 21, 59.5, 8, 24.5, 63, 1.05, 1.0) // crown tine
  }
}
function diadem(b: VoxelBuilder, fy: number) {
  for (let x = 21; x <= 26; x++) for (let z = 46; z <= 48; z++) b.set(x, fy + 1, z, GM.gold)
  for (const x of [22, 25]) b.set(x, fy + 1, 49, GM.gold)
  for (const x of [23, 24]) for (const z of [49, 50]) b.set(x, fy + 1, z, GM.gold)
  for (const x of [23, 24]) for (const z of [47, 48]) b.set(x, fy + 1, z, GM.gem)
}
function crownOnHead(b: VoxelBuilder) {
  for (let i = 0; i < b.mat.length; i++) if (b.mat[i] === MAT.hBand) b.mat[i] = GM.gold
  diadem(b, b.front(23, 47))
  antlers(b)
}

function featherShoulders(b: VoxelBuilder) {
  for (const s of [-1, 1]) {
    b.ellipsoid(C + s * 8.1, C, 33.3, 4.5, 4.5, 3.4, (_x, _y, z) => z >= 35 ? GM.feather : z === 34 ? GM.featherTip : z === 33 ? GM.feather : z === 32 ? GM.gold : GM.feather)
  }
  // a high collar behind the neck
  for (let x = 19; x <= 28; x++) {
    const y = 19 + (Math.abs(x - C) > 3.6 ? 1 : 0)
    const top = Math.abs(x - C) < 2 ? 40 : 39
    for (let z = 35; z <= top; z++) b.set(x, y, z, z === top ? GM.featherTip : GM.feather)
  }
}
function mantleOnTorso(b: VoxelBuilder) {
  for (let i = 0; i < b.mat.length; i++) if (b.mat[i] === MAT.hCape) b.mat[i] = GM.feather
  featherShoulders(b)
}
function featherCape1(b: VoxelBuilder) {
  for (let z = 22; z <= 34; z++) {
    const hw = 7.4 + (34 - z) * 0.2
    for (let x = Math.ceil(C - hw); x <= Math.floor(C + hw); x++) {
      const wrap = Math.round(Math.pow(Math.abs(x - C) / hw, 2) * 2.4)
      const m = z % 4 === 2 ? GM.featherTip : GM.feather
      b.set(x, 18 + wrap, z, m)
      b.set(x, 19 + wrap, z, GM.feather)
    }
  }
}
function featherCape2(b: VoxelBuilder) {
  for (let z = 4; z <= 22; z++) {
    const hw = 9.8 + (22 - z) * 0.13
    for (let x = Math.ceil(C - hw); x <= Math.floor(C + hw); x++) {
      // five long flight feathers: each comes to its own point
      const u = (x - (C - hw)) / (2 * hw) * 5
      const drop = Math.abs((u - Math.floor(u)) - 0.5) * 2
      const zmin = 4 + Math.round(drop * 5)
      if (z < zmin) continue
      const wrap = Math.round(Math.pow(Math.abs(x - C) / hw, 2) * 2.6)
      const m = z <= zmin + 1 ? GM.featherTip : z === 14 ? GM.gold : z % 4 === 2 ? GM.featherTip : GM.feather
      b.set(x, 18 + wrap, z, m)
      b.set(x, 19 + wrap, z, z <= zmin + 1 ? GM.featherTip : GM.feather)
    }
  }
}

function greave(b: VoxelBuilder, side: number) {
  const x = C + side * LEG
  for (let z = 3; z <= 10; z++) {
    for (let yi = 20; yi <= 28; yi++) for (let xi = Math.floor(x - 4); xi <= Math.ceil(x + 4); xi++) {
      if (Math.hypot(xi - x, yi - C) <= 3.15 && yi >= C - 1.2) b.set(xi, yi, z, z === 10 || z === 3 ? MAT.hTrim : GM.gold)
    }
  }
  b.ellipsoid(x, C + 2.4, 11.2, 2.4, 1.9, 1.9, GM.gold) // knee cop
  const gx = Math.round(x - side * 0.5)
  for (const z of [7, 8]) b.paintFront(gx, z, GM.gem)
  // hare-ear fins sweeping back off the ankle
  for (let k = 0; k < 3; k++) {
    b.capsule(x + side * 3.2, C - 0.5, 4 + k * 1.6, x + side * (4.4 + k * 0.5), C - 5.5 - k * 0.9, 7.2 + k * 2.5, 1.1, 1.0, k === 0 ? GM.gold : GM.feather)
  }
}
function goldToe(b: VoxelBuilder) {
  for (let z = 1; z < 4; z++) for (let y = 25; y < 30; y++) for (let x = 0; x < b.w; x++) if (b.get(x, y, z)) b.set(x, y, z, GM.gold)
}

// ------------------------------------------------------------------ rig per loadout

export function heroRigDef(weapon: number, worn: number): { def: RigDef, blade: Blade } {
  const parts = baseHeroParts()
  const wrap = (name: string, fn: (b: VoxelBuilder) => void, replace = false) => {
    const p = parts.find(q => q.name === name)!
    const base = p.build
    p.build = (b) => {
      if (!replace) base(b)
      fn(b)
    }
  }
  if (weapon > 0) wrap('sword', weaponPart(weapon), true)
  if (worn & GearBit.Crown) wrap('head', crownOnHead)
  if (worn & GearBit.Mantle) {
    wrap('torso', mantleOnTorso)
    wrap('cape1', featherCape1, true)
    wrap('cape2', featherCape2, true)
  }
  if (worn & GearBit.Greaves) {
    wrap('shinL', b => greave(b, -1))
    wrap('shinR', b => greave(b, 1))
    wrap('footL', goldToe)
    wrap('footR', goldToe)
  }
  return {
    def: { ...HERO_RIG_DEF, name: `hero${loadoutKey(weapon, worn)}`, grid: [48, 76, 68], parts },
    blade: weaponBlade(weapon)
  }
}

// Rest-space points the shimmer / charge glow hang off (part, point).
export const GLINTS: Record<string, [string, [number, number, number]][]> = {
  stagcrown: [['head', [HX0 + 11, 21.5, 62]], ['head', [HX0 - 11, 21.5, 62]], ['head', [23.5, 31, 48]]],
  owlwing: [['torso', [C + 8.5, C, 36]], ['torso', [C - 8.5, C, 36]], ['cape2', [C, 18, 12]]],
  harefoot: [['shinL', [C - LEG - 4, C - 5, 10]], ['shinR', [C + LEG + 4, C - 5, 10]]]
}

// ------------------------------------------------------------------ shrine items + icons

function cropped(name: string, b: VoxelBuilder): VoxelModel {
  let x0 = b.w, y0 = b.h, z0 = b.n, x1 = -1, y1 = -1, z1 = -1
  for (let z = 0; z < b.n; z++) for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    if (!b.mat[b.idx(x, y, z)]) continue
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
    z0 = Math.min(z0, z)
    z1 = Math.max(z1, z)
  }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, n = z1 - z0 + 1
  const mat = new Uint8Array(w * h * n), jit = new Int8Array(w * h * n)
  for (let z = 0; z < n; z++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = b.idx(x + x0, y + y0, z + z0), di = (z * h + y) * w + x
    mat[di] = b.mat[si]!
    jit[di] = b.jit[si]!
  }
  return finalize(name, w, h, n, mat, jit)
}

const models = new Map<string, VoxelModel>()

// The floating shrine item: weapons stand upright (point to the sky), gear is the bare piece.
export function itemModel(id: string): VoxelModel {
  let m = models.get(id)
  if (m) return m
  const wi = WEAPONS.findIndex(w => w.id === id)
  if (wi >= 0) {
    const f = FORMS[wi]!
    const lo = Math.max(f.lo, -8) // the spear's long butt is cut short so it floats like the others
    const b = new VoxelBuilder(20, 8, f.hi - lo + 2)
    f.draw((al, ac, th, mm) => {
      if (al >= lo) b.set(10 + ac, 3 + th, al - lo, mm)
    })
    m = cropped(id, b)
  } else {
    const b = new VoxelBuilder(48, 76, 68)
    if (id === 'stagcrown') {
      for (let z = 45; z <= 47; z++) for (let y = 14; y <= 34; y++) for (let x = 12; x <= 35; x++) {
        const d = Math.hypot((x - HX0) / 7.4, (y - HY0) / 6.8)
        if (d <= 1 && d >= 0.8) b.set(x, y, z, GM.gold)
      }
      diadem(b, 30)
      antlers(b)
    } else if (id === 'owlwing') {
      featherCape1(b)
      featherCape2(b)
      featherShoulders(b)
      for (const x of [22, 23, 24, 25]) for (const y of [26, 27]) for (const z of [32, 33]) b.set(x, y, z, GM.gold)
      for (let x = 15; x <= 32; x++) b.set(x, 25 - Math.round(Math.pow(Math.abs(x - C) / 9, 2) * 4), 33, GM.feather)
    } else {
      const parts = baseHeroParts()
      for (const n of ['shinL', 'shinR', 'footL', 'footR']) parts.find(p => p.name === n)!.build(b)
      // the trouser leg stays behind: keep only the boot
      for (let i = 0; i < b.mat.length; i++) if (b.mat[i] === MAT.hPants) b.mat[i] = 0
      greave(b, -1)
      greave(b, 1)
      goldToe(b)
    }
    m = cropped(id, b)
  }
  models.set(id, m)
  return m
}

const sprites = new Map<string, Sprite>()
export const ITEM_BUCKETS = 32
export function itemSprite(id: string, bucket: number): Sprite {
  const k = `${id}|${bucket}`
  let sp = sprites.get(k)
  if (!sp) sprites.set(k, sp = bakeRigSprite(itemModel(id), bucket / ITEM_BUCKETS * Math.PI * 2, 0))
  return sp
}

// Small voxel thumbnail for the UI panel (a data URL, 1 px per art pixel).
export function itemIcon(id: string, size = 28): string {
  const m = itemModel(id)
  const weapon = WEAPONS.some(w => w.id === id)
  const sp = bakeRigSprite(m, weapon ? 0.55 : 0.5 + Math.PI, 0)
  const cv = document.createElement('canvas')
  const s = Math.max(sp.w, sp.h, size)
  cv.width = s
  cv.height = s
  const ctx = cv.getContext('2d')!
  const img = ctx.createImageData(s, s)
  const pal = gradedPalette()
  const ox = Math.floor((s - sp.w) / 2), oy = Math.floor((s - sp.h) / 2)
  for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
    const v = sp.px[y * sp.w + x]!
    if (v === TRANSPARENT) continue
    const o = ((y + oy) * s + x + ox) * 4
    img.data[o] = pal[v * 3]!
    img.data[o + 1] = pal[v * 3 + 1]!
    img.data[o + 2] = pal[v * 3 + 2]!
    img.data[o + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return cv.toDataURL()
}

// ------------------------------------------------------------------ shrine pedestal + root spike

export function shrineModel(rune: number): VoxelModel {
  const b = new VoxelBuilder(33, 33, 23)
  const c = 16
  const disc = (z0: number, z1: number, r: number, m: number | ((x: number, y: number, z: number) => number)) => {
    for (let z = z0; z <= z1; z++) for (let y = 0; y < 33; y++) for (let x = 0; x < 33; x++) {
      // squared-off octagon: reads as cut stone, not a pot
      const dx = Math.abs(x - c), dy = Math.abs(y - c)
      if (Math.max(dx, dy, (dx + dy) * 0.72) <= r) b.set(x, y, z, typeof m === 'number' ? m : m(x, y, z))
    }
  }
  disc(0, 2, 15, (x, y, z) => z === 2 && hash2(x, y, 3) < 0.16 ? MAT.moss : GM.shrineStone)
  disc(3, 5, 11.5, (x, y, z) => z === 5 && hash2(x, y, 9) < 0.1 ? MAT.moss : GM.shrineStone)
  disc(6, 17, 6.5, (x, y, z) => {
    const dx = Math.abs(x - c), dy = Math.abs(y - c)
    const face = Math.max(dx, dy, (dx + dy) * 0.72) > 5.4
    // a band of runes round the column, and one tall glyph on each face
    if (face && (z === 9 || z === 15) && (x + y) % 2 === 0) return rune
    if (face && z >= 11 && z <= 13 && (dx <= 1 || dy <= 1)) return rune
    return GM.shrineStone
  })
  disc(18, 20, 9.5, (x, y, z) => z === 20 ? GM.shrineTrim : GM.shrineStone)
  // a shallow bowl in the cap, lit by whatever it holds
  for (let y = 0; y < 33; y++) for (let x = 0; x < 33; x++) {
    const d = Math.hypot(x - c, y - c)
    if (d <= 5.5) b.set(x, y, 20, d <= 3.2 ? rune : GM.shrineStone)
  }
  // four worn horns on the corners of the cap
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    b.box(c + sx * 6, c + sy * 6, 21, c + sx * 6, c + sy * 6, 22, GM.shrineTrim)
  }
  b.speckle(GM.shrineStone, 17, 0.14)
  return b.build('shrine')
}

// A thorned root that punches up out of the ground (Rootbreaker). Grown bottom-to-top.
export function rootSpikeModel(v: number): VoxelModel {
  const b = new VoxelBuilder(21, 21, 34)
  const lean = v % 2 ? 1 : -1
  const top = 26 + (v % 3) * 3
  b.capsule(10, 10, 0, 10 + lean * 3, 10 + (v % 2 ? -2 : 2), top, 4.6, 1.0, (_x, _y, z, t) => t > 0.86 ? GM.amberCore : (z + _x) % 5 === 0 ? GM.heartwood : GM.rootBark)
  // thorns and two stubborn leaves
  b.capsule(10 + lean, 10, 9, 10 - lean * 5, 13, 14, 1.3, 1.0, GM.rootBark)
  b.capsule(10 + lean * 2, 10, 16, 10 + lean * 7, 7, 21, 1.2, 1.0, GM.rootBark)
  b.set(10 - lean * 5, 13, 15, GM.leafGlow)
  b.set(10 - lean * 6, 13, 15, GM.leafGlow)
  b.set(10 + lean * 7, 7, 22, GM.leafGlow)
  b.set(10 + lean * 8, 7, 22, GM.leafGlow)
  b.speckle(GM.rootBark, 5 + v, 0.2)
  return b.build('rootSpike' + v, 10, 10)
}
