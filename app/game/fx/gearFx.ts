// Everything the legendary system draws: charge aura / motes / weapon glow, release rings,
// pillars and craters, the shrines, the claim sequence and its title card, hint markers.
// All of it goes straight into the renderer's palette-index buffers (no alpha, no smoothing):
// glow is dithering + one-step palette lifts, so it stays pixel art.
import { BUCKETS, camLight, type Baker } from '../bake'
import type { Actor } from '../actors'
import { drawText, textWidth } from '../font'
import { GEAR, ITEMS, TIER_AT, WEAPONS } from '../gear'
import type { HeroCtl } from '../hero'
import { GLINTS, ITEM_BUCKETS, itemSprite, rootSpikeModel, shrineModel } from '../heroGear'
import { GM } from '../gearMats'
import { CARD_LIFE, CHEVRON_R, CLAIM, EQUIP_SWEEP, type Legend, type Shrine } from '../legend'
import { C, DARKER, LIGHTER, OUTLINE, TRANSPARENT } from '../palette'
import type { CFrame, RigBank } from '../rig'
import { BAYER4, hash2 } from '../rng'
import { cropSprite, makeScratch, clearScratch, outline, renderPart, SQUASH, type ShadowMask, type Sprite } from '../stack'
import type { FeelSettings } from '../feel'

export interface FxApi {
  W: number
  H: number
  idx: Uint8Array
  layer: Uint8Array
  ui: Uint8Array
  toScreen: (x: number, y: number) => { x: number, y: number, ry: number }
  time: number // game seconds
  realTime: number
  cam: number
  bucket: number
  baker: Baker
  blit: (sp: Sprite, sx: number, sy: number) => void // actor-layer sprite
  blitProp: (sp: Sprite, sx: number, sy: number) => void // prop-layer sprite
  stampShadow: (m: ShadowMask, sx: number, sy: number) => void
}

export interface FxScene { legend?: Legend, hero: Actor, hc: HeroCtl, s: FeelSettings }

export interface Extra {
  x: number
  y: number
  bias: number // added to the sort depth
  draw: (sx: number, sy: number) => void
  shadow?: (sx: number, sy: number) => void
}

// The hero's pose on screen this frame (set by the renderer's drawHero, read by heroFx).
export interface HeroPose { bank: RigBank, fr: CFrame, bucket: number, sx: number, sy: number }

type Col3 = [number, number, number]

// ------------------------------------------------------------------ pixel helpers
function put(a: FxApi, X: number, Y: number, v: number) {
  X = Math.round(X)
  Y = Math.round(Y)
  if (X < 0 || Y < 0 || X >= a.W || Y >= a.H) return
  const i = Y * a.W + X
  a.idx[i] = v
  a.layer[i] = 2
}
function lift(a: FxApi, X: number, Y: number) {
  if (X < 0 || Y < 0 || X >= a.W || Y >= a.H) return
  const i = Y * a.W + X
  a.idx[i] = LIGHTER[a.idx[i]!]!
}
function shade(a: FxApi, X: number, Y: number, n = 1) {
  X = Math.round(X)
  Y = Math.round(Y)
  if (X < 0 || Y < 0 || X >= a.W || Y >= a.H) return
  const i = Y * a.W + X
  let v = a.idx[i]!
  for (let k = 0; k < n; k++) v = DARKER[v]!
  a.idx[i] = v
}
const bay = (X: number, Y: number) => BAYER4[(X & 3) + (Y & 3) * 4]!

function line(a: FxApi, x0: number, y0: number, x1: number, y1: number, f: (X: number, Y: number, t: number) => void) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
  for (let i = 0; i <= n; i++) f(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), i / n)
}

// Ground ellipse ring. `dash` > 0 cuts it into rotating dashes; `arc` draws only that fraction.
function ring(a: FxApi, sx: number, sy: number, rad: number, thick: number, col: Col3, o: { dash?: number, rot?: number, arc?: number, fade?: number, solid?: boolean } = {}) {
  if (rad < 1) return
  const n = Math.ceil(rad * 6.4)
  const fade = o.fade ?? 0
  for (let j = 0; j < n; j++) {
    const u = j / n
    if (o.arc !== undefined && u > o.arc) break
    const ang = u * Math.PI * 2 + (o.rot ?? 0)
    if (o.dash && Math.floor(u * o.dash * 2) % 2) continue
    const cs = Math.cos(ang), sn = Math.sin(ang)
    for (let w = 0; w < thick; w++) {
      const r = rad - w
      const X = Math.round(sx + cs * r), Y = Math.round(sy + sn * r * SQUASH)
      if (fade > 0 && bay(X, Y) < fade * 16) continue
      put(a, X, Y, o.solid ? col[0] : w === 0 ? col[0] : w === 1 ? col[1] : col[2])
    }
  }
}

// A 4-point sparkle, sizes 0..3.
function star(a: FxApi, X: number, Y: number, size: number, hot: number, mid: number) {
  X = Math.round(X)
  Y = Math.round(Y)
  put(a, X, Y, hot)
  if (size >= 1) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) put(a, X + dx, Y + dy, size >= 2 ? hot : mid)
  if (size >= 2) for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]] as const) put(a, X + dx, Y + dy, mid)
  if (size >= 3) {
    for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]] as const) put(a, X + dx, Y + dy, mid)
    for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) put(a, X + dx, Y + dy, mid)
  }
}

// A column of light. `core` 0..1 is how solid it is; it thins with height when `taper`.
function pillar(a: FxApi, sx: number, sy: number, hw: number, col: Col3, core: number, t: number, o: { top?: number, soft?: boolean, noWhite?: boolean, lit?: boolean } = {}) {
  const X0 = Math.round(sx - hw), X1 = Math.round(sx + hw)
  const top = Math.max(0, Math.round(o.top ?? 0))
  const yb = Math.min(a.H - 1, Math.round(sy))
  const scroll = Math.floor(t * 60)
  for (let Y = yb; Y >= top; Y--) {
    const hK = o.soft ? 1 - (yb - Y) / Math.max(1, yb - top) : 1
    for (let X = X0; X <= X1; X++) {
      if (X < 0 || X >= a.W) continue
      const d = Math.abs(X - sx) / Math.max(0.5, hw)
      const b = bay(X, Y + scroll) / 16
      const i = Y * a.W + X
      if (d < 0.38 * core && !o.soft) {
        a.idx[i] = o.noWhite ? col[1] : col[0]
        a.layer[i] = 2
      } else if (d < 0.7 && b < core * hK * (o.soft ? 0.55 : 0.95)) {
        // rising streaks: the dither pattern scrolls upward
        a.idx[i] = ((Y + scroll) >> 2) % 3 === 0 ? col[0] : col[1]
        if (o.noWhite && a.idx[i] === C.white) a.idx[i] = col[1]
        a.layer[i] = 2
      } else if (b < (1 - d) * 1.2 * hK * (0.4 + core * 0.6)) {
        a.idx[i] = LIGHTER[a.idx[i]!]!
        if (!o.soft || o.lit) a.layer[i] = 2
      }
    }
  }
}

// ------------------------------------------------------------------ shrines
const itemSpin = (t: number, speed = 1.6) => {
  const b = Math.floor(t * speed / (Math.PI * 2) * ITEM_BUCKETS) % ITEM_BUCKETS
  return b < 0 ? b + ITEM_BUCKETS : b
}

function ensureShrineProps(baker: Baker) {
  if (baker.defs.has('shrine_off')) return
  for (const it of ITEMS) baker.add(`shrine_${it.id}`, { model: shrineModel(it.rune), swayAmp: 0, swayFrom: 0, shadow: true })
  baker.add('shrine_off', { model: shrineModel(GM.runeOff), swayAmp: 0, swayFrom: 0, shadow: true })
}

function drawShrine(a: FxApi, s: Shrine, sx: number, sy: number, rt: number) {
  const e = a.baker.get(s.claimed ? 'shrine_off' : `shrine_${s.item.id}`, a.bucket, 0)
  a.blitProp(e.sprite, sx, sy)
  if (s.claimed) return
  if (s.sealed) {
    // guarded: the item hangs still and dark in the bowl, no shaft of light
    a.blit(itemSprite(s.item.id, itemSpin(s.phase)), sx, sy - 25)
    return
  }
  const col = s.item.colors
  // soft shaft of light off the bowl, the item turning in it
  pillar(a, sx, sy - 21, 8, col, 0.8, rt * 0.5, { top: sy - 21 - 96, soft: true, noWhite: true })
  const bob = Math.round(Math.sin(rt * 2.1 + s.phase) * 2)
  const sp = itemSprite(s.item.id, itemSpin(rt + s.phase))
  a.blit(sp, sx, sy - 27 - bob)
  // motes winding up the shaft
  for (let k = 0; k < 7; k++) {
    const ph = (rt * (0.32 + k * 0.03) + k * 0.37) % 1
    const ang = k * 2.4 + ph * 7 + rt
    const r = 13 - ph * 7
    const X = sx + Math.cos(ang) * r, Y = sy - 12 - ph * 62 + Math.sin(ang) * r * 0.4
    put(a, X, Y, ph < 0.75 ? col[1] : col[0])
    if (k % 2 === 0) put(a, X, Y + 1, col[2])
  }
  const gl = (rt * 0.9 + s.phase) % 2.4
  if (gl < 0.3) star(a, sx + 3, sy - 44 - bob, gl < 0.1 ? 1 : gl < 0.2 ? 2 : 1, C.white, col[1])
}

// ------------------------------------------------------------------ root spikes (sprite stacks, grown bottom-to-top)
const spikeModels = new Map<number, ReturnType<typeof rootSpikeModel>>()
const spikeSprites = new Map<number, Sprite>()
const spikeScratch = makeScratch(48, 64)
function spikeSprite(v: number, reveal: number): Sprite {
  const step = Math.max(1, Math.min(10, Math.round(reveal * 10)))
  const variant = v % 4, rot = v % 6
  const k = (variant * 6 + rot) * 11 + step
  let sp = spikeSprites.get(k)
  if (sp) return sp
  let m = spikeModels.get(variant)
  if (!m) spikeModels.set(variant, m = rootSpikeModel(variant))
  clearScratch(spikeScratch)
  renderPart(spikeScratch, m, { angle: rot * 1.05, ox: 24, oy: 54, light: camLight(0), reveal: step / 10, shadeBias: 0.06 })
  outline(spikeScratch, OUTLINE)
  sp = cropSprite(spikeScratch, 24, 54)
  spikeSprites.set(k, sp)
  return sp
}

// ------------------------------------------------------------------ y-sorted extras
export function extras(sc: FxScene, a: FxApi): Extra[] {
  const L = sc.legend
  if (!L) return []
  ensureShrineProps(a.baker)
  const out: Extra[] = []
  const rt = L.realT
  for (const s of L.shrines) {
    const q = a.toScreen(s.x, s.y)
    if (q.x < -40 || q.x > a.W + 40 || q.y < -30 || q.y > a.H + 120) continue
    out.push({
      x: s.x, y: s.y, bias: 0,
      draw: (sx, sy) => drawShrine(a, s, sx, sy, rt),
      shadow: (sx, sy) => {
        const e = a.baker.get(s.claimed ? 'shrine_off' : `shrine_${s.item.id}`, a.bucket, 0)
        if (e.shadow) a.stampShadow(e.shadow, sx, sy)
      }
    })
  }
  const noWhite = sc.s.reduceFlashing
  for (const f of L.fx) {
    if (f.t < 0) continue
    const k = f.t / f.life
    if (f.kind === 'pillar') {
      out.push({
        x: f.x, y: f.y, bias: 2,
        draw: (sx, sy) => {
          const hw = Math.max(1.5, f.r1 * (k < 0.12 ? 0.5 + k / 0.24 : Math.pow(1 - k, 0.7)))
          pillar(a, sx, sy, hw, f.colors, 1 - k * 0.5, f.t, { noWhite })
          ring(a, sx, sy, hw * 1.9, 2, f.colors, { fade: k })
          ring(a, sx, sy, hw * 1.1, 2, f.colors, { solid: true })
        }
      })
    } else if (f.kind === 'beam') {
      out.push({
        x: f.x, y: f.y, bias: 2,
        draw: (sx, sy) => {
          // falls from the top of the screen in the first frames, then thins
          const fall = Math.min(1, f.t / 0.06)
          const hw = Math.max(1, f.r1 * (1 - k))
          pillar(a, sx, sy * fall, hw, f.colors, 1 - k * 0.4, f.t, { noWhite })
          if (fall >= 1) ring(a, sx, sy, 4 + k * 12, 2, f.colors, { fade: k })
        }
      })
    } else if (f.kind === 'spike') {
      const rev = f.t < 0.13 ? f.t / 0.13 : f.t > f.life - 0.3 ? (f.life - f.t) / 0.3 : 1
      out.push({ x: f.x, y: f.y, bias: 0, draw: (sx, sy) => a.blit(spikeSprite(f.v, rev), sx, sy) })
    } else if (f.kind === 'wave' && f.hz && f.hz.delay <= 0) {
      const z = f.hz
      const kk = Math.min(1, z.t / z.life)
      const fxv = Math.cos(z.dir), fyv = Math.sin(z.dir)
      const px = z.x + fxv * z.speed * z.t, py = z.y + fyv * z.speed * z.t
      const hw = z.r0 + (z.r1 - z.r0) * kk
      out.push({
        x: px, y: py, bias: 3,
        draw: () => {
          const fr = Math.floor(a.time * 24)
          const big = z.r1 > 30
          // two ranks of flame: a tall bright front and a lower one licking behind it
          for (const rank of [1, 0]) {
            for (let u = -hw; u <= hw; u += 0.75) {
              const e = Math.abs(u) / hw
              const back = e * e * hw * 0.55 + rank * 7
              const q = a.toScreen(px - fxv * back - fyv * u, py - fyv * back + fxv * u)
              const tongue = 0.45 + 0.75 * hash2(Math.round(u / 2.5), fr + rank * 7, 5)
              const hh = ((big ? 10 : 5) + (big ? 22 : 12) * (1 - e * e)) * tongue * (rank ? 0.55 : 1) * (kk > 0.8 ? (1 - kk) / 0.2 : 1)
              const X = Math.round(q.x)
              for (let d = 0; d <= hh; d++) {
                const Y = Math.round(q.y) - d
                const t = d / Math.max(1, hh)
                // white-hot heart low in the front rank, yellow body, red tips that break up
                const v = rank ? (t > 0.5 ? f.colors[2] : f.colors[1]) : t < 0.3 && e < 0.7 ? C.white : t < 0.62 ? f.colors[0] : t < 0.85 ? f.colors[1] : f.colors[2]
                if (t > 0.7 && ((X + Y + fr) & 1)) continue
                put(a, X, Y, v)
              }
              // scorch under the flame front
              if (!rank) shade(a, q.x, q.y + 1, 2)
            }
          }
        }
      })
    }
  }
  return out
}

// ------------------------------------------------------------------ ground layer
export function ground(sc: FxScene, a: FxApi) {
  const L = sc.legend
  if (!L) return
  const rt = L.realT
  // scorch / craters first (oldest under newest)
  for (const f of L.fx) {
    if (f.kind !== 'crater' || f.t < 0) continue
    const q = a.toScreen(f.x, f.y)
    const k = f.t / f.life
    const fade = k > 0.55 ? (k - 0.55) / 0.45 : 0
    const R = f.r1
    for (let Y = Math.floor(q.y - R * SQUASH); Y <= Math.ceil(q.y + R * SQUASH); Y++) {
      for (let X = Math.floor(q.x - R); X <= Math.ceil(q.x + R); X++) {
        const dx = (X - q.x) / R, dy = (Y - q.y) / (R * SQUASH)
        const d = dx * dx + dy * dy
        if (d > 1) continue
        const b = bay(X, Y) / 16
        if (b < fade) continue
        if (d < 0.3) shade(a, X, Y, 2)
        else if (d < 0.62 || b < 0.5) shade(a, X, Y, 1)
        // embers in the bowl while it is fresh
        if (f.t < 0.8 && d < 0.5 && hash2(X + Math.floor(f.t * 12), Y, f.v) < 0.06 * (1 - f.t / 0.8)) put(a, X, Y, f.colors[1])
      }
    }
    cracks(a, f.x, f.y, 9, R * 0.5, R * 1.7, f.v, 2, fade, f.t < 0.5 ? f.colors[1] : -1)
  }
  // shrine ground sigils
  for (const s of L.shrines) {
    if (s.claimed) continue
    const q = a.toScreen(s.x, s.y)
    if (q.x < -40 || q.x > a.W + 40 || q.y < -30 || q.y > a.H + 30) continue
    const pulse = 0.5 + 0.5 * Math.sin(rt * 2 + s.phase)
    if (s.sealed) {
      // a locked sigil: still, red
      ring(a, q.x, q.y, 22, 1, [C.crimson, C.crimson, C.crimson], { dash: 12 })
      ring(a, q.x, q.y, 27, 1, [C.red, C.red, C.red], { dash: 6 })
      continue
    }
    ring(a, q.x, q.y, 22 + pulse * 1.5, 1, [s.item.colors[1], s.item.colors[1], s.item.colors[2]], { dash: 12, rot: rt * 0.5 })
    ring(a, q.x, q.y, 27, 1, [s.item.colors[2], s.item.colors[2], s.item.colors[2]], { dash: 20, rot: -rt * 0.3, fade: 0.5 })
  }
  // expanding rings
  for (const f of L.fx) {
    if (f.kind !== 'ring' || f.t < 0) continue
    const q = a.toScreen(f.x, f.y)
    const k = f.t / f.life
    const rad = f.r0 + (f.r1 - f.r0) * (1 - (1 - k) * (1 - k))
    const thick = f.v === 3 ? (k < 0.5 ? 4 : 3) : k < 0.4 ? 3 : 2
    ring(a, q.x, q.y - f.z, rad, thick, f.colors, { fade: k > 0.45 ? (k - 0.45) / 0.55 : 0 })
  }
  chargeAura(sc, a, false)
  // the claim: once the flash lands he stands in a sigil and a column of the item's light
  const c = L.claim
  if (c && c.flashed && c.T < CLAIM.end) {
    const q = a.toScreen(sc.hero.x, sc.hero.y)
    const col = c.shrine.item.colors
    const tt = c.T - CLAIM.flash
    const out = Math.min(1, (CLAIM.end - c.T) / 0.3)
    const grow = Math.min(1, tt / 0.18)
    const R = 30 * grow
    for (let Y = Math.floor(q.y - R * SQUASH); Y <= Math.ceil(q.y + R * SQUASH); Y++) {
      for (let X = Math.floor(q.x - R); X <= Math.ceil(q.x + R); X++) {
        const dx = (X - q.x) / R, dy = (Y - q.y) / (R * SQUASH)
        const d = dx * dx + dy * dy
        if (d <= 1 && bay(X, Y + Math.floor(rt * 20)) / 16 < (0.8 - d * 0.5) * out) {
          lift(a, X, Y)
          if (X >= 0 && Y >= 0 && X < a.W && Y < a.H) a.layer[Y * a.W + X] = 2
        }
      }
    }
    ring(a, q.x, q.y, R, 3, col, { fade: 1 - out })
    ring(a, q.x, q.y, R - 7, 1, [col[1], col[1], col[2]], { dash: 10, rot: rt * 2 })
    ring(a, q.x, q.y, R + 7, 2, [col[1], col[2], col[2]], { dash: 14, rot: -rt * 1.4, fade: 1 - out })
    // rings that keep rolling out of him while the card is up
    for (let j = 0; j < 3; j++) {
      const ph = (tt * 0.9 + j / 3) % 1
      ring(a, q.x, q.y, 34 + ph * 80, 2, col, { fade: Math.max(ph, 1 - out) })
    }
    for (let j = 0; j < 8; j++) {
      const an = j / 8 * Math.PI * 2 - rt * 0.8
      line(a, q.x + Math.cos(an) * (R - 5), q.y + Math.sin(an) * (R - 5) * SQUASH, q.x + Math.cos(an) * (R - 1), q.y + Math.sin(an) * (R - 1) * SQUASH, (X, Y) => put(a, X, Y, col[j % 2]!))
    }
    pillar(a, q.x, q.y - 2, (c.T < CLAIM.equip ? 17 : 17 * out) * grow, col, 0.75 * out, rt, { top: 0, soft: true, lit: true, noWhite: sc.s.reduceFlashing })
  }
}

// The wind-up aura. Called twice: the half behind the hero in the ground pass, the half in
// front of him after the stacks, so the light wraps around his body.
function chargeAura(sc: FxScene, a: FxApi, front: boolean) {
  const L = sc.legend!
  const h = sc.hero, hc = sc.hc
  if (h.state !== 'charge') return
  const q = a.toScreen(h.x, h.y)
  const col = L.colors()
  const tier = hc.tier
  const lo = tier === 0 ? 0 : TIER_AT[tier - 1]!, hi = tier >= 3 ? lo + 1 : TIER_AT[tier]!
  const p = tier >= 3 ? 1 : Math.max(0, Math.min(1, (hc.chargeT - lo) / (hi - lo)))
  const t = a.time
  const r0 = 12 + tier * 5 + p * 4
  if (!front) {
    // the ground inside the circle glows brighter with every tier
    const R = r0 + (tier >= 3 ? 12 + Math.sin(t * 9) * 1.5 : tier === 2 ? 6 : 0)
    const dens = 0.16 + tier * 0.17
    for (let Y = Math.floor(q.y - R * SQUASH); Y <= Math.ceil(q.y + R * SQUASH); Y++) {
      for (let X = Math.floor(q.x - R); X <= Math.ceil(q.x + R); X++) {
        const dx = (X - q.x) / R, dy = (Y - q.y) / (R * SQUASH)
        const d = dx * dx + dy * dy
        if (d > 1) continue
        const b = bay(X, Y + Math.floor(t * 18)) / 16
        if (b < dens * (1.15 - d * 0.7)) lift(a, X, Y)
        if (tier >= 3 && b < 0.14 * (1 - d)) put(a, X, Y, col[1])
      }
    }
    if (tier >= 2) cracks(a, h.x, h.y, tier === 2 ? 6 : 10, 5, tier === 2 ? 20 : 36, L.chargeSeed, 2, 0, tier === 3 ? col[1] : -1)
    // the meter: a dashed track, and a lit arc that fills toward the next tier
    ring(a, q.x, q.y, r0, 2, [col[2], col[2], col[2]], { dash: 8 + tier * 4, rot: t * (1.5 + tier) })
    ring(a, q.x, q.y, r0, 2, [col[0], col[1], col[1]], { arc: p, rot: -Math.PI / 2 })
    if (tier >= 1) ring(a, q.x, q.y, r0 - 5, 1, [col[1], col[1], col[2]], { dash: 6, rot: -t * (2 + tier) })
    if (tier >= 2) ring(a, q.x, q.y, r0 + 6, 2, [col[1], col[2], col[2]], { dash: 12, rot: t * 2.4 })
    if (tier >= 3) {
      const rr = r0 + 12 + Math.sin(t * 9) * 1.5
      ring(a, q.x, q.y, rr, 3, col, {})
      for (let j = 0; j < 8; j++) {
        const an = j / 8 * Math.PI * 2 + t * 1.2
        line(a, q.x + Math.cos(an) * (r0 + 1), q.y + Math.sin(an) * (r0 + 1) * SQUASH, q.x + Math.cos(an) * (rr - 3), q.y + Math.sin(an) * (rr - 3) * SQUASH, (X, Y) => {
          put(a, X, Y, col[j % 2]!)
          put(a, X + 1, Y, col[1])
        })
      }
      // a column of light climbing out of the circle, behind him
      pillar(a, q.x, q.y - 2, 15 + Math.sin(t * 11) * 1.5, col, 0.62, t * 0.9, { top: q.y - 170, soft: true, lit: true, noWhite: sc.s.reduceFlashing })
    }
  }
  // streaks of power rising off the ring (back half behind him, front half over him)
  if (tier >= 1) {
    const n = tier === 1 ? 7 : tier === 2 ? 13 : 22
    const R = r0 + (tier >= 3 ? 4 : 0)
    for (let k = 0; k < n; k++) {
      const an = k * 2.399 + Math.floor(t * 2) * 0.7
      const sn = Math.sin(an)
      if ((sn >= 0) !== front) continue
      const sp = 1.6 + tier * 0.5 + (k % 4) * 0.25
      const ph = (t * sp + k * 0.618) % 1
      const X = Math.round(q.x + Math.cos(an) * R * (1 - ph * 0.25))
      const y0 = q.y + sn * R * SQUASH - ph * (26 + tier * 14)
      const len = 3 + tier * 2 + (k % 3)
      for (let d = 0; d < len; d++) {
        if (ph > 0.6 && bay(X, Math.round(y0) - d) / 16 < (ph - 0.6) * 2.4) continue
        put(a, X, y0 - d, d >= len - 2 ? col[0] : col[1])
        if (tier >= 3 && k % 2 === 0) put(a, X + 1, y0 - d, col[2])
      }
    }
  }
}

// Jagged radial cracks around a world point.
function cracks(a: FxApi, wx: number, wy: number, n: number, r0: number, r1: number, seed: number, depth: number, fade: number, glow: number) {
  for (let j = 0; j < n; j++) {
    let ang = j / n * Math.PI * 2 + hash2(j, seed, 3) * 0.9
    let r = r0
    let px = wx + Math.cos(ang) * r, py = wy + Math.sin(ang) * r
    const len = r1 * (0.55 + hash2(j, seed, 4) * 0.45)
    let seg = 0
    while (r < len) {
      const step = 3 + hash2(j, seed + seg, 5) * 4
      ang += (hash2(j, seed + seg, 6) - 0.5) * 0.9
      r += step
      const nx = px + Math.cos(ang) * step, ny = py + Math.sin(ang) * step
      const q0 = a.toScreen(px, py), q1 = a.toScreen(nx, ny)
      line(a, q0.x, q0.y, q1.x, q1.y, (X, Y, t) => {
        if (fade > 0 && bay(X, Y) / 16 < fade) return
        if (glow >= 0 && hash2(X, Y, seed) < 0.22) put(a, X, Y, glow)
        else shade(a, X, Y, depth + (seg === 0 && t < 0.5 ? 1 : 0))
      })
      px = nx
      py = ny
      seg++
    }
  }
}

// ------------------------------------------------------------------ the hero's look
export interface HeroLook { fill: number, outline: number, equipFrom: number, cut: number }

export function heroLook(sc: FxScene, rt: number): HeroLook {
  const L = sc.legend
  const look: HeroLook = { fill: -1, outline: -1, equipFrom: -1, cut: 1 }
  if (!L) return look
  const h = sc.hero, hc = sc.hc
  const col = L.colors()
  if (h.state === 'charge' && hc.tier > 0) {
    // tier-up ding: one white frame pair, then a pulsing coloured outline
    if (hc.tierT < 0.055) look.fill = sc.s.reduceFlashing ? col[1] : C.white
    const ph = Math.floor(rt * 60)
    if (hc.tier === 1) look.outline = ph % 16 < 8 ? col[2] : -1
    else if (hc.tier === 2) look.outline = ph % 8 < 4 ? col[1] : col[2]
    else look.outline = ph % 6 < 3 ? col[0] : col[1]
  } else if (h.state === 'release') {
    look.outline = hc.relTier === 3 ? col[0] : hc.relTier === 2 ? col[1] : -1
    if (h.stateT > 0.3) look.outline = -1
  }
  if (L.equipT < EQUIP_SWEEP) {
    look.equipFrom = L.equipFrom
    look.cut = L.equipT / EQUIP_SWEEP
    look.outline = L.equipColors[1]
  } else if (L.equipT < EQUIP_SWEEP + 0.12) {
    look.fill = sc.s.reduceFlashing ? L.equipColors[1] : C.white
  }
  if (L.claim && L.claim.T > CLAIM.flash && L.claim.T < CLAIM.equip) {
    look.outline = Math.floor(rt * 10) % 2 ? L.claim.shrine.item.colors[1] : L.claim.shrine.item.colors[0]
  }
  return look
}

// model-space anchor → screen offset from the hero's ground point
function anchorPx(p: HeroPose, part: string, pt: [number, number, number]): [number, number] {
  const [lx, ly, lz] = p.bank.anchor(p.fr, part, pt)
  const ang = p.bucket / BUCKETS * Math.PI * 2
  const c = Math.cos(ang), s = Math.sin(ang)
  return [p.sx + lx * c - ly * s, p.sy + (lx * s + ly * c) * SQUASH - lz]
}

const HAND_L: [number, number, number] = [16, 23.5, 17]

// Drawn right after the hero's sprite: weapon glow, legendary glints, the equip scan line and
// the item he is holding aloft.
export function heroFx(sc: FxScene, a: FxApi, p: HeroPose) {
  const L = sc.legend
  if (!L) return
  const h = sc.hero, hc = sc.hc
  const rt = L.realT
  const col = L.colors()
  const blade = p.bank.bladeDef
  // ---- weapon glow while winding up / releasing
  const glowTier = h.state === 'charge' ? hc.tier : h.state === 'release' && h.stateT < 0.3 ? hc.relTier : 0
  if (blade && (glowTier > 0 || (h.state === 'charge' && hc.chargeT > 0.25))) {
    const [ax, ay] = anchorPx(p, blade.part, blade.a), [bx, by] = anchorPx(p, blade.part, blade.b)
    const fr = Math.floor(rt * 30)
    if (glowTier === 0) {
      if (fr % 4 < 2) star(a, bx, by, 0, col[0], col[1])
    } else {
      line(a, ax, ay, bx, by, (X, Y, t) => {
        if (glowTier === 1 && ((X + Y + fr) & 1)) return
        put(a, X, Y, glowTier >= 3 || (X + Y + (fr >> 1)) % 3 ? col[0] : col[1])
        if (glowTier >= 2) {
          // halo hugging the blade
          for (const [dx, dy] of [[0, -1], [0, 1], [1, 0], [-1, 0]] as const) {
            if (glowTier === 2 && bay(X + dx, Y + dy + fr) < 7) continue
            const i = (Y + dy) * a.W + X + dx
            if (X + dx < 0 || Y + dy < 0 || X + dx >= a.W || Y + dy >= a.H) continue
            if (a.idx[i] !== col[0]) put(a, X + dx, Y + dy, col[1])
          }
        }
        // embers peel off a fully charged blade
        if (glowTier >= 3) {
          const e = hash2(Math.round(t * 12), fr >> 2, 7)
          if (e < 0.5) put(a, X + Math.round((e - 0.25) * 8), Y - 2 - ((fr + Math.round(t * 40)) % 9), e < 0.2 ? col[0] : col[1])
        }
      })
      star(a, bx, by, glowTier >= 3 ? 2 + (fr % 4 < 2 ? 1 : 0) : glowTier === 2 ? 1 + (fr % 6 < 3 ? 1 : 0) : fr % 6 < 3 ? 1 : 0, col[0], col[1])
    }
  }
  // ---- equip: the scan line that assembles the new gear, bottom to top
  if (L.equipT < EQUIP_SWEEP) {
    const k = L.equipT / EQUIP_SWEEP
    const ec = L.equipColors
    const Y = p.sy - k * 66
    ring(a, p.sx, Y, 15 - k * 3, 2, ec, {})
    for (let j = 0; j < 6; j++) {
      const hx = hash2(j, Math.floor(rt * 30), 9)
      star(a, p.sx + (hx - 0.5) * 30, Y + (hash2(j, Math.floor(rt * 30), 10) - 0.5) * 6, hx < 0.3 ? 1 : 0, ec[0], ec[1])
    }
  }
  // ---- legendary shimmer on what he wears and wields
  if (h.state !== 'dead' && h.state !== 'fall') {
    const pts: { part: string, pt: [number, number, number], cc: Col3, ph: number }[] = []
    if (L.weaponIdx > 0 && blade) {
      // a glint slides up the blade every few seconds
      const sl = ((rt * 0.8) % 2.6) / 0.5
      if (sl < 1) pts.push({ part: blade.part, pt: [blade.a[0], blade.a[1] + (blade.b[1] - blade.a[1]) * (0.2 + sl * 0.8), blade.a[2]], cc: col, ph: sl })
    }
    for (const g of GEAR) {
      if (!(L.worn & g.bit)) continue
      // each piece twinkles at one of its points in turn
      const list = GLINTS[g.id]!
      const cyc = (rt * 0.7 + g.bit * 0.53) % (list.length * 1.3)
      const which = Math.floor(cyc / 1.3)
      const ph = (cyc - which * 1.3) / 0.4
      if (ph < 1) pts.push({ part: list[which]![0], pt: list[which]![1], cc: g.colors, ph })
    }
    for (const g of pts) {
      const [X, Y] = anchorPx(p, g.part, g.pt)
      star(a, X, Y, g.ph < 0.2 ? 0 : g.ph < 0.4 ? 1 : g.ph < 0.65 ? 2 : g.ph < 0.85 ? 1 : 0, C.white, g.cc[1])
    }
  }
  // ---- the claim: the item flies to his raised hand, hangs there in a wheel of light, then pours into him
  const c = L.claim
  if (c) {
    const it = c.shrine.item, ic = it.colors
    const [hx, hy] = anchorPx(p, 'foreL', HAND_L)
    const weapon = it.kind === 'weapon'
    const tx = hx, ty = hy + (weapon ? 7 : -3)
    const T = c.T
    if (T < CLAIM.equip) {
      const k = Math.min(1, T / CLAIM.rise)
      const e = k * k * (3 - 2 * k)
      const q = a.toScreen(c.ix, c.iy)
      const X = q.x + (tx - q.x) * e, Y = (q.y - 27) + (ty - (q.y - 27)) * e - Math.sin(k * Math.PI) * 16
      const cy = Y - (weapon ? 26 : 12)
      if (c.flashed) {
        // wheel of light behind it
        const rays = 10, tt = T - CLAIM.flash
        const R = Math.min(34, 10 + tt * 160)
        for (let j = 0; j < rays; j++) {
          const an = j / rays * Math.PI * 2 + rt * 0.9
          const len = R * (j % 2 ? 0.62 : 1)
          line(a, X + Math.cos(an) * 5, cy + Math.sin(an) * 5, X + Math.cos(an) * len, cy + Math.sin(an) * len, (px, py, t) => {
            if (bay(px, py) / 16 < t * 0.9) return
            put(a, px, py, t < 0.35 ? ic[0] : j % 2 ? ic[2] : ic[1])
          })
        }
      }
      const spin = T < CLAIM.flash ? rt * (2 + e * 6) : rt * 1.4
      a.blit(itemSprite(it.id, itemSpin(spin, 1)), X, Y)
      // motes drawn up into it
      for (let j = 0; j < 9; j++) {
        const ph = (rt * 0.9 + j * 0.23) % 1
        const an = j * 2.1 + ph * 4
        const r = (1 - ph) * 26
        put(a, X + Math.cos(an) * r, cy + Math.sin(an) * r * 0.8 + (1 - ph) * 14, ph > 0.6 ? ic[0] : ic[1])
      }
      const gl = Math.floor(rt * 12) % 8
      if (gl < 3) star(a, X + (weapon ? 0 : 4), cy - (weapon ? 20 : 6), gl === 1 ? 3 : 2, C.white, ic[1])
    } else if (T < CLAIM.equip + CLAIM.sweep + 0.1) {
      // it breaks into light and pours down into him as the gear assembles
      const k = (T - CLAIM.equip) / (CLAIM.sweep + 0.1)
      for (let j = 0; j < 22; j++) {
        const ph = Math.min(1, k * 1.5 - hash2(j, 3, 1) * 0.5)
        if (ph <= 0 || ph >= 1) continue
        const an = j * 1.7 + ph * 6
        const X = tx + (p.sx - tx) * ph + Math.cos(an) * (1 - ph) * 14
        const Y = (ty - 16) + ((p.sy - 30) - (ty - 16)) * ph + Math.sin(an) * (1 - ph) * 8
        star(a, X, Y, j % 5 === 0 ? 1 : 0, ic[0], ic[1])
      }
    }
  }
}

// ------------------------------------------------------------------ overlay (after particles)
export function overlay(sc: FxScene, a: FxApi) {
  const L = sc.legend
  if (!L) return
  const h = sc.hero, hc = sc.hc
  const hq = a.toScreen(h.x, h.y)
  // ---- the world dims around him (palette steps, dithered edge); lights stay lit
  if (L.dim > 0.02) {
    const R1 = 190 - 140 * L.dim, R2 = R1 + 34
    const id = a.idx, ly = a.layer
    const fx = hq.x, fy = hq.y - 26
    for (let Y = 0; Y < a.H; Y++) {
      const dy = (Y - fy) * 1.15
      for (let X = 0; X < a.W; X++) {
        const i = Y * a.W + X
        if (ly[i] === 2) continue
        const dx = (X - fx) * 0.9
        const d = Math.sqrt(dx * dx + dy * dy) + (bay(X, Y) - 7.5) * 1.6
        if (d > R2) id[i] = DARKER[DARKER[id[i]!]!]!
        else if (d > R1) id[i] = DARKER[id[i]!]!
      }
    }
  }
  const col = L.colors()
  // ---- charge: the front half of the aura, motes spiralling in
  chargeAura(sc, a, true)
  if (h.state === 'charge' && hc.chargeT > 0.2) {
    const tier = hc.tier
    const t = a.time
    const n = 7 + tier * 7
    const R = 28 + tier * 10
    for (let k = 0; k < n; k++) {
      const sp = 0.7 + tier * 0.35 + (k % 3) * 0.12
      const ph = (t * sp + k * 0.381) % 1
      const an = k * 2.399 + ph * (4 + tier) + t * 0.6
      const r = R * (1 - ph) * (1 - ph * 0.3)
      const z = 6 + ph * 26
      const q = a.toScreen(h.x + Math.cos(an) * r, h.y + Math.sin(an) * r)
      const hot = ph > 0.6 ? col[0] : col[1]
      put(a, q.x, q.y - z, hot)
      if (tier >= 2 || k % 2 === 0) put(a, q.x + 1, q.y - z, hot)
      // a short tail along the spiral
      for (let j = 1; j <= 1 + tier; j++) {
        const an2 = an - 0.16 * j, r2 = r + R * 0.035 * j
        const q2 = a.toScreen(h.x + Math.cos(an2) * r2, h.y + Math.sin(an2) * r2)
        put(a, q2.x, q2.y - z + j * 0.6, j === 1 ? col[1] : col[2])
      }
    }
    if (tier >= 3) {
      // pebbles and leaves lift off the ground
      for (let k = 0; k < 12; k++) {
        const ph = (t * (0.5 + k * 0.05) + k * 0.31) % 1
        const an = k * 1.9
        const q = a.toScreen(h.x + Math.cos(an) * (12 + k * 2.6), h.y + Math.sin(an) * (12 + k * 2.6))
        const v = k % 3 === 0 ? C.greenL : k % 3 === 1 ? C.brownL : C.cream
        put(a, q.x, q.y - ph * 34, v)
        put(a, q.x + 1, q.y - ph * 34, DARKER[v]!)
        if (k % 2) put(a, q.x, q.y - ph * 34 + 1, DARKER[v]!)
      }
    }
  }
  for (const f of L.fx) {
    if (f.t < 0) continue
    const k = f.t / f.life
    if (f.kind === 'burst') {
      const q = a.toScreen(f.x, f.y)
      const cy = q.y - f.z
      const n = 12
      for (let j = 0; j < n; j++) {
        const an = j / n * Math.PI * 2 + f.v
        const r0 = f.r1 * (0.25 + k * 0.5), r1 = f.r1 * (0.55 + k * 0.6) * (j % 2 ? 0.7 : 1)
        line(a, q.x + Math.cos(an) * r0, cy + Math.sin(an) * r0 * 0.8, q.x + Math.cos(an) * r1, cy + Math.sin(an) * r1 * 0.8, (X, Y, t) => {
          if (bay(X, Y) / 16 < k * 0.8) return
          put(a, X, Y, t > 0.6 ? f.colors[1] : f.colors[0])
        })
      }
    } else if (f.kind === 'trail') {
      // the line the comet cut: a bright core that breaks up, crescents left hanging on it
      const q0 = a.toScreen(f.x, f.y), q1 = a.toScreen(f.x2, f.y2)
      const zz = 20
      line(a, q0.x, q0.y - zz, q1.x, q1.y - zz, (X, Y, t) => {
        if (bay(X, Y) / 16 < k * 1.1 - t * 0.3) return
        put(a, X, Y, f.colors[0])
        if (k < 0.5) {
          put(a, X, Y - 1, f.colors[1])
          put(a, X, Y + 1, f.colors[1])
        }
        if (k < 0.25) {
          put(a, X, Y - 2, f.colors[2])
          put(a, X, Y + 2, f.colors[2])
        }
      })
      for (let j = 1; j <= 4; j++) {
        const t = j / 5
        const X = q0.x + (q1.x - q0.x) * t, Y = q0.y + (q1.y - q0.y) * t - zz
        if (k < 0.7) star(a, X, Y, k < 0.3 ? 3 : 2, f.colors[0], f.colors[1])
      }
    } else if (f.kind === 'flash' && !sc.s.reduceFlashing) {
      const id = a.idx
      for (let i = 0; i < id.length; i++) id[i] = LIGHTER[id[i]!]!
    } else if (f.kind === 'glint') {
      const q = a.toScreen(f.x, f.y)
      star(a, q.x, q.y - f.z, k < 0.25 ? 1 : k < 0.6 ? 3 : 2, C.white, f.colors[1])
    }
  }
}

// ------------------------------------------------------------------ HUD: title card, hints, pips
function diamond(u: Uint8Array, W: number, H: number, cx: number, cy: number, r: number, fill: number, edge: number) {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d = Math.abs(x) + Math.abs(y)
    if (d > r) continue
    const X = cx + x, Y = cy + y
    if (X < 0 || Y < 0 || X >= W || Y >= H) continue
    u[Y * W + X] = d === r ? edge : fill
  }
}

export function hud(sc: FxScene, a: FxApi) {
  const L = sc.legend
  if (!L) return
  const u = a.ui, W = a.W, H = a.H
  const rt = L.realT
  // ---- pips: one per legendary, under the hearts
  ITEMS.forEach((it, i) => {
    const got = L.claimed.has(it.id)
    const on = it.kind === 'weapon' ? L.weaponIdx === it.index : (L.worn & GEAR[it.index]!.bit) !== 0
    diamond(u, W, H, 9 + i * 9, 19, 3, got ? (on ? it.colors[0] : it.colors[2]) : C.navy, got ? (on ? it.colors[1] : C.ink) : C.ink)
    if (got && on) u[19 * W + 9 + i * 9] = it.colors[1]
  })
  // ---- hint markers for shrines still holding something
  const claimBusy = !!L.claim
  if (!claimBusy && !L.card) {
    for (const s of L.shrines) {
      // only shrines he could know about: found (or never hidden), and not half a world away
      if (s.claimed || !s.discovered || Math.hypot(s.x - sc.hero.x, s.y - sc.hero.y) > CHEVRON_R) continue
      const q = a.toScreen(s.x, s.y)
      const off = q.x < 8 || q.x > W - 8 || q.y < 30 || q.y > H - 4
      const col = s.item.colors
      if (!off) continue
      // chevron pinned to the screen edge, pointing at the shrine
      const cx = W / 2, cy = H * 0.55
      const dx = q.x - cx, dy = q.y - cy
      const k = Math.min((W / 2 - 9) / Math.abs(dx || 1e-6), (H * 0.45 - 9) / Math.abs(dy || 1e-6), (cy - 28) / Math.max(1e-6, -dy))
      const X = Math.round(cx + dx * k), Y = Math.round(cy + dy * k)
      const an = Math.atan2(dy, dx)
      const pulse = Math.floor(rt * 3 + s.phase) % 2
      for (let j = -3; j <= 3; j++) {
        const back = Math.abs(j) * 0.9 + pulse
        const px = Math.round(X - Math.cos(an) * back - Math.sin(an) * j), py = Math.round(Y - Math.sin(an) * back + Math.cos(an) * j)
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const xx = px + ox, yy = py + oy
          if (xx >= 0 && yy >= 0 && xx < W && yy < H && u[yy * W + xx] === TRANSPARENT) u[yy * W + xx] = C.ink
        }
      }
      for (let j = -3; j <= 3; j++) {
        const back = Math.abs(j) * 0.9 + pulse
        const px = Math.round(X - Math.cos(an) * back - Math.sin(an) * j), py = Math.round(Y - Math.sin(an) * back + Math.cos(an) * j)
        if (px >= 0 && py >= 0 && px < W && py < H) u[py * W + px] = j === 0 ? col[0] : col[1]
      }
      diamond(u, W, H, Math.round(X - Math.cos(an) * 7), Math.round(Y - Math.sin(an) * 7), 2, col[1], C.ink)
    }
  }
  // ---- weapon name when swapping with the number keys
  if (!L.card && !L.claim && L.equipT < 1.3 && L.realT > 1.4) {
    const name = WEAPONS[L.weaponIdx]!.name
    if (!(L.equipT > 1.0 && Math.floor(rt * 16) % 2)) drawText(u, W, H, name, W / 2 - textWidth(name) / 2, H - 16, L.equipColors[1], C.ink)
  }
  // ---- the title card
  const card = L.card
  if (card) {
    const it = card.item, T = card.T
    const open = Math.min(1, T / 0.12) * Math.min(1, (CARD_LIFE - T) / 0.22)
    const mid = H - 28, half = Math.round(19 * open)
    const y0 = mid - half, y1 = mid + half
    for (let Y = y0 - 2; Y <= y1 + 2; Y++) {
      if (Y < 0 || Y >= H) continue
      for (let X = 0; X < W; X++) {
        const i = Y * W + X
        if (Y < y0 || Y > y1) {
          if ((X + Y) & 1) u[i] = C.ink
        } else if (Y === y0 || Y === y1) u[i] = it.colors[1]
        else if (Y === y0 + 1 || Y === y1 - 1) u[i] = it.colors[2]
        else u[i] = Y < mid - 9 || Y > mid + 9 ? C.ink : C.navy
      }
    }
    if (open >= 1) {
      const tw = textWidth(it.title)
      drawText(u, W, H, it.title, W / 2 - tw / 2, y0 + 5, it.colors[1], C.ink)
      diamond(u, W, H, Math.round(W / 2 - tw / 2 - 8), y0 + 7, 2, it.colors[0], it.colors[2])
      diamond(u, W, H, Math.round(W / 2 + tw / 2 + 8), y0 + 7, 2, it.colors[0], it.colors[2])
      // the name slams in letter by letter, white-hot, then settles to gold
      const scale = textWidth(it.name, 3) <= W - 30 ? 3 : 2
      const shown = Math.min(it.name.length, Math.floor((T - 0.1) / 0.028))
      if (shown > 0) {
        const nw = textWidth(it.name, scale)
        const nx = Math.round(W / 2 - nw / 2), ny = scale === 3 ? y0 + 12 : y0 + 14
        const settle = T - 0.1 - it.name.length * 0.028
        const colr = settle < 0.12 && !sc.s.reduceFlashing ? C.white : settle < 0.3 ? it.colors[0] === C.white ? C.yellow : it.colors[0] : C.gold
        drawText(u, W, H, it.name.slice(0, shown), nx + 1, ny + 1, C.brownD, null, scale)
        drawText(u, W, H, it.name.slice(0, shown), nx, ny, colr, C.ink, scale)
        // a glint runs along the name once it has landed
        if (settle > 0.35) {
          const gx = nx + ((settle - 0.35) * 260)
          if (gx < nx + nw) for (let Y = ny; Y < ny + 5 * scale; Y++) for (let dx = 0; dx < 3; dx++) {
            const X = Math.round(gx + dx - (Y - ny) * 0.5)
            if (X >= 0 && X < W && u[Y * W + X] === colr) u[Y * W + X] = C.white
          }
        }
      }
      if (T > 0.5) {
        const ab = it.ability
        drawText(u, W, H, ab, W / 2 - textWidth(ab) / 2, y1 - 9, C.cream, C.ink)
      }
    }
  }
}

export function cineFocus(sc: FxScene, a: FxApi): { k: number, x: number, y: number } {
  const L = sc.legend
  if (!L || L.cine < 0.01) return { k: 0, x: 0, y: 0 }
  const q = a.toScreen(sc.hero.x, sc.hero.y)
  return { k: L.cine, x: q.x, y: q.y - 46 }
}
