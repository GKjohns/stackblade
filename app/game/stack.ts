// Sprite-stack rasterizer. Inverse-maps every destination pixel of every slice back into the
// voxel volume (symmetric (w-1)/2 centres, Math.round sampling), z-buffers by world height so
// sub-stacks (a sword hinged at the hand) composite correctly, then outlines the finished
// stack ONCE.
import { LIGHTER, MATERIALS, OUTLINE, TRANSPARENT } from './palette'
import type { VoxelModel } from './voxel'

export const SQUASH = 0.75
export const SPACING = 1.0

export interface Scratch {
  w: number
  h: number
  px: Uint8Array
  depth: Float32Array
}

export function makeScratch(w: number, h: number): Scratch {
  return { w, h, px: new Uint8Array(w * h).fill(TRANSPARENT), depth: new Float32Array(w * h).fill(-1e9) }
}

export function clearScratch(s: Scratch) {
  s.px.fill(TRANSPARENT)
  s.depth.fill(-1e9)
}

export interface PartOpts {
  angle: number // local → camera rotation (radians)
  ox: number // pivot ground point x in scratch px (float)
  oy: number // pivot ground point y in scratch px (float)
  zBase?: number // lift of slice 0 in px
  spacing?: number
  squash?: number
  foot?: number // footprint scale (squash & stretch)
  light: [number, number, number] // camera-space light dir (normalized)
  flash?: number // palette index override for every voxel
  sway?: (z: number) => number // per-slice x offset (screen px)
  reveal?: number // 0..1 slice-bloom frontier for entrances
  shadeBias?: number
  // pivot offset: rotate the part about (pivX, pivY) local voxel coords instead of the centre
  pivX?: number
  pivY?: number
  // extra camera-space offset applied after rotation (for parts hinged at a parent point)
  tilt?: number // per-slice lean in local +x (px per slice) — lets a blade lie flat-ish
}

const BLEND = 4

export function renderPart(sc: Scratch, m: VoxelModel, o: PartOpts) {
  const spacing = o.spacing ?? SPACING
  const squash = o.squash ?? SQUASH
  const foot = o.foot ?? 1
  const zBase = o.zBase ?? 0
  const pivX = o.pivX ?? m.px
  const pivY = o.pivY ?? m.py
  const cos = Math.cos(o.angle), sin = Math.sin(o.angle)
  const [lx, ly, lz] = o.light
  const bias = o.shadeBias ?? 0
  const R = Math.hypot(Math.max(pivX, m.w - 1 - pivX), Math.max(pivY, m.h - 1 - pivY)) * foot + 1.5
  const { w, h, mat, nx, ny, nz, occ, jit, n } = m
  const W = sc.w, H = sc.h
  const reveal = o.reveal ?? 1
  const frontier = reveal * (n + BLEND)
  let liftAcc = 0
  for (let z = 0; z < n; z++) {
    // slice-bloom: slices past the frontier are hidden, slices near it are compressed
    let step = spacing
    if (reveal < 1) {
      const k = Math.min(1, Math.max(0, (frontier - z) / BLEND))
      if (k <= 0) break
      step = spacing * k
    }
    const lift = zBase + (z === 0 ? 0 : liftAcc)
    liftAcc += step
    const cx = o.ox + (o.sway ? o.sway(z) : 0)
    const cy = o.oy - lift
    const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(W - 1, Math.ceil(cx + R))
    const y0 = Math.max(0, Math.floor(cy - R * squash)), y1 = Math.min(H - 1, Math.ceil(cy + R * squash))
    const zn = n > 1 ? z / (n - 1) : 1
    const ao = 0.22 * (1 - zn) * (1 - zn)
    const depthZ = zBase + z * spacing
    const zOff = z * w * h
    for (let Y = y0; Y <= y1; Y++) {
      const dy = (Y - cy) / squash / foot
      const row = Y * W
      for (let X = x0; X <= x1; X++) {
        const dx = (X - cx) / foot
        const sx = Math.round(dx * cos + dy * sin + pivX)
        if (sx < 0 || sx >= w) continue
        const sy = Math.round(-dx * sin + dy * cos + pivY)
        if (sy < 0 || sy >= h) continue
        const vi = zOff + sy * w + sx
        const mm = mat[vi]!
        if (!mm) continue
        const di = row + X
        if (depthZ < sc.depth[di]!) continue
        sc.depth[di] = depthZ
        if (o.flash !== undefined) {
          sc.px[di] = o.flash
          continue
        }
        const matl = MATERIALS[mm]!
        const ramp = matl.ramp
        if (matl.emissive || ramp.length === 1) {
          sc.px[di] = ramp[0]!
          continue
        }
        const vx = nx[vi]!, vy = ny[vi]!
        const cnx = vx * cos - vy * sin
        const cny = vx * sin + vy * cos
        const d = cnx * lx + cny * ly + nz[vi]! * lz
        let t = 0.34 + 0.5 * d - (occ[vi]! - 0.45) * 0.55 - ao + bias + (matl.bias ?? 0)
        // the very top of a column catches the sun
        if (nz[vi]! > 0.75) t += 0.08
        let li = Math.floor(t * ramp.length) + jit[vi]!
        if (li < 0) li = 0
        else if (li >= ramp.length) li = ramp.length - 1
        sc.px[di] = ramp[li]!
      }
    }
  }
}

// 1px outline around the alpha of the finished stack (never per slice).
export function outline(sc: Scratch, color = OUTLINE) {
  const { w, h, px } = sc
  const mark: number[] = []
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (px[i] !== TRANSPARENT) continue
      if ((x > 0 && px[i - 1] !== TRANSPARENT) || (x < w - 1 && px[i + 1] !== TRANSPARENT)
        || (y > 0 && px[i - w] !== TRANSPARENT) || (y < h - 1 && px[i + w] !== TRANSPARENT)) mark.push(i)
    }
  }
  for (const i of mark) px[i] = color
}

export interface Sprite {
  w: number
  h: number
  px: Uint8Array
  ax: number // ground anchor within sprite
  ay: number
  // tight bounds of non-transparent pixels (for overlap tests)
  minY: number
}

// Crop a scratch into a sprite around its opaque bounds.
export function cropSprite(sc: Scratch, ax: number, ay: number): Sprite {
  let x0 = sc.w, y0 = sc.h, x1 = -1, y1 = -1
  for (let y = 0; y < sc.h; y++) {
    for (let x = 0; x < sc.w; x++) {
      if (sc.px[y * sc.w + x] !== TRANSPARENT) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0) return { w: 1, h: 1, px: new Uint8Array([TRANSPARENT]), ax: 0, ay: 0, minY: 0 }
  const w = x1 - x0 + 1, h = y1 - y0 + 1
  const px = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) px.set(sc.px.subarray((y + y0) * sc.w + x0, (y + y0) * sc.w + x0 + w), y * w)
  return { w, h, px, ax: ax - x0, ay: ay - y0, minY: 0 }
}

export interface ShadowMask {
  w: number
  h: number
  m: Uint8Array // 0 none, 1 dithered edge, 2 core
  ax: number
  ay: number
}

// Project every slice along the (camera-space) sun vector onto the ground plane.
export function bakeShadow(m: VoxelModel, angle: number, sunX: number, sunY: number,
  spacing = SPACING, squash = SQUASH): ShadowMask {
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const R = Math.hypot(m.w, m.h) * 0.5 + 1
  const maxH = m.n * spacing
  const ex = Math.abs(sunX) * maxH, ey = Math.abs(sunY) * maxH
  const w = Math.ceil(2 * R + ex) + 4
  const h = Math.ceil((2 * R + ey) * squash) + 4
  const ax = Math.ceil(R + (sunX < 0 ? ex : 0)) + 2
  const ay = Math.ceil((R + (sunY < 0 ? ey : 0)) * squash) + 2
  const mask = new Uint8Array(w * h)
  // column occupancy per slice for speed
  const { w: mw, h: mh, n, mat } = m
  for (let Y = 0; Y < h; Y++) {
    const gy0 = (Y - ay) / squash
    for (let X = 0; X < w; X++) {
      const gx0 = X - ax
      for (let z = 0; z < n; z += 1) {
        const hh = z * spacing
        const gx = gx0 - sunX * hh, gy = gy0 - sunY * hh
        const sx = Math.round(gx * cos + gy * sin + m.px)
        if (sx < 0 || sx >= mw) continue
        const sy = Math.round(-gx * sin + gy * cos + m.py)
        if (sy < 0 || sy >= mh) continue
        if (mat[(z * mh + sy) * mw + sx]) {
          mask[Y * w + X] = 1
          break
        }
      }
    }
  }
  const out = new Uint8Array(w * h)
  for (let Y = 1; Y < h - 1; Y++) {
    for (let X = 1; X < w - 1; X++) {
      const i = Y * w + X
      if (!mask[i]) continue
      const core = mask[i - 1] && mask[i + 1] && mask[i - w] && mask[i + w]
        && mask[i - w - 1] && mask[i + w + 1] && mask[i - w + 1] && mask[i + w - 1]
      out[i] = core ? 2 : 1
    }
  }
  return { w, h, m: out, ax, ay }
}

// Sky rim: the top silhouette edge of an actor catches the light (one step lighter), which
// separates heads and shoulders from busy ground. Only true silhouette edges (outline above,
// empty space above that), so eyes and inner lines don't trigger it.
export function rimLight(sc: Scratch) {
  const w = sc.w, px = sc.px
  for (let i = w * 2; i < px.length; i++) {
    const v = px[i]!
    if (v === TRANSPARENT || v === OUTLINE) continue
    if (px[i - w] === OUTLINE && px[i - 2 * w] === TRANSPARENT) px[i] = LIGHTER[v]!
  }
}
