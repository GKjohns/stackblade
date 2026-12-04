// Palette-indexed software renderer: ground pass (water, projected shadows, sunflecks),
// y-sorted stacks (baked props + live actors), particles, post (impact frames, grade, vignette).
import { Baker, camLight, camShadowDir, SWAY_FRAMES } from './bake'
import { squashScales, type Actor } from './actors'
import { drawText, textWidth } from './font'
import type { HeroCtl } from './hero'
import { heroAnim, heroBank } from './heroAnim'
import { bucketOf, cam8Of } from './rig'
import * as M from './models'
import { C, DARKER, gradedPalette, LIGHTER, OUTLINE, SHADE, TRANSPARENT } from './palette'
import { PK, type Particle } from './particles'
import { BAYER4, hash2, vnoise } from './rng'
import { clearScratch, makeScratch, outline, renderPart, rimLight, SQUASH, type Sprite } from './stack'
import { scaleModel, type VoxelModel } from './voxel'
import { Kind, WORLD, type Prop, type World } from './world'
import type { Feel, FeelSettings } from './feel'
import type { DamageNumber, DebugPop } from './ctx'
import * as GFX from './fx/gearFx'
import type { Legend } from './legend'

// Logical buffer size: ~384x216 (wider view; hero keeps his ~60 px model), adjusted so an integer
// upscale fills the display exactly.
export const BUF_W = 384, BUF_H = 216
let W = BUF_W
let H = BUF_H

export interface View {
  cx: number
  cy: number
  angle: number
  time: number // game time (ambient animation)
  realTime: number
}

export interface Scene {
  world: World
  hero: Actor
  hc: HeroCtl
  enemies: Actor[]
  particles: Particle[]
  numbers: DamageNumber[]
  pops: DebugPop[]
  feel: Feel
  s: FeelSettings
  wave: number
  kills: number
  banner: { text: string, t: number } | null
  over: boolean
  overT: number
  legend?: Legend // legendary gear / charge / shrine state (drawn by fx/gearFx.ts)
}

const DRAW_PROP = 0, DRAW_ACTOR = 1, DRAW_EXTRA = 2

// STOPGAP until the enemy / environment art pass: the hero is now ~1.9x his old height, so the
// old props and enemies are resampled up to keep the world in proportion. Set to 1 to see the
// native models. Positions, collision radii and telegraphs are untouched.
export const WORLD_SCALE = 1.5
const big = (m: VoxelModel) => scaleModel(m, WORLD_SCALE)

export class Renderer {
  idx = new Uint8Array(0)
  layer = new Uint8Array(0) // 0 ground, 1 prop stack, 2 actor / effect
  shadow = new Uint8Array(0)
  ui = new Uint8Array(0)
  rgba = new Uint8ClampedArray(0)
  vig = new Float32Array(0)
  scale = 1
  graded = gradedPalette()
  baker = new Baker()
  scratch = makeScratch(132, 132)
  low: HTMLCanvasElement
  lowCtx: CanvasRenderingContext2D
  img: ImageData
  waterTile = new Uint8Array(128 * 128)
  dapTile = new Uint8Array(128 * 128)
  get heroBank() { return heroBank() } // the active loadout's rig bank
  private heroPrime = -1
  clubModel = big(M.club())
  slimeModel = big(M.slime(0))
  gobModels = new Map<number, VoxelModel>()
  wolfModels = new Map<string, VoxelModel>()
  heroBox = { x0: 0, y0: 0, x1: 0, y1: 0 }

  constructor() {
    this.low = document.createElement('canvas')
    this.lowCtx = this.low.getContext('2d')!
    this.img = this.lowCtx.createImageData(1, 1)
    this.resize(BUF_W, BUF_H)
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        // tileable-ish ridged noise for ripples, blobby noise for sunflecks
        const n = vnoise(x / 6, y / 3, 11) * 0.7 + vnoise(x / 3, y / 1.5, 12) * 0.3
        this.waterTile[y * 128 + x] = Math.floor((1 - Math.abs(n * 2 - 1)) * 255)
        const d = vnoise(x / 5, y / 5, 21) * 0.65 + vnoise(x / 2.5, y / 2.5, 22) * 0.35
        this.dapTile[y * 128 + x] = Math.floor(d * 255)
      }
    }
    this.registerProps()
  }

  resize(w: number, h: number) {
    if (w === W && h === H && this.idx.length) return
    W = w
    H = h
    this.idx = new Uint8Array(W * H)
    this.layer = new Uint8Array(W * H)
    this.shadow = new Uint8Array(W * H)
    this.ui = new Uint8Array(W * H)
    this.rgba = new Uint8ClampedArray(W * H * 4)
    this.vig = new Float32Array(W * H)
    this.low.width = W
    this.low.height = H
    this.img = this.lowCtx.createImageData(W, H)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const dx = (x - W / 2) / (W / 2), dy = (y - H / 2) / (H / 2)
        const r = Math.sqrt(dx * dx * 0.8 + dy * dy)
        const t = Math.min(1, Math.max(0, (r - 0.55) / 0.75))
        this.vig[y * W + x] = 1 - 0.42 * t * t
      }
    }
  }

  // Pick the integer scale that keeps the buffer closest to 384x216, then size the buffer to fill.
  fitDisplay(dw: number, dh: number) {
    const scale = Math.max(1, Math.round(Math.min(dw / BUF_W, dh / BUF_H)))
    this.scale = scale
    this.resize(Math.ceil(dw / scale), Math.ceil(dh / scale))
  }

  private registerProps() {
    const b = this.baker
    for (let v = 0; v < 3; v++) b.add(`oak${v}`, { model: big(M.oakTree(v + 1)), swayAmp: 2.4, swayFrom: 0.45, shadow: true })
    for (let v = 0; v < 2; v++) b.add(`birch${v}`, { model: big(M.birchTree(v + 1)), swayAmp: 2.7, swayFrom: 0.5, shadow: true })
    for (let v = 0; v < 2; v++) b.add(`pine${v}`, { model: big(M.pineTree(v + 3)), swayAmp: 1.8, swayFrom: 0.3, shadow: true })
    for (let v = 0; v < 3; v++) b.add(`bush${v}`, { model: big(M.bush(v + 1)), swayAmp: 0.9, swayFrom: 0.3, shadow: true })
    for (let v = 0; v < 3; v++) b.add(`rock${v}`, { model: big(M.rock(v + 1)), swayAmp: 0, swayFrom: 0, shadow: true })
    for (let v = 0; v < 2; v++) b.add(`rockB${v}`, { model: big(M.rock(v + 5, true)), swayAmp: 0, swayFrom: 0, shadow: true })
    for (let v = 0; v < 2; v++) b.add(`stone${v}`, { model: M.steppingStone(v + 1), swayAmp: 0, swayFrom: 0, shadow: true })
    for (let v = 0; v < 4; v++) b.add(`tuft${v}`, { model: M.grassTuft(v + 1), swayAmp: 1.2, swayFrom: 0, outlineColor: C.teal, shadow: false })
    for (let v = 0; v < 2; v++) b.add(`flower${v}`, { model: M.grassTuft(v + 7, v + 1), swayAmp: 1.2, swayFrom: 0, outlineColor: C.teal, shadow: false })
    for (let v = 0; v < 2; v++) b.add(`shroom${v}`, { model: big(M.mushrooms(v + 1)), swayAmp: 0, swayFrom: 0, shadow: true })
    b.add('log0', { model: big(M.log(1)), swayAmp: 0, swayFrom: 0, shadow: true })
  }

  gobModel(step: number) {
    let m = this.gobModels.get(step)
    if (!m) this.gobModels.set(step, m = big(M.goblin(step)))
    return m
  }

  wolfModel(step: number, crouch: number) {
    const k = `${step}|${crouch}`
    let m = this.wolfModels.get(k)
    if (!m) this.wolfModels.set(k, m = big(M.wolf(step, crouch)))
    return m
  }

  // ---------------------------------------------------------------- frame
  render(sc: Scene, view: View, display: HTMLCanvasElement | null) {
    if (display) this.fitDisplay(display.width, display.height)
    const { feel } = sc
    const sh = feel.shake()
    const ang = view.angle + sh.roll
    const c = Math.cos(ang), s = Math.sin(ang)
    const ox = W / 2 + sh.x, oy = H * 0.62 + sh.y + Math.round(sc.legend?.pan ?? 0)
    const toScreen = (x: number, y: number) => {
      const dx = x - view.cx, dy = y - view.cy
      const rx = dx * c + dy * s, ry = -dx * s + dy * c
      return { x: ox + rx, y: oy + ry * SQUASH, ry }
    }
    const bucket = this.baker.bucketOf(ang)
    const light = camLight(ang)
    this.shadow.fill(0)
    this.layer.fill(0)
    this.ui.fill(TRANSPARENT)
    // legendary fx hooks draw through this (fx/gearFx.ts)
    const api: GFX.FxApi = {
      W, H, idx: this.idx, layer: this.layer, ui: this.ui, toScreen, time: view.time, realTime: view.realTime, cam: ang, bucket, baker: this.baker,
      blit: (sp, sx, sy) => this.blitSprite(sp, sx, sy, -1, false, H),
      blitProp: (sp, sx, sy) => this.blit(sp, sx, sy),
      stampShadow: (m, sx, sy) => this.stampShadow(m, sx, sy)
    }
    this.fxApi = api

    // ---- gather drawables
    type D = { kind: number, ry: number, sx: number, sy: number, prop?: Prop, actor?: Actor, extra?: GFX.Extra }
    const list: D[] = []
    for (const ex of GFX.extras(sc, api)) {
      const q = toScreen(ex.x, ex.y)
      list.push({ kind: DRAW_EXTRA, ry: q.ry + ex.bias, sx: q.x, sy: q.y, extra: ex })
    }
    const R2 = 330 * 330
    for (const p of sc.world.props) {
      const dx = p.x - view.cx, dy = p.y - view.cy
      if (dx * dx + dy * dy > R2) continue
      const q = toScreen(p.x, p.y)
      if (q.x < -60 || q.x > W + 60 || q.y < -40 || q.y > H + 130) continue
      list.push({ kind: DRAW_PROP, ry: q.ry, sx: q.x, sy: q.y, prop: p })
    }
    const actors = [sc.hero, ...sc.enemies.filter(e => !e.dead)]
    for (const a of actors) {
      const q = toScreen(a.x, a.y)
      list.push({ kind: DRAW_ACTOR, ry: q.ry + 0.5, sx: q.x, sy: q.y, actor: a })
    }
    list.sort((a, b) => a.ry - b.ry)

    // ---- shadows into the shadow buffer (props: baked projections; actors: dithered blobs)
    const swayPh = (p: Prop) => {
      const t = view.time * 1.3 + p.phase
      return ((Math.floor(t / (Math.PI * 2) * SWAY_FRAMES) % SWAY_FRAMES) + SWAY_FRAMES) % SWAY_FRAMES
    }
    for (const d of list) {
      if (d.kind === DRAW_EXTRA) {
        d.extra!.shadow?.(d.sx, d.sy)
      } else if (d.kind === DRAW_PROP) {
        const p = d.prop!
        const e = this.baker.get(`${p.type}${p.variant}`, bucket, 0)
        if (e.shadow) this.stampShadow(e.shadow, d.sx, d.sy)
      } else {
        const a = d.actor!
        if (a.state === 'fall' || a.spawnT < 0.3) continue
        const [sx2, sy2] = camShadowDir(ang)
        if (a.type === 'hero') {
          // the hero casts his real pose; airborne, the shadow slides out along the sun
          const hf = this.heroFrame(sc, a, ang)
          this.stampShadow(this.heroBank.shadow(hf.fr, hf.bucket, hf.c8), d.sx + sx2 * hf.z / 1.6, d.sy + sy2 * hf.z / 1.6 * SQUASH)
          continue
        }
        const rr = a.r * WORLD_SCALE * (a.type === 'wolf' ? 1.15 : 1.05) * Math.max(0.55, 1 - a.z / 40)
        this.blobShadow(d.sx + sx2 * 3, d.sy + sy2 * 3 * SQUASH, rr, rr * SQUASH * (a.type === 'wolf' ? 1.3 : 1))
      }
    }

    // ---- ground pass
    this.groundPass(sc.world, view, ox, oy, c, s)
    this.drawTelegraphs(sc, view, ox, oy, c, s)
    GFX.ground(sc, api)

    // ---- stacks, back to front
    const hero = sc.hero
    const hq = toScreen(hero.x, hero.y)
    this.heroBox = { x0: hq.x - 13, y0: hq.y - 60 - hero.z, x1: hq.x + 13, y1: hq.y + 5 }
    for (const d of list) {
      if (d.kind === DRAW_EXTRA) {
        d.extra!.draw(d.sx, d.sy)
      } else if (d.kind === DRAW_PROP) {
        const p = d.prop!
        const key = `${p.type}${p.variant}`
        const e = this.baker.get(key, bucket, swayPh(p))
        const tall = p.type === 'oak' || p.type === 'birch' || p.type === 'pine' || p.type === 'bush' || p.type === 'rockB'
        // tall props in front of the hero go see-through exactly where they cover an actor
        const xray = tall && d.ry > hq.ry && this.overlapsHero(e.sprite, d.sx, d.sy)
        this.blit(e.sprite, d.sx, d.sy, xray, p.shade ?? 0)
      } else {
        this.drawActor(sc, d.actor!, d.sx, d.sy, ang, light, view)
      }
    }

    // ---- ambient motes, particles + numbers
    this.drawMotes(view, toScreen)
    this.drawParticles(sc.particles, toScreen)
    if (sc.s.damageNumbers) {
      for (const n of sc.numbers) {
        const q = toScreen(n.x, n.y)
        const k = Math.min(1, n.t / 0.6)
        const rise = 16 * (1 - (1 - k) * (1 - k))
        const tw = textWidth(n.text)
        const pop = n.t < 0.08 ? 1 : 0
        drawText(this.idx, W, H, n.text, q.x - tw / 2 + n.dx * k, q.y - n.z - 22 - rise - pop, n.t > 0.5 && Math.floor(n.t * 20) % 2 ? C.grey1 : n.color, C.ink)
      }
    }
    GFX.overlay(sc, api)
    // ---- impact frame (two-tone) / reduced-flash tint
    if (feel.impactLeft > 0) {
      const id = this.idx, ly = this.layer
      if (feel.impactTint) {
        for (let i = 0; i < id.length; i++) id[i] = ly[i] === 2 ? id[i]! : DARKER[DARKER[id[i]!]!]!
      } else {
        // two-tone: actors + effects as white silhouettes on ink; the world drops away
        for (let i = 0; i < id.length; i++) id[i] = ly[i] === 2 ? C.white : C.ink
      }
    }

    if (sc.over) {
      const id = this.idx
      const k = Math.min(1, sc.overT / 0.6)
      if (k > 0.3) for (let i = 0; i < id.length; i++) id[i] = DARKER[id[i]!]!
      if (k > 0.8) for (let i = 0; i < id.length; i++) id[i] = DARKER[id[i]!]!
    }

    this.drawHud(sc, view)
    GFX.hud(sc, api)
    const cine = GFX.cineFocus(sc, api)
    this.post(view, ang, cine.k > 0)
    if (display) this.present(display, feel.zoom, cine)
  }

  private fxApi: GFX.FxApi | null = null

  private overlapsHero(sp: Sprite, sx: number, sy: number) {
    const x0 = Math.round(sx - sp.ax), y0 = Math.round(sy - sp.ay)
    const b = this.heroBox
    return !(x0 > b.x1 || x0 + sp.w < b.x0 || y0 > b.y1 || y0 + sp.h < b.y0)
  }

  private stampShadow(m: { w: number, h: number, m: Uint8Array, ax: number, ay: number }, sx: number, sy: number) {
    const x0 = Math.round(sx - m.ax), y0 = Math.round(sy - m.ay)
    const S = this.shadow
    for (let y = 0; y < m.h; y++) {
      const Y = y0 + y
      if (Y < 0 || Y >= H) continue
      for (let x = 0; x < m.w; x++) {
        const v = m.m[y * m.w + x]!
        if (!v) continue
        const X = x0 + x
        if (X < 0 || X >= W) continue
        const i = Y * W + X
        if (v === 2) S[i] = 2
        else if (S[i] === 0 && BAYER4[(X & 3) + (Y & 3) * 4]! < 8) S[i] = 1
      }
    }
  }

  private blobShadow(cx: number, cy: number, rx: number, ry: number) {
    const S = this.shadow
    for (let Y = Math.floor(cy - ry - 1); Y <= Math.ceil(cy + ry + 1); Y++) {
      if (Y < 0 || Y >= H) continue
      for (let X = Math.floor(cx - rx - 1); X <= Math.ceil(cx + rx + 1); X++) {
        if (X < 0 || X >= W) continue
        const dx = (X - cx) / rx, dy = (Y - cy) / ry
        const d = dx * dx + dy * dy
        if (d > 1.15) continue
        const i = Y * W + X
        if (d < 0.6) S[i] = 2
        else if (BAYER4[(X & 3) + (Y & 3) * 4]! < 8) S[i] = Math.max(S[i]!, 1)
      }
    }
  }

  private groundPass(world: World, view: View, ox: number, oy: number, c: number, s: number) {
    const id = this.idx, S = this.shadow
    const G = world.ground, K = world.kind, DEP = world.depth, WSHADE = world.wshade
    const wt = this.waterTile, dt = this.dapTile
    const t = view.time
    const flow = Math.floor(t * 16)
    const dapX = Math.floor(t * 2.2), dapY = Math.floor(t * 1.4)
    for (let Y = 0; Y < H; Y++) {
      const ry = (Y + 0.5 - oy) / SQUASH
      let wx = view.cx + (0.5 - ox) * c - ry * s
      let wy = view.cy + (0.5 - ox) * s + ry * c
      const row = Y * W
      for (let X = 0; X < W; X++, wx += c, wy += s) {
        const xi = Math.floor(wx), yi = Math.floor(wy)
        const i = row + X
        let v: number
        if (xi < 0 || yi < 0 || xi >= WORLD || yi >= WORLD) {
          v = hash2(xi >> 1, yi >> 1, 5) < 0.5 ? C.teal : C.ink
        } else {
          const gi = yi * WORLD + xi
          if (K[gi] === Kind.Water) {
            // depth bands with a narrow (~1px) world-anchored dither seam: no wide stripes to shimmer
            const b = BAYER4[(xi & 3) + (yi & 3) * 4]!
            const d = DEP[gi]! + (b - 7.5) * 2.2
            const wob = Math.floor(Math.sin(yi * 0.21 + t * 2.2) * 1.5)
            const r = wt[((xi + wob) & 127) + (((yi - flow) & 127) << 7)]!
            // deep water: moving dark troughs that widen toward the channel centre (no static band)
            const r2 = wt[(((xi >> 1) + 37) & 127) + (((((yi - flow) >> 2) + 53) & 127) << 7)]!
            v = d < 10 ? C.cyan : d < 50 ? C.sky : C.blue
            if (d > 120 && r2 < (d - 120) * 1.5 + (b - 7.5) * 3) v = C.navy
            // the sun-side (west) bank shades the water under it
            const shade = WSHADE[gi]!
            if (shade && (shade > 1 || b < 8)) v = v === C.cyan ? C.sky : v === C.sky ? C.blue : C.navy
            // flow glints: short streaks along the current; foam flickers on the rim
            if (r > 244 && d >= 10) v = v === C.navy ? C.blue : d > 50 ? C.sky : C.cyan
            if (r > 253 && d < 120 && !shade) v = C.white
            if (d < 6 && r > 200 && !shade) v = C.white
          } else {
            v = G[gi]!
          }
        }
        const sv = S[i]!
        if (sv) {
          // sunflecks: light leaking through the canopy into its shadow
          // sunflecks only inside the core of a canopy shadow: an unshadowed spot with a bright heart
          const dp = sv === 2 ? dt[((xi + dapX) & 127) + (((yi + dapY) & 127) << 7)]! : 0
          if (dp > 214) v = LIGHTER[v]!
          else if (dp < 196 || (dp < 204 && BAYER4[(xi & 3) + (yi & 3) * 4]! < 8)) v = DARKER[v]!
        }
        id[i] = v
      }
    }
  }

  // Ground-plane danger markers: goblin swing wedge, wolf lunge lane, slime landing ring.
  // The fill sweeps outward with windup progress; the rim is a crisp red/gold dash.
  private drawTelegraphs(sc: Scene, view: View, ox: number, oy: number, c: number, s: number) {
    const id = this.idx
    const hero = sc.hero
    for (const e of sc.enemies) {
      if (e.dead) continue
      let k = 0, kind = 0
      if (e.type === 'goblin' && e.state === 'windup') { k = e.stateT / 0.45; kind = 1 } else if (e.type === 'wolf' && e.state === 'crouch') { k = e.stateT / 0.38; kind = 2 } else if (e.type === 'slime' && e.state === 'crouch') { k = e.stateT / 0.28; kind = 3 }
      if (!kind) continue
      k = Math.min(1, k)
      const fx = Math.cos(e.facing), fy = Math.sin(e.facing)
      let cx = e.x, cy = e.y, R = 27
      if (kind === 2) { cx = e.x + fx * 38; cy = e.y + fy * 38; R = 42 }
      if (kind === 3) {
        const d = Math.hypot(hero.x - e.x, hero.y - e.y) || 1
        const reach = Math.min(90, d * 2.2 + 20) * 0.5
        cx = e.x + (hero.x - e.x) / d * reach
        cy = e.y + (hero.y - e.y) / d * reach
        R = 11
      }
      // screen bbox of the world circle (cx,cy,R)
      const dx0 = cx - view.cx, dy0 = cy - view.cy
      const scx = ox + dx0 * c + dy0 * s, scy = oy + (-dx0 * s + dy0 * c) * SQUASH
      const X0 = Math.max(0, Math.floor(scx - R - 1)), X1 = Math.min(W - 1, Math.ceil(scx + R + 1))
      const Y0 = Math.max(0, Math.floor(scy - R * SQUASH - 1)), Y1 = Math.min(H - 1, Math.ceil(scy + R * SQUASH + 1))
      const pulse = Math.floor(view.time * 12) % 2
      for (let Y = Y0; Y <= Y1; Y++) {
        const ry = (Y + 0.5 - oy) / SQUASH
        for (let X = X0; X <= X1; X++) {
          const rx = X + 0.5 - ox
          const wx = view.cx + rx * c - ry * s, wy = view.cy + rx * s + ry * c
          // f: 0..1 normalised distance along the shape; edge: distance to the rim (world px)
          let f = 2, edge = 99
          if (kind === 1) {
            const vx = wx - e.x, vy = wy - e.y
            const d = Math.hypot(vx, vy)
            const rel = Math.abs(Math.atan2(vx * fy - vy * fx, vx * fx + vy * fy))
            if (d < R && rel < 1.3) {
              f = d / R
              edge = Math.min(R - d, (1.3 - rel) * d)
            }
          } else if (kind === 2) {
            const vx = wx - e.x, vy = wy - e.y
            const along = vx * fx + vy * fy, side = Math.abs(-vx * fy + vy * fx)
            if (along > 4 && along < 78 && side < 5) {
              f = (along - 4) / 74
              edge = Math.min(5 - side, 78 - along)
            }
          } else {
            const d = Math.hypot(wx - cx, wy - cy)
            if (d < R) {
              f = 1 - d / R
              edge = R - d
            }
          }
          if (f > 1) continue
          const i = Y * W + X
          const bay = BAYER4[(X & 3) + (Y & 3) * 4]!
          if (edge < 1.1) id[i] = (pulse && k > 0.6) ? C.yellow : C.red
          else if (f < k) id[i] = bay < 8 ? (k > 0.8 ? C.amber : C.rust) : DARKER[id[i]!]!
          else if (bay < 3) id[i] = DARKER[id[i]!]!
        }
      }
    }
  }

  private blit(sp: Sprite, sx: number, sy: number, xray = false, shade = 0) {
    const x0 = Math.round(sx - sp.ax), y0 = Math.round(sy - sp.ay)
    const id = this.idx, ly = this.layer
    for (let y = 0; y < sp.h; y++) {
      const Y = y0 + y
      if (Y < 0 || Y >= H) continue
      for (let x = 0; x < sp.w; x++) {
        const v = sp.px[y * sp.w + x]!
        if (v === TRANSPARENT) continue
        const X = x0 + x
        if (X < 0 || X >= W) continue
        const i = Y * W + X
        // x-ray: keep every other pixel of the actor already drawn behind this prop
        if (xray && ly[i] === 2 && ((X + Y) & 1)) continue
        id[i] = shade === 2 ? SHADE[SHADE[v]!]! : shade === 1 ? SHADE[v]! : v
        ly[i] = 1
      }
    }
  }

  private blitScratch(ax: number, ay: number, sx: number, sy: number, dither: boolean) {
    const sc = this.scratch
    const x0 = Math.round(sx - ax), y0 = Math.round(sy - ay)
    const id = this.idx, ly = this.layer
    for (let y = 0; y < sc.h; y++) {
      const Y = y0 + y
      if (Y < 0 || Y >= H) continue
      for (let x = 0; x < sc.w; x++) {
        const v = sc.px[y * sc.w + x]!
        if (v === TRANSPARENT) continue
        const X = x0 + x
        if (X < 0 || X >= W) continue
        if (dither && ((X + Y) & 1)) continue
        const i = Y * W + X
        id[i] = v
        ly[i] = 2
      }
    }
  }

  // Live actors: composite all parts into one z-buffered scratch, outline once, blit.
  private drawActor(sc: Scene, a: Actor, sx: number, sy: number, cam: number, light: [number, number, number], view: View) {
    const S = this.scratch
    clearScratch(S)
    const AX = 66, AY = 100
    // slimes have no gameplay facing while idle: always look at the hero
    const face = a.type === 'slime' && a.state !== 'leap' ? Math.atan2(sc.hero.y - a.y, sc.hero.x - a.x) : a.facing
    const yaw = Math.atan2(-Math.cos(face), Math.sin(face))
    const ang = yaw - cam
    let { spacing, foot } = squashScales(a, sc.s.squash)
    // render-only life (never touches the sim): idle breathing, slime jiggle, footfall bob
    const settled = spacing === 1
    let bob = 0
    if (settled && a.type === 'slime' && a.state === 'idle') {
      const j = Math.sin(view.time * 7 + a.id * 1.9) * 0.07
      spacing = 1 - j
      foot = 1 + j * 0.5
    } else if (settled && a.type === 'hero' && a.state === 'idle') {
      spacing = Math.sin(view.time * 2.6) > 0.3 ? 0.97 : 1
    }
    if (a.type === 'hero' ? a.state === 'run' : a.state === 'chase' || a.state === 'circle') {
      bob = Math.round(Math.abs(Math.sin(a.walk * Math.PI)) * 1.4)
    }
    const tellK = a.type === 'goblin' && a.state === 'windup'
      ? a.stateT / 0.45
      : a.type === 'wolf' && a.state === 'crouch'
        ? a.stateT / 0.38
        : a.type === 'slime' && a.state === 'crouch' ? a.stateT / 0.28 : 0
    const tell = tellK > 0.55 && Math.floor(a.stateT * 22) % 3 === 0
    const flash = a.flashT > 0 ? C.white : a.tintT > 0 ? C.salmon : tell ? C.gold : undefined
    const common = { light, spacing, foot, flash, reveal: a.spawnT < 1 ? a.spawnT : undefined }
    const zBase = a.z + bob
    const stepOf = (w: number) => {
      const v = Math.sin(w * Math.PI / 2)
      return Math.round(v * 2) / 2
    }
    if (a.type === 'hero') {
      this.drawHero(sc, a, sx, sy, cam, view)
      return
    }
    if (a.type === 'slime') {
      renderPart(S, this.slimeModel, { ...common, angle: ang, ox: AX, oy: AY, zBase })
    } else if (a.type === 'goblin') {
      const body = this.gobModel(a.state === 'chase' ? stepOf(a.walk) : 0)
      renderPart(S, body, { ...common, angle: ang, ox: AX, oy: AY, zBase })
      let beta = -0.5, cz = 7
      if (a.state === 'windup') {
        beta = -0.5 - 1.9 * Math.min(1, a.stateT / 0.25)
        cz = 9
      } else if (a.state === 'swing') {
        beta = -2.4 + 3.4 * Math.min(1, a.stateT / 0.12)
        cz = 7
      } else if (a.state === 'recover') beta = 1.0
      const cy2 = ang - beta
      // club grip sits in the right hand (local +x, forward), which turns with the body
      const ca = Math.cos(ang), sa = Math.sin(ang)
      const hlx = 6 * foot * WORLD_SCALE, hly = 4 * foot * WORLD_SCALE
      const hx = hlx * ca - hly * sa, hy = hlx * sa + hly * ca
      renderPart(S, this.clubModel, { ...common, angle: cy2, ox: AX + hx, oy: AY + hy * SQUASH, zBase: zBase + cz * spacing * WORLD_SCALE, spacing: 1, foot: 1 })
    } else {
      const crouch = a.state === 'crouch' ? 2 : 0
      const body = this.wolfModel(a.state === 'circle' || a.state === 'lunge' ? stepOf(a.walk) : 0, crouch)
      renderPart(S, body, { ...common, angle: ang, ox: AX, oy: AY, zBase })
    }
    if (a.stunT > 0 && !flash) {
      // stunned: shake the stack a pixel
    }
    outline(S, OUTLINE)
    if (!flash) rimLight(S)
    this.blitScratch(AX, AY, sx, sy, false)
  }

  // Held frame + angle bucket + light octant + draw height for the hero right now.
  private heroFrame(sc: Scene, a: Actor, cam: number) {
    const yaw = Math.atan2(-Math.cos(a.facing), Math.sin(a.facing))
    const an = heroAnim(a, sc.hc, sc.s.squash)
    const fr = this.heroBank.at(an.clip, an.tick)
    return { fr, an, bucket: bucketOf(yaw - cam), c8: cam8Of(cam), z: (an.z ?? a.z) + fr.lift }
  }

  // The hero is a rig: pick the held frame for his state, fetch the baked (pose, angle) sprite.
  private drawHero(sc: Scene, a: Actor, sx: number, sy: number, cam: number, view: View) {
    const hc = sc.hc, bank = this.heroBank
    const { fr, an, bucket, c8, z } = this.heroFrame(sc, a, cam)
    if (bank.uid * 1024 + bucket * 8 + c8 !== this.heroPrime) {
      this.heroPrime = bank.uid * 1024 + bucket * 8 + c8
      bank.prime(bucket, c8)
    }
    const look = GFX.heroLook(sc, view.realTime)
    const sp = bank.sprite(fr, bucket, c8, sc.s.smear)
    const y = sy - z
    const clipY = a.state === 'fall' ? Math.round(sy) + 1 : H
    if (a.state === 'roll') {
      // two cool afterimages trail the tumble
      const k = Math.min(1, a.stateT / 0.4)
      const rc = Math.cos(cam), rs = Math.sin(cam)
      const fx = Math.cos(a.facing), fy = Math.sin(a.facing)
      const ex = fx * rc + fy * rs, ey = (-fx * rs + fy * rc) * SQUASH
      for (const g of [2, 1]) {
        if (k < g * 0.12) continue
        const glide = hc.rollId >= 0 // Owlwing Mantle: pale feather-light afterimages
        this.blitSprite(sp, sx - ex * g * 9, y - ey * g * 9, glide ? (g === 2 ? C.grey1 : C.white) : g === 2 ? C.blue : C.sky, true, clipY)
      }
    }
    const flash = a.flashT > 0 ? C.white : a.tintT > 0 ? C.salmon : look.fill
    const blink = hc.iframes > 0 && a.state !== 'roll' && a.state !== 'claim' && a.state !== 'release' && Math.floor(view.realTime * 20) % 2 === 0
    if (look.equipFrom >= 0) {
      // gear assembling bottom-to-top: the new loadout below the scan line, the old one above it
      const cut = Math.round(y - look.cut * 66)
      const old = heroBank(look.equipFrom)
      this.blitSprite(old.sprite(old.at(an.clip, an.tick), bucket, c8, sc.s.smear), sx, y, flash, blink, Math.min(clipY, cut))
      this.blitSprite(sp, sx, y, flash, blink, clipY, look.outline, cut)
    } else this.blitSprite(sp, sx, y, flash, blink, clipY, look.outline)
    if (this.fxApi) GFX.heroFx(sc, this.fxApi, { bank, fr, bucket, sx, sy: y })
  }

  // Actor-layer sprite blit: optional flat fill (hit flash / afterimage), i-frame dither, and a
  // clip line (sinking into water).
  private blitSprite(sp: Sprite, sx: number, sy: number, fill: number, dither: boolean, clipY: number, outlineColor = -1, clipTop = 0) {
    const x0 = Math.round(sx - sp.ax), y0 = Math.round(sy - sp.ay)
    const id = this.idx, ly = this.layer
    for (let y = 0; y < sp.h; y++) {
      const Y = y0 + y
      if (Y < 0 || Y >= H || Y >= clipY || Y < clipTop) continue
      for (let x = 0; x < sp.w; x++) {
        const v = sp.px[y * sp.w + x]!
        if (v === TRANSPARENT) continue
        const X = x0 + x
        if (X < 0 || X >= W) continue
        if (dither && ((X + Y) & 1)) continue
        const i = Y * W + X
        if (v !== OUTLINE) id[i] = fill >= 0 ? fill : v
        else if (outlineColor < 0) id[i] = v
        else {
          // glow only the silhouette edge (ink eyes and inner lines stay ink)
          const p = sp.px, k = y * sp.w + x
          const edge = x === 0 || y === 0 || x === sp.w - 1 || y === sp.h - 1
            || p[k - 1] === TRANSPARENT || p[k + 1] === TRANSPARENT || p[k - sp.w] === TRANSPARENT || p[k + sp.w] === TRANSPARENT
          id[i] = edge ? outlineColor : v
        }
        ly[i] = 2
      }
    }
  }

  // Pollen / firefly motes drifting in the air: a wrapping world-space window around the
  // camera, so they parallax correctly under rotation. Pure render-side (no sim RNG).
  private drawMotes(view: View, toScreen: (x: number, y: number) => { x: number, y: number }) {
    const id = this.idx, ly = this.layer
    const T = 240, t = view.time
    for (let k = 0; k < 30; k++) {
      const bx = hash2(k, 1, 77) * T, by = hash2(k, 2, 77) * T
      const wx = view.cx - T / 2 + ((((bx + Math.sin(t * 0.3 + k) * 10 - view.cx) % T) + T) % T)
      const wy = view.cy - T / 2 + ((((by + t * 3 + Math.cos(t * 0.23 + k * 2) * 8 - view.cy) % T) + T) % T)
      const tw = Math.sin(t * (1.3 + hash2(k, 4, 77)) + k * 1.7)
      if (tw < -0.1) continue
      const q = toScreen(wx, wy)
      const X = Math.round(q.x), Y = Math.round(q.y - 14 - hash2(k, 3, 77) * 22 - Math.sin(t * 0.8 + k) * 3)
      if (X < 1 || Y < 1 || X >= W - 1 || Y >= H - 1) continue
      const i = Y * W + X
      id[i] = tw > 0.6 ? C.cream : C.yellow
      ly[i] = 1
      if (tw > 0.85) {
        id[i - 1] = id[i + 1] = id[i - W] = id[i + W] = C.gold
      }
    }
  }

  private drawParticles(ps: Particle[], toScreen: (x: number, y: number) => { x: number, y: number }) {
    const id = this.idx, ly = this.layer
    const plot = (X: number, Y: number, v: number) => {
      X = Math.round(X)
      Y = Math.round(Y)
      if (X < 0 || Y < 0 || X >= W || Y >= H) return
      id[Y * W + X] = v
      ly[Y * W + X] = 2
    }
    for (const p of ps) {
      const q = toScreen(p.x, p.y)
      const X = q.x, Y = q.y - p.z
      const k = p.life / p.max
      switch (p.kind) {
        case PK.Spark: {
          plot(X, Y, p.color)
          plot(X - p.vx * 0.012, Y - p.vy * 0.009 + p.vz * 0.01, k > 0.5 ? p.color : C.amber)
          break
        }
        case PK.Dust:
          if (k < 0.35 && BAYER4[(Math.round(X) & 3) + (Math.round(Y) & 3) * 4]! < 8) break
          plot(X, Y, p.color)
          if (p.size > 1) {
            plot(X + 1, Y, p.color)
            plot(X, Y - 1, p.color)
          }
          break
        case PK.Leaf:
          plot(X, Y, p.color)
          if (Math.sin(p.phase) > 0) plot(X + 1, Y, DARKER[p.color]!)
          break
        case PK.Chunk:
        case PK.Splash:
        case PK.Ember:
          plot(X, Y, p.color)
          if (p.size > 1) {
            plot(X + 1, Y, p.color)
            plot(X, Y + 1, DARKER[p.color]!)
            plot(X + 1, Y + 1, DARKER[p.color]!)
          }
          break
        case PK.Ring: {
          const rad = p.size * (1 - k * k)
          const n = Math.ceil(rad * 6)
          for (let j = 0; j < n; j++) {
            if (k < 0.4 && j % 2) continue
            const a = j / n * Math.PI * 2
            plot(X + Math.cos(a) * rad, Y + Math.sin(a) * rad * SQUASH, p.color)
          }
          break
        }
      }
    }
  }

  private drawHud(sc: Scene, view: View) {
    const u = this.ui
    // hearts
    const heart = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000']
    for (let i = 0; i < sc.hero.maxHp; i++) {
      const full = i < sc.hero.hp
      const bx = 6 + i * 9, by = 6
      for (let y = -1; y <= 6; y++) {
        for (let x = -1; x <= 7; x++) {
          const on = (yy: number, xx: number) => heart[yy]?.[xx] === '1'
          const X = bx + x, Y = by + y
          if (on(y, x)) {
            let v = full ? C.red : C.navy
            if (full && (y === 1 && (x === 1 || x === 2))) v = C.salmon
            if (full && y >= 3) v = C.crimson
            if (!full && y <= 1) v = C.grey4
            u[Y * W + X] = v
          } else if (on(y - 1, x) || on(y + 1, x) || on(y, x - 1) || on(y, x + 1)) u[Y * W + X] = C.ink
        }
      }
    }
    const right = `WAVE ${sc.wave}   KILLS ${sc.kills}`
    drawText(u, W, H, right, W - 6 - textWidth(right), 7, C.cream, C.ink)
    if (sc.banner && sc.banner.t < 1.8) {
      const k = sc.banner.t
      const tw = textWidth(sc.banner.text, 2)
      const slide = k < 0.2 ? (1 - k / 0.2) * 20 : 0
      if (!(k > 1.5 && Math.floor(k * 16) % 2)) drawText(u, W, H, sc.banner.text, W / 2 - tw / 2 - slide, 34, C.gold, C.ink, 2)
    }
    let py = H - 12
    for (const p of sc.pops) {
      if (p.t > 1.2) continue
      drawText(u, W, H, p.text, 6, py - Math.min(4, p.t * 30), p.color, C.ink)
      py -= 8
    }
    if (sc.over && sc.overT > 0.5) {
      const t1 = 'FALLEN'
      drawText(u, W, H, t1, W / 2 - textWidth(t1, 4) / 2, H / 2 - 24, C.red, C.ink, 4)
      const t2 = `WAVE ${sc.wave}  -  ${sc.kills} FOES`
      drawText(u, W, H, t2, W / 2 - textWidth(t2) / 2, H / 2 + 4, C.cream, C.ink)
      if (Math.floor(view.realTime * 2) % 2 === 0) {
        const t3 = 'PRESS R TO RISE AGAIN'
        drawText(u, W, H, t3, W / 2 - textWidth(t3) / 2, H / 2 + 18, C.gold, C.ink)
      }
    }
    if (sc.feel.s.slowMo) drawText(u, W, H, 'SLOW 0.25X', W - 6 - textWidth('SLOW 0.25X'), 16, C.cyan, C.ink)
  }

  // Light shafts: soft diagonal bands of warm light falling from the north-west canopy gaps,
  // quantised to 3 dithered levels so they stay pixel-crisp. They follow the world as the
  // camera turns (band phase is driven by camera position + angle) and breathe slowly.
  private shaftU = new Float32Array(0)
  // while the camera is pushed in, the HUD is composited separately so it stays at 1:1
  private uiLow: HTMLCanvasElement | null = null
  private uiImg: ImageData | null = null
  private post(view: View, cam: number, split = false) {
    const id = this.idx, u = this.ui, out = this.rgba, g = this.graded, vg = this.vig
    let uo: Uint8ClampedArray | null = null
    if (split) {
      if (!this.uiLow) this.uiLow = document.createElement('canvas')
      if (!this.uiImg || this.uiImg.width !== W || this.uiImg.height !== H) {
        this.uiLow.width = W
        this.uiLow.height = H
        this.uiImg = this.uiLow.getContext('2d')!.createImageData(W, H)
      }
      uo = this.uiImg.data
    }
    const L = W + H
    if (this.shaftU.length !== L) this.shaftU = new Float32Array(L)
    const su = this.shaftU
    const drift = view.cx * 0.55 + view.cy * 0.35 + cam * 60
    for (let k = 0; k < L; k++) {
      const x = k + drift
      const v = Math.sin(x * 0.045) * 0.5 + Math.sin(x * 0.019 + 1.7) * 0.6 + Math.sin(x * 0.083 + view.time * 0.4) * 0.25
      su[k] = Math.max(0, v - 0.55) * 2.2
    }
    for (let i = 0, o = 0; i < id.length; i++, o += 4) {
      const ui = u[i]!
      if (uo) {
        if (ui !== TRANSPARENT) {
          uo[o] = g[ui * 3]!
          uo[o + 1] = g[ui * 3 + 1]!
          uo[o + 2] = g[ui * 3 + 2]!
          uo[o + 3] = 255
        } else uo[o + 3] = 0
      }
      if (ui !== TRANSPARENT && !uo) {
        out[o] = g[ui * 3]!
        out[o + 1] = g[ui * 3 + 1]!
        out[o + 2] = g[ui * 3 + 2]!
      } else {
        const v = id[i]! * 3, k = vg[i]!
        const X = i % W, Y = (i / W) | 0
        // band coordinate runs along the sun direction (down-right on screen)
        let sh = su[(X + ((Y * 0.6) | 0)) % L]! * (1.15 - Y / H * 0.7)
        sh = sh + (BAYER4[(X & 3) + (Y & 3) * 4]! / 16 - 0.5) * 0.5
        const lvl = sh > 0.9 ? 2 : sh > 0.35 ? 1 : 0
        // multiplicative warm lift: bright surfaces glow, deep shade stays clean (no muddy wash)
        const m = 1 + lvl * 0.09
        out[o] = g[v]! * k * m + lvl * 4
        out[o + 1] = g[v + 1]! * k * (1 + lvl * 0.075) + lvl * 3
        out[o + 2] = g[v + 2]! * (k * 0.9 + 0.1) * (1 + lvl * 0.01)
      }
      out[o + 3] = 255
    }
    this.img.data.set(out)
    this.lowCtx.putImageData(this.img, 0, 0)
    if (uo) this.uiLow!.getContext('2d')!.putImageData(this.uiImg!, 0, 0)
  }

  private present(display: HTMLCanvasElement, zoom: number, cine: { k: number, x: number, y: number } = { k: 0, x: 0, y: 0 }) {
    const ctx = display.getContext('2d')!
    const dw = display.width, dh = display.height
    const scale = this.scale
    const ow = W * scale, oh = H * scale
    const x = Math.floor((dw - ow) / 2), y = Math.floor((dh - oh) / 2)
    ctx.imageSmoothingEnabled = false
    ctx.fillStyle = '#181425'
    ctx.fillRect(0, 0, dw, dh)
    const zp = zoom > 0 ? Math.round(zoom * zoom * 7) : 0
    const zy = Math.round(zp * H / W)
    if (cine.k > 0) {
      // cinematic push-in on a focus point; at k = 1 one art pixel is exactly (scale + 1) device px
      const f = 1 + cine.k / scale
      const cw = W / f - zp * 2, chh = H / f - zy * 2
      const cx = Math.max(0, Math.min(W - cw, Math.round(cine.x - cw / 2))), cy = Math.max(0, Math.min(H - chh, Math.round(cine.y - chh / 2)))
      ctx.drawImage(this.low, cx, cy, cw, chh, x, y, ow, oh)
      if (this.uiLow) ctx.drawImage(this.uiLow, 0, 0, W, H, x, y, ow, oh)
      return
    }
    ctx.drawImage(this.low, zp, zy, W - zp * 2, H - zy * 2, x, y, ow, oh)
  }
}
