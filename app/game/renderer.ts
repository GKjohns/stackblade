// Palette-indexed software renderer: ground pass (water, projected shadows, sunflecks),
// y-sorted stacks (baked props + live actors), particles, post (impact frames, grade, vignette).
import { Baker, camLight, camShadowDir, SWAY_FRAMES } from './bake'
import { squashScales, type Actor } from './actors'
import { drawText, textWidth } from './font'
import type { HeroCtl } from './hero'
import { SWINGS } from './hero'
import * as M from './models'
import { C, DARKER, gradedPalette, LIGHTER, OUTLINE, SHADE, TRANSPARENT } from './palette'
import { PK, type Particle } from './particles'
import { BAYER4, hash2, vnoise } from './rng'
import { clearScratch, makeScratch, outline, renderPart, SQUASH, type Sprite } from './stack'
import type { VoxelModel } from './voxel'
import { Kind, WORLD, type Prop, type World } from './world'
import type { Feel, FeelSettings } from './feel'
import type { DamageNumber, DebugPop } from './ctx'

// Logical buffer size: ~384x216, adjusted so an integer upscale fills the display exactly.
let W = 384
let H = 216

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
}

const DRAW_PROP = 0, DRAW_ACTOR = 1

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
  scratch = makeScratch(110, 110)
  low: HTMLCanvasElement
  lowCtx: CanvasRenderingContext2D
  img: ImageData
  waterTile = new Uint8Array(128 * 128)
  dapTile = new Uint8Array(128 * 128)
  heroModels = new Map<string, VoxelModel>()
  swordModel = M.sword()
  clubModel = M.club()
  slimeModel = M.slime(0)
  gobModels = new Map<number, VoxelModel>()
  wolfModels = new Map<string, VoxelModel>()
  heroBox = { x0: 0, y0: 0, x1: 0, y1: 0 }

  constructor() {
    this.low = document.createElement('canvas')
    this.lowCtx = this.low.getContext('2d')!
    this.img = this.lowCtx.createImageData(1, 1)
    this.resize(384, 216)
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
    const scale = Math.max(1, Math.round(Math.min(dw / 384, dh / 216)))
    this.scale = scale
    this.resize(Math.ceil(dw / scale), Math.ceil(dh / scale))
  }

  private registerProps() {
    const b = this.baker
    for (let v = 0; v < 3; v++) b.add(`oak${v}`, { model: M.oakTree(v + 1), swayAmp: 1.6, swayFrom: 0.45, shadow: true })
    for (let v = 0; v < 2; v++) b.add(`birch${v}`, { model: M.birchTree(v + 1), swayAmp: 1.8, swayFrom: 0.5, shadow: true })
    for (let v = 0; v < 2; v++) b.add(`pine${v}`, { model: M.pineTree(v + 3), swayAmp: 1.2, swayFrom: 0.3, shadow: true })
    for (let v = 0; v < 3; v++) b.add(`bush${v}`, { model: M.bush(v + 1), swayAmp: 0.6, swayFrom: 0.3, shadow: true })
    for (let v = 0; v < 3; v++) b.add(`rock${v}`, { model: M.rock(v + 1), swayAmp: 0, swayFrom: 0, shadow: true })
    for (let v = 0; v < 2; v++) b.add(`rockB${v}`, { model: M.rock(v + 5, true), swayAmp: 0, swayFrom: 0, shadow: true })
    for (let v = 0; v < 2; v++) b.add(`stone${v}`, { model: M.steppingStone(v + 1), swayAmp: 0, swayFrom: 0, shadow: true })
    for (let v = 0; v < 4; v++) b.add(`tuft${v}`, { model: M.grassTuft(v + 1), swayAmp: 1.2, swayFrom: 0, outlineColor: C.teal, shadow: false })
    for (let v = 0; v < 2; v++) b.add(`flower${v}`, { model: M.grassTuft(v + 7, v + 1), swayAmp: 1.2, swayFrom: 0, outlineColor: C.teal, shadow: false })
    for (let v = 0; v < 2; v++) b.add(`shroom${v}`, { model: M.mushrooms(v + 1), swayAmp: 0, swayFrom: 0, shadow: true })
    b.add('log0', { model: M.log(1), swayAmp: 0, swayFrom: 0, shadow: true })
  }

  heroModel(step: number, crouch: number) {
    const k = `${step}|${crouch}`
    let m = this.heroModels.get(k)
    if (!m) this.heroModels.set(k, m = M.hero(step, crouch))
    return m
  }

  gobModel(step: number) {
    let m = this.gobModels.get(step)
    if (!m) this.gobModels.set(step, m = M.goblin(step))
    return m
  }

  wolfModel(step: number, crouch: number) {
    const k = `${step}|${crouch}`
    let m = this.wolfModels.get(k)
    if (!m) this.wolfModels.set(k, m = M.wolf(step, crouch))
    return m
  }

  // ---------------------------------------------------------------- frame
  render(sc: Scene, view: View, display: HTMLCanvasElement | null) {
    if (display) this.fitDisplay(display.width, display.height)
    const { feel } = sc
    const sh = feel.shake()
    const ang = view.angle + sh.roll
    const c = Math.cos(ang), s = Math.sin(ang)
    const ox = W / 2 + sh.x, oy = H * 0.57 + sh.y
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

    // ---- gather drawables
    type D = { kind: number, ry: number, sx: number, sy: number, prop?: Prop, actor?: Actor }
    const list: D[] = []
    const R2 = 330 * 330
    for (const p of sc.world.props) {
      const dx = p.x - view.cx, dy = p.y - view.cy
      if (dx * dx + dy * dy > R2) continue
      const q = toScreen(p.x, p.y)
      if (q.x < -50 || q.x > W + 50 || q.y < -30 || q.y > H + 100) continue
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
      if (d.kind === DRAW_PROP) {
        const p = d.prop!
        const e = this.baker.get(`${p.type}${p.variant}`, bucket, 0)
        if (e.shadow) this.stampShadow(e.shadow, d.sx, d.sy)
      } else {
        const a = d.actor!
        if (a.state === 'fall' || a.spawnT < 0.3) continue
        const [sx2, sy2] = camShadowDir(ang)
        const rr = a.r * (a.type === 'wolf' ? 1.15 : 1.05) * Math.max(0.55, 1 - a.z / 40)
        this.blobShadow(d.sx + sx2 * 3, d.sy + sy2 * 3 * SQUASH, rr, rr * SQUASH * (a.type === 'wolf' ? 1.3 : 1))
      }
    }

    // ---- ground pass
    this.groundPass(sc.world, view, ox, oy, c, s)
    this.drawTelegraphs(sc, view, ox, oy, c, s)

    // ---- stacks, back to front
    const hero = sc.hero
    const hq = toScreen(hero.x, hero.y)
    this.heroBox = { x0: hq.x - 11, y0: hq.y - 38 - hero.z, x1: hq.x + 11, y1: hq.y + 4 }
    for (const d of list) {
      if (d.kind === DRAW_PROP) {
        const p = d.prop!
        const key = `${p.type}${p.variant}`
        const e = this.baker.get(key, bucket, swayPh(p))
        const tall = p.type === 'oak' || p.type === 'birch' || p.type === 'pine' || p.type === 'bush' || p.type === 'rockB'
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
    this.post(view, ang)
    if (display) this.present(display, feel.zoom)
  }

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
      if (e.type === 'goblin' && e.state === 'windup') { k = e.stateT / 0.45; kind = 1 }
      else if (e.type === 'wolf' && e.state === 'crouch') { k = e.stateT / 0.38; kind = 2 }
      else if (e.type === 'slime' && e.state === 'crouch') { k = e.stateT / 0.28; kind = 3 }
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
    const b = this.heroBox
    for (let y = 0; y < sp.h; y++) {
      const Y = y0 + y
      if (Y < 0 || Y >= H) continue
      const xr = xray && Y >= b.y0 - 3 && Y <= b.y1 + 2
      for (let x = 0; x < sp.w; x++) {
        const v = sp.px[y * sp.w + x]!
        if (v === TRANSPARENT) continue
        const X = x0 + x
        if (X < 0 || X >= W) continue
        if (xr && X >= b.x0 - 3 && X <= b.x1 + 3 && ((X + Y) & 1)) continue
        const i = Y * W + X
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
    const AX = 55, AY = 80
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
    const tellK = a.type === 'goblin' && a.state === 'windup' ? a.stateT / 0.45
      : a.type === 'wolf' && a.state === 'crouch' ? a.stateT / 0.38
        : a.type === 'slime' && a.state === 'crouch' ? a.stateT / 0.28 : 0
    const tell = tellK > 0.55 && Math.floor(a.stateT * 22) % 3 === 0
    const flash = a.flashT > 0 ? C.white : a.tintT > 0 ? C.salmon : tell ? C.gold : undefined
    const common = { light, spacing, foot, flash, reveal: a.spawnT < 1 ? a.spawnT : undefined }
    let zBase = a.z + bob
    let clip = false
    if (a.state === 'fall') {
      zBase = a.z
      clip = true
    }
    const stepOf = (w: number) => {
      const v = Math.sin(w * Math.PI / 2)
      return Math.round(v * 2) / 2
    }
    if (a.type === 'hero') {
      const hc = sc.hc
      const roll = a.state === 'roll'
      const body = this.heroModel(roll ? 0 : a.state === 'run' ? stepOf(a.walk) : 0, roll ? 3 : 0)
      if (roll) {
        // dodge reads as a dash: tucked body hops low, two cool afterimages trail behind it
        const k = Math.min(1, a.stateT / 0.4)
        const rc = Math.cos(cam), rs = Math.sin(cam)
        const fx = Math.cos(a.facing), fy = Math.sin(a.facing)
        const ex = fx * rc + fy * rs, ey = (-fx * rs + fy * rc) * SQUASH
        for (const g of [2, 1]) {
          if (k < g * 0.12) continue
          clearScratch(S)
          renderPart(S, body, { ...common, flash: g === 2 ? C.blue : C.sky, angle: ang, ox: AX, oy: AY, zBase, squash: SQUASH })
          this.blitScratch(AX, AY, sx - ex * g * 8, sy - ey * g * 8, true)
        }
        clearScratch(S)
        zBase += Math.sin(k * Math.PI) * 4
      }
      const spin = 0
      // sword pivot orbits the body along the blade direction
      const bl = a.state === 'attack' || a.state === 'idle' || a.state === 'run' ? hc.bladeAngle : 1.2
      const handR = 5.5
      const bladeYaw = ang + bl // blade world angle = facing + bl
      // grip: in the right glove at rest; swung out along the blade (arm extended) while attacking
      let hx = -Math.sin(bladeYaw) * handR, hy = Math.cos(bladeYaw) * handR
      if (a.state !== 'attack') {
        const ca = Math.cos(ang), sa = Math.sin(ang)
        hx = 5 * ca - 2 * sa
        hy = 5 * sa + 2 * ca
      }
      const swingZ = a.state === 'attack' ? 10 : 7
      const drawSword = !roll && a.state !== 'fall' && a.state !== 'dead'
      renderPart(S, body, { ...common, angle: ang + spin, ox: AX, oy: AY, zBase, squash: SQUASH })
      if (drawSword) {
        renderPart(S, this.swordModel, {
          ...common, angle: bladeYaw, ox: AX + hx * foot, oy: AY + hy * SQUASH * foot, zBase: zBase + swingZ * spacing,
          spacing: 1, foot: 1
        })
      }
      if (clip) this.clipBelow(AY, a.z)
      outline(S, OUTLINE)
      if (!flash) this.rimLight()
      const blink = sc.hc.iframes > 0 && a.state !== 'roll' && Math.floor(view.realTime * 20) % 2 === 0
      this.blitScratch(AX, AY, sx, sy, blink)
      if (sc.s.smear) this.drawSmear(sc, a, sx, sy, cam)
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
      const hlx = 6 * foot, hly = 4 * foot
      const hx = hlx * ca - hly * sa, hy = hlx * sa + hly * ca
      renderPart(S, this.clubModel, { ...common, angle: cy2, ox: AX + hx, oy: AY + hy * SQUASH, zBase: zBase + cz * spacing, spacing: 1, foot: 1 })
    } else {
      const crouch = a.state === 'crouch' ? 2 : 0
      const body = this.wolfModel(a.state === 'circle' || a.state === 'lunge' ? stepOf(a.walk) : 0, crouch)
      renderPart(S, body, { ...common, angle: ang, ox: AX, oy: AY, zBase })
    }
    if (a.stunT > 0 && !flash) {
      // stunned: shake the stack a pixel
    }
    outline(S, OUTLINE)
    if (!flash) this.rimLight()
    this.blitScratch(AX, AY, sx, sy, false)
  }

  // Sky rim: the top silhouette edge of an actor catches the light (one step lighter), which
  // separates heads and shoulders from busy ground. Only true silhouette edges (outline above,
  // empty space above that), so eyes and inner lines don't trigger it.
  private rimLight() {
    const S = this.scratch, w = S.w, px = S.px
    for (let i = w * 2; i < px.length; i++) {
      const v = px[i]!
      if (v === TRANSPARENT || v === OUTLINE) continue
      if (px[i - w] === OUTLINE && px[i - 2 * w] === TRANSPARENT) px[i] = LIGHTER[v]!
    }
  }

  private clipBelow(ay: number, z: number) {
    // hide slices that sank below the water line (rows below the ground point)
    const S = this.scratch
    const cut = Math.round(ay + 1)
    for (let y = cut; y < S.h; y++) for (let x = 0; x < S.w; x++) S.px[y * S.w + x] = TRANSPARENT
    void z
  }

  private drawSmear(sc: Scene, a: Actor, sx: number, sy: number, cam: number) {
    const hc = sc.hc
    const id = this.idx, ly = this.layer
    for (const sm of hc.smear) {
      const age = sm.t / 0.05
      const sw = SWINGS[Math.max(0, hc.combo)]!
      const rOut = (sm.big ? sw.reach + 4 : sw.reach) - 2, rIn = rOut - (sm.big ? 12 : 9) * (1 - age * 0.5)
      const lo = Math.min(sm.a0, sm.a1) - 0.08, hi = Math.max(sm.a0, sm.a1) + 0.08
      const span = hi - lo
      for (let r = rIn; r <= rOut; r += 0.7) {
        const steps = Math.max(2, Math.ceil(span * r / 0.7))
        for (let k = 0; k <= steps; k++) {
          const t = lo + span * k / steps
          const wa = a.facing + t
          const wx = Math.cos(wa - cam) * r, wy = Math.sin(wa - cam) * r
          const X = Math.round(sx + wx), Y = Math.round(sy + wy * SQUASH - a.z - 8)
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue
          const edge = (r - rIn) / (rOut - rIn)
          if (age > 0.5 && BAYER4[(X & 3) + (Y & 3) * 4]! < 8) continue
          const i = Y * W + X
          id[i] = edge > 0.72 ? C.white : edge > 0.35 ? C.cyan : C.sky
          ly[i] = 2
        }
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
  private post(view: View, cam: number) {
    const id = this.idx, u = this.ui, out = this.rgba, g = this.graded, vg = this.vig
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
      if (ui !== TRANSPARENT) {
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
  }

  private present(display: HTMLCanvasElement, zoom: number) {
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
    ctx.drawImage(this.low, zp, zy, W - zp * 2, H - zy * 2, x, y, ow, oh)
  }
}
