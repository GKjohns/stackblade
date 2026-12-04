// Animation contact sheets for /anim: every held frame of a clip at several angles, plus a
// live stepped preview. Dev tooling only.
import { BUCKETS } from './bake'
import { gradedPalette, TRANSPARENT } from './palette'
import type { CFrame, RigBank } from './rig'
import type { Sprite } from './stack'

const PAL = gradedPalette()

function stamp(img: ImageData, sp: Sprite, cx: number, cy: number) {
  const x0 = Math.round(cx - sp.ax), y0 = Math.round(cy - sp.ay)
  for (let y = 0; y < sp.h; y++) {
    const Y = y0 + y
    if (Y < 0 || Y >= img.height) continue
    for (let x = 0; x < sp.w; x++) {
      const v = sp.px[y * sp.w + x]!
      if (v === TRANSPARENT) continue
      const X = x0 + x
      if (X < 0 || X >= img.width) continue
      const o = (Y * img.width + X) * 4
      img.data[o] = PAL[v * 3]!
      img.data[o + 1] = PAL[v * 3 + 1]!
      img.data[o + 2] = PAL[v * 3 + 2]!
      img.data[o + 3] = 255
    }
  }
}

function bucketOfDeg(deg: number) {
  return ((Math.round(deg / 360 * BUCKETS) % BUCKETS) + BUCKETS) % BUCKETS
}

// rows = angles (deg, 0 = facing the camera), columns = frames. Returns the 1:1 cell size.
export function drawClipSheet(canvas: HTMLCanvasElement, bank: RigBank, clip: string, angles: number[], scale: number) {
  const c = bank.clips.get(clip)!
  const sprites = angles.map(a => c.frames.map(f => bank.sprite(f, bucketOfDeg(a), 0)))
  let l = 4, r = 4, u = 4, d = 4
  for (const row of sprites) for (const sp of row) {
    l = Math.max(l, sp.ax)
    r = Math.max(r, sp.w - sp.ax)
    u = Math.max(u, sp.ay)
    d = Math.max(d, sp.h - sp.ay)
  }
  const lifts = Math.max(...c.frames.map(f => f.lift))
  const cw = l + r + 4, ch = u + d + 6 + lifts
  const img = new ImageData(cw * c.frames.length, ch * angles.length)
  for (let i = 0; i < img.data.length; i += 4) {
    const X = (i / 4) % img.width, Y = Math.floor(i / 4 / img.width)
    const alt = (Math.floor(X / cw) + Math.floor(Y / ch)) % 2
    const ground = (Y % ch) > u + 2 + lifts
    const g = ground ? 14 : 0
    img.data[i] = (alt ? 62 : 54) - g
    img.data[i + 1] = (alt ? 137 : 124) - g
    img.data[i + 2] = (alt ? 72 : 66) - g
    img.data[i + 3] = 255
  }
  sprites.forEach((row, ri) => row.forEach((sp, fi) => {
    stamp(img, sp, fi * cw + l + 2, ri * ch + u + 2 + lifts - c.frames[fi]!.lift)
  }))
  const tmp = document.createElement('canvas')
  tmp.width = img.width
  tmp.height = img.height
  tmp.getContext('2d')!.putImageData(img, 0, 0)
  canvas.width = img.width * scale
  canvas.height = img.height * scale
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height)
  return { cw, ch }
}

// One frame, centred, for the live preview.
export function drawPreview(canvas: HTMLCanvasElement, bank: RigBank, f: CFrame, deg: number, scale: number) {
  const W = 150, H = 130
  const img = new ImageData(W, H)
  for (let i = 0; i < img.data.length; i += 4) {
    const Y = Math.floor(i / 4 / W)
    img.data[i] = Y > 92 ? 46 : 58
    img.data[i + 1] = Y > 92 ? 112 : 130
    img.data[i + 2] = Y > 92 ? 60 : 70
    img.data[i + 3] = 255
  }
  stamp(img, bank.sprite(f, bucketOfDeg(deg), 0), W / 2, 100 - f.lift)
  const tmp = document.createElement('canvas')
  tmp.width = W
  tmp.height = H
  tmp.getContext('2d')!.putImageData(img, 0, 0)
  canvas.width = W * scale
  canvas.height = H * scale
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height)
}
