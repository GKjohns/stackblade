// Static props are baked into angle buckets (already outlined) plus sway frames and a
// projected, dither-edged shadow mask. Baking is lazy with an idle-time background queue.
import { bakeShadow, cropSprite, makeScratch, outline, renderPart, SQUASH, SPACING, type ShadowMask, type Sprite } from './stack'
import type { VoxelModel } from './voxel'
import { C } from './palette'

export const BUCKETS = 48
export const SWAY_FRAMES = 4

// World light: sun high in the north-west. Shadows fall south-east.
export const SUN = (() => {
  const v = [-0.5, -0.62, 0.62]
  const l = Math.hypot(v[0]!, v[1]!, v[2]!)
  return [v[0]! / l, v[1]! / l, v[2]! / l] as [number, number, number]
})()
// ground offset of a shadow per px of height
export const SHADOW_K = 0.42

export function camLight(cam: number): [number, number, number] {
  const c = Math.cos(-cam), s = Math.sin(-cam)
  return [SUN[0] * c - SUN[1] * s, SUN[0] * s + SUN[1] * c, SUN[2]]
}
export function camShadowDir(cam: number): [number, number] {
  const gx = -SUN[0] / SUN[2] * SHADOW_K * 1.6, gy = -SUN[1] / SUN[2] * SHADOW_K * 1.6
  const c = Math.cos(-cam), s = Math.sin(-cam)
  return [gx * c - gy * s, gx * s + gy * c]
}

export interface PropDef {
  model: VoxelModel
  swayAmp: number // px at the top slice (0 = rigid)
  swayFrom: number // fraction of height where sway starts
  outlineColor?: number
  shadow: boolean
}

interface Entry { sprite: Sprite, shadow: ShadowMask | null }

export class Baker {
  defs = new Map<string, PropDef>()
  cache = new Map<string, Entry>()
  queue: [string, number, number][] = []
  baked = 0

  add(key: string, def: PropDef) { this.defs.set(key, def) }

  bucketOf(cam: number) {
    const b = Math.round(cam / (Math.PI * 2) * BUCKETS) % BUCKETS
    return b < 0 ? b + BUCKETS : b
  }

  get(key: string, bucket: number, phase: number): Entry {
    const def = this.defs.get(key)!
    const ph = def.swayAmp > 0 ? phase : 0
    const ck = `${key}|${bucket}|${ph}`
    let e = this.cache.get(ck)
    if (!e) {
      e = this.bake(def, bucket, ph)
      this.cache.set(ck, e)
    }
    return e
  }

  private bake(def: PropDef, bucket: number, phase: number): Entry {
    const m = def.model
    const cam = bucket / BUCKETS * Math.PI * 2
    const R = Math.hypot(m.w, m.h) * 0.5 + 2 + def.swayAmp
    const w = Math.ceil(2 * R) + 6
    const h = Math.ceil(2 * R * SQUASH + m.n * SPACING) + 8
    const sc = makeScratch(w, h)
    const ax = Math.floor(w / 2), ay = Math.ceil(R * SQUASH + m.n * SPACING) + 4
    const ph = phase / SWAY_FRAMES * Math.PI * 2
    renderPart(sc, m, {
      angle: -cam,
      ox: ax,
      oy: ay,
      light: camLight(cam),
      sway: def.swayAmp > 0
        ? (z) => {
            const f = Math.max(0, (z / (m.n - 1) - def.swayFrom) / (1 - def.swayFrom))
            return Math.sin(ph - z * 0.12) * def.swayAmp * f * f
          }
        : undefined
    })
    outline(sc, def.outlineColor ?? C.ink)
    const sprite = cropSprite(sc, ax, ay)
    let shadow: ShadowMask | null = null
    if (def.shadow && phase === 0) {
      const [sx, sy] = camShadowDir(cam)
      shadow = bakeShadow(m, -cam, sx, sy)
    } else if (def.shadow) {
      shadow = this.get(this.keyOf(def), bucket, 0).shadow
    }
    this.baked++
    return { sprite, shadow }
  }

  private keyOf(def: PropDef) {
    for (const [k, d] of this.defs) if (d === def) return k
    return ''
  }

  // Queue every bucket, nearest to `cam` first; drained a few ms per frame.
  prime(cam: number) {
    const b0 = this.bucketOf(cam)
    this.queue = []
    for (let d = 0; d <= BUCKETS / 2; d++) {
      for (const b of d === 0 ? [b0] : [(b0 + d) % BUCKETS, (b0 - d + BUCKETS) % BUCKETS]) {
        for (const [k, def] of this.defs) {
          const frames = def.swayAmp > 0 ? SWAY_FRAMES : 1
          for (let p = 0; p < frames; p++) this.queue.push([k, b, p])
        }
      }
    }
  }

  drain(budgetMs: number) {
    const t0 = performance.now()
    while (this.queue.length && performance.now() - t0 < budgetMs) {
      const [k, b, p] = this.queue.shift()!
      this.get(k, b, p)
    }
  }
}
