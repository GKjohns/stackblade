// Palette-indexed software renderer: ground pass (water, projected shadows, sunflecks),
// y-sorted stacks (baked props + live actors), particles, post (impact frames, grade, vignette).
import { Baker, camLight, camShadowDir, SWAY_FRAMES } from './bake'
import type { Actor } from './actors'
import { ENEMY_TYPES, enemyAnim, enemyBank, enemyFacing, deathTicks, type EnemyType } from './enemyAnim'
import { drawText, textWidth } from './font'
import type { HeroCtl } from './hero'
import { heroAnim, heroBank } from './heroAnim'
import { bucketOf, cam8Of } from './rig'
import { C, DARKER, gradedPalette, LIGHTER, OUTLINE, PAL_RGB, SHADE, TRANSPARENT } from './palette'
import { PK, type Particle } from './particles'
import { BAYER4, hash2, vnoise } from './rng'
import { registerProps } from './props'
import { SQUASH, type Sprite } from './stack'
import { PROP_INFO } from './regions/types'
import { DEPTH_LIP, DEPTH_SHELF, DEPTH_WET, Kind, WORLD_H, WORLD_W, type Prop, type World } from './world'
import { DUNK_FADE } from './hero'
import { drawNavHud, MiniMap, type NavState } from './hud'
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
  corpses?: Actor[] // killed enemies playing out their death clip (render only)
  particles: Particle[]
  numbers: DamageNumber[]
  pops: DebugPop[]
  feel: Feel
  s: FeelSettings
  kills: number
  nav?: NavState // region toast, explored regions (hud.ts)
  banner: { text: string, t: number } | null
  over: boolean
  overT: number
  legend?: Legend // legendary gear / charge / shrine state (drawn by fx/gearFx.ts)
}

const DRAW_PROP = 0, DRAW_ACTOR = 1, DRAW_EXTRA = 2

// Retired: props and enemies are authored at native scale now (props/*.ts, the enemy rigs).
// Kept at 1 so anything still multiplying by it is a no-op.
export const WORLD_SCALE = 1

// firefly halo per body colour (default gold)
const HALO: Record<number, number> = { [C.cyan]: C.sky, [C.white]: C.grey1, [C.orange]: C.rust, [C.amber]: C.rust, [C.sky]: C.blue, [C.pink]: C.plum }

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
  low: HTMLCanvasElement
  lowCtx: CanvasRenderingContext2D
  img: ImageData
  waterTile = new Uint8Array(128 * 128)
  dapTile = new Uint8Array(128 * 128)
  get heroBank() { return heroBank() } // the active loadout's rig bank
  private heroPrime = -1
  private enemyPrime = new Map<EnemyType, number>()
  heroBox = { x0: 0, y0: 0, x1: 0, y1: 0 }
  heroWin = { x: 0, y: 0 } // screen centre of the hero's body, for the canopy window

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
    this.glow = new Float32Array(W * H * 3)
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
    registerProps(this.baker)
  }

  // Idle-time prewarm of enemy sprites (the hero's bank is drained by the game loop).
  drainEnemies(budgetMs: number) {
    for (const t of ENEMY_TYPES) enemyBank(t).drain(budgetMs / ENEMY_TYPES.length)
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
    // props come from the spatial hash: only the cells the view can touch
    const R2 = 330 * 330
    sc.world.propGrid.each(view.cx, view.cy, 330, (p) => {
      const dx = p.x - view.cx, dy = p.y - view.cy
      if (dx * dx + dy * dy > R2) return
      const q = toScreen(p.x, p.y)
      if (q.x < -60 || q.x > W + 60 || q.y < -40 || q.y > H + 130) return
      // flat props (bridge decks) lie on the ground: under every actor, whatever the angle
      list.push({ kind: DRAW_PROP, ry: p.flat ? q.ry - 4000 : q.ry, sx: q.x, sy: q.y, prop: p })
    })
    const actors = [sc.hero, ...sc.enemies.filter(e => !e.dead), ...(sc.corpses ?? [])]
    for (const a of actors) {
      const q = toScreen(a.x, a.y)
      // standing on a bridge deck lifts him by its height
      list.push({ kind: DRAW_ACTOR, ry: q.ry + 0.5, sx: q.x, sy: q.y - sc.world.deckLift(a.x, a.y), actor: a })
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
        // enemies cast their real pose too
        const ef = this.enemyFrame(sc, a, ang)
        this.stampShadow(ef.bank.shadow(ef.fr, ef.bucket, ef.c8), d.sx + sx2 * ef.z / 1.6, d.sy + sy2 * ef.z / 1.6 * SQUASH)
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
    this.heroWin = { x: hq.x, y: hq.y - 28 - hero.z }
    for (const d of list) {
      if (d.kind === DRAW_EXTRA) {
        d.extra!.draw(d.sx, d.sy)
      } else if (d.kind === DRAW_PROP) {
        const p = d.prop!
        const key = `${p.type}${p.variant}`
        const e = this.baker.get(key, bucket, swayPh(p))
        const tall = !!PROP_INFO[p.type].tall
        // tall props go see-through exactly where they cover an actor (any actor, not only the
        // hero); one that stands over the hero also thins out in a window around him
        const win = tall && d.ry > hq.ry && this.overlapsHero(e.sprite, d.sx, d.sy)
        this.blit(e.sprite, d.sx, d.sy, tall, p.shade ?? 0, win)
      } else {
        this.drawActor(sc, d.actor!, d.sx, d.sy, ang, light, view)
      }
    }

    // ---- ambient motes, particles + numbers
    this.drawMotes(view, toScreen)
    this.drawAmbient(sc.world, view, toScreen, sc.s.reduceFlashing)
    this.drawFireflies(sc.world, view, toScreen)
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
    // light pools sit out the two-tone impact frame
    this.drawLights(sc.world, view, ox, oy, c, s, sc.s.reduceFlashing, feel.impactLeft > 0 && !feel.impactTint)
    this.post(view, ang, cine.k > 0)
    if (display) this.present(display, feel.zoom, cine)
  }

  private fxApi: GFX.FxApi | null = null
  private mini: MiniMap | null = null
  private miniFor: World | null = null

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
        if (xi < 0 || yi < 0 || xi >= WORLD_W || yi >= WORLD_H) {
          v = hash2(xi >> 1, yi >> 1, 5) < 0.5 ? C.teal : C.ink
        } else {
          const gi = yi * WORLD_W + xi
          const kd = K[gi]!
          const water = kd === Kind.Water || kd >= Kind.Shallow
          const raw = water ? DEP[gi]! : 0
          if (water && raw !== DEPTH_WET) {
            // depth bands with a narrow (~1px) world-anchored dither seam: no wide stripes to shimmer
            const b = BAYER4[(xi & 3) + (yi & 3) * 4]!
            const d = raw + (b - 7.5) * 2.2
            const wob = Math.floor(Math.sin(yi * 0.21 + t * 2.2) * 1.5)
            const r = wt[((xi + wob) & 127) + (((yi - flow) & 127) << 7)]!
            const shade = WSHADE[gi]!
            if (kd === Kind.Shallow) {
              // the shallows read as wadeable: pale, paler toward the bank, the bed showing through
              if (raw === DEPTH_LIP) v = r > 196 ? C.white : r > 70 ? C.cyan : C.sky // foam breaking on the drop-off
              else {
                // pale streaks ride the ripples, thick at the bank and thinning toward the drop-off
                v = d < 10 || r > 150 + d * 2.4 ? C.cyan : C.sky
                if (d < 6 && r > 190) v = C.white
                else if (r > 252) v = C.white
                const hp = hash2(xi, yi, 91)
                if (hp < 0.014) v = hp < 0.006 ? C.grey1 : C.tan
              }
              // the sun-side (west) bank shades the water under it, but never as dark as the channel
              if (shade && (shade > 1 || b < 8)) v = v === C.white ? C.cyan : C.sky
            } else {
              // deep water: a dark shelf line at the drop-off, then moving troughs that take over
              // toward the channel centre (no static band)
              const r2 = wt[(((xi >> 1) + 37) & 127) + (((((yi - flow) >> 2) + 53) & 127) << 7)]!
              if (kd !== Kind.Water) v = raw < 50 ? C.blue : C.navy // under a deck or beside a rail
              else if (raw === DEPTH_SHELF) v = b < 13 ? C.navy : C.blue
              else {
                v = d < 10 ? C.cyan : d < 50 ? C.sky : C.blue
                if (d > 96 && r2 < (d - 96) * 1.7 + (b - 7.5) * 3) v = C.navy
                if (d < 6 && r > 200) v = C.white // broken water round a stone
                else if (r > 244 && d >= 10) v = v === C.navy ? C.blue : C.sky // flow glints along the current
                if (shade && (shade > 1 || b < 8)) v = v === C.cyan ? C.sky : v === C.sky ? C.blue : C.navy
              }
            }
            // canopy shadow lies lightly on water: a half-tone step, so shaded shallows still read
            // as shallows (and none at all where the bank already shades it)
            const sv = S[i]!
            if (sv && !shade && (sv === 2 ? b < 8 : b < 3)) v = v === C.white ? C.cyan : v === C.cyan ? C.sky : v === C.sky ? C.blue : v
            id[i] = v
            continue
          }
          v = G[gi]!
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
      if (e.type === 'goblin' && e.state === 'windup') {
        k = e.stateT / 0.45
        kind = 1
      } else if (e.type === 'wolf' && e.state === 'crouch') {
        k = e.stateT / 0.38
        kind = 2
      } else if (e.type === 'slime' && e.state === 'crouch') {
        k = e.stateT / 0.28
        kind = 3
      }
      if (!kind) continue
      k = Math.min(1, k)
      const fx = Math.cos(e.facing), fy = Math.sin(e.facing)
      let cx = e.x, cy = e.y, R = 27
      if (kind === 2) {
        cx = e.x + fx * 38
        cy = e.y + fy * 38
        R = 42
      }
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

  private blit(sp: Sprite, sx: number, sy: number, xray = false, shade = 0, win = false) {
    const x0 = Math.round(sx - sp.ax), y0 = Math.round(sy - sp.ay)
    const id = this.idx, ly = this.layer
    const wx = this.heroWin.x, wy = this.heroWin.y
    for (let y = 0; y < sp.h; y++) {
      const Y = y0 + y
      if (Y < 0 || Y >= H) continue
      for (let x = 0; x < sp.w; x++) {
        const v = sp.px[y * sp.w + x]!
        if (v === TRANSPARENT) continue
        const X = x0 + x
        if (X < 0 || X >= W) continue
        const i = Y * W + X
        // x-ray: an actor already drawn behind this prop keeps 3 of every 4 of its pixels
        if (xray && ly[i] === 2 && BAYER4[(X & 3) + (Y & 3) * 4]! < 12) continue
        if (win) {
          // window: the canopy dithers away toward the hero so the ground around him shows
          const dx = (X - wx) / 24, dy = (Y - wy) / 36
          const q = dx * dx + dy * dy
          if (q < 1 && BAYER4[(X & 3) + (Y & 3) * 4]! < (q < 0.45 ? 11 : 6)) continue
        }
        id[i] = shade === 2 ? SHADE[SHADE[v]!]! : shade === 1 ? SHADE[v]! : v
        ly[i] = 1
      }
    }
  }

  // Live actors are rigs: pick the held frame for the sim state, blit the baked sprite.
  private drawActor(sc: Scene, a: Actor, sx: number, sy: number, cam: number, _light: [number, number, number], view: View) {
    if (a.type === 'hero') this.drawHero(sc, a, sx, sy, cam, view)
    else this.drawEnemy(sc, a, sx, sy, cam)
  }

  // Held frame + angle bucket + light octant + draw height for an enemy (or its corpse).
  private enemyFrame(sc: Scene, a: Actor, cam: number) {
    const bank = enemyBank(a.type as EnemyType)
    const face = enemyFacing(a, sc.hero)
    const yaw = Math.atan2(-Math.cos(face), Math.sin(face))
    const an = enemyAnim(a, sc.s.squash)
    const fr = bank.at(an.clip, an.tick)
    return { bank, fr, bucket: bucketOf(yaw - cam), c8: cam8Of(cam), z: a.z + fr.lift }
  }

  private drawEnemy(sc: Scene, a: Actor, sx: number, sy: number, cam: number) {
    const { bank, fr, bucket, c8, z } = this.enemyFrame(sc, a, cam)
    const type = a.type as EnemyType
    if (bucket * 8 + c8 !== this.enemyPrime.get(type)) {
      this.enemyPrime.set(type, bucket * 8 + c8)
      bank.prime(bucket, c8)
    }
    const sp = bank.sprite(fr, bucket, c8, sc.s.smear)
    // late in a telegraph the silhouette pulses gold
    const tellK = a.type === 'goblin' && a.state === 'windup'
      ? a.stateT / 0.45
      : a.type === 'wolf' && a.state === 'crouch'
        ? a.stateT / 0.38
        : a.type === 'slime' && a.state === 'crouch' ? a.stateT / 0.28 : 0
    const tell = tellK > 0.55 && Math.floor(a.stateT * 22) % 3 === 0
    const flash = a.flashT > 0 ? C.white : a.tintT > 0 ? C.salmon : tell ? C.gold : -1
    // a corpse flickers out over the last ticks of its death clip
    const fade = a.state === 'dead' && a.stateT * 60 > deathTicks(type) - 4 && Math.floor(a.stateT * 30) % 2 === 0
    this.blitSprite(sp, sx, sy - z, flash, fade, H)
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
    // fresh out of the water he fades back in (a steady dither), then the usual i-frame blink
    const blink = hc.dunkT < DUNK_FADE
      ? a.state !== 'fall'
      : hc.iframes > 0 && a.state !== 'roll' && a.state !== 'claim' && a.state !== 'release' && Math.floor(view.realTime * 20) % 2 === 0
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

  // Fireflies: small drifts that hang where a region put them (hints toward hidden places,
  // the Lantern Pine's crown). Render-side only, like the motes.
  private drawFireflies(world: World, view: View, toScreen: (x: number, y: number) => { x: number, y: number }) {
    const id = this.idx, ly = this.layer
    const t = view.time
    for (let f = 0; f < world.fireflies.length; f++) {
      const ff = world.fireflies[f]!
      if (Math.abs(ff.x - view.cx) > 300 || Math.abs(ff.y - view.cy) > 300) continue
      const hr = ff.h1 - ff.h0, bob = Math.min(4, hr / 6)
      for (let k = 0; k < ff.n; k++) {
        const s = f * 13 + k
        const tw = Math.sin(t * (1.1 + hash2(s, 1, 55) * 1.2) + s * 2.1)
        if (tw < -0.25) continue
        const wx = ff.x + (Math.sin(t * 0.5 + s * 1.7) * 0.6 + hash2(s, 2, 55) - 0.5) * ff.sx
        const wy = ff.y + (Math.cos(t * 0.37 + s * 2.3) * 0.55 + hash2(s, 3, 55) - 0.5) * ff.sy
        const q = toScreen(wx, wy)
        const X = Math.round(q.x), Y = Math.round(q.y - ff.h0 - hash2(s, 4, 55) * hr - Math.sin(t * 0.9 + s) * bob)
        if (X < 1 || Y < 1 || X >= W - 1 || Y >= H - 1) continue
        const i = Y * W + X
        const col = ff.colors ? ff.colors[k % ff.colors.length]! : ff.color
        id[i] = tw > 0.5 ? C.white : col
        ly[i] = 1
        if (tw > 0.75 || ff.size > 1) id[i - 1] = id[i + 1] = id[i - W] = id[i + W] = HALO[col] ?? C.gold
      }
    }
  }

  // A region's own air: petals falling down-wind, moths, pollen. Stateless like the motes (a
  // wrapping world-space window round the camera), drawn only over the region that asked.
  private drawAmbient(world: World, view: View, toScreen: (x: number, y: number) => { x: number, y: number }, calm: boolean) {
    const id = this.idx, ly = this.layer
    const T = 260, t = view.time
    const put = (X: number, Y: number, v: number) => {
      if (X < 0 || Y < 0 || X >= W || Y >= H) return
      id[Y * W + X] = v
      ly[Y * W + X] = 1
    }
    const wrap = (b: number, c: number) => c - T / 2 + ((((b - c) % T) + T) % T)
    for (const r of world.regions) {
      const A = r.def.ambient
      if (!A || Math.abs(r.cx - view.cx) > r.rx + 230 || Math.abs(r.cy - view.cy) > r.ry + 230) continue
      for (let a = 0; a < A.length; a++) {
        const spec = A[a]!, n = Math.min(48, spec.count), sd = 200 + r.index * 7 + a
        for (let k = 0; k < n; k++) {
          const h1 = hash2(k, 1, sd), h2 = hash2(k, 2, sd), col = spec.colors[k % spec.colors.length]!
          let wx: number, wy: number, z: number
          if (spec.kind === 'petal') {
            // a fall: down from head height and off down-wind, a new place each time round
            const P = 5 + h1 * 5, u = t / P + h2, cyc = Math.floor(u), f = u - cyc
            wx = wrap(hash2(k, cyc, sd + 1) * T + f * 46 + Math.sin(t * 1.6 + k) * 5, view.cx)
            wy = wrap(hash2(k, cyc, sd + 2) * T + f * 20, view.cy)
            z = Math.max(0, 1 - f * 1.12) * (30 + h1 * 22)
            if (world.regionAt(wx, wy) !== r.index) continue
            const q = toScreen(wx, wy)
            const X = Math.round(q.x), Y = Math.round(q.y - z)
            if (f > 0.93 && ((X + Y) & 1)) continue // settles, then thins out
            put(X, Y, col)
            if (z > 0 && Math.sin(t * 5 + k * 1.9) > 0) put(X + 1, Y, DARKER[col]!)
          } else if (spec.kind === 'moth') {
            wx = wrap(h1 * T + Math.sin(t * 0.6 + k * 1.3) * 20 + Math.sin(t * 2.3 + k * 3.1) * 5, view.cx)
            wy = wrap(h2 * T + Math.cos(t * 0.5 + k * 2.1) * 14 + Math.cos(t * 2.9 + k) * 4, view.cy)
            if (world.regionAt(wx, wy) !== r.index) continue
            const q = toScreen(wx, wy)
            const X = Math.round(q.x), Y = Math.round(q.y - 12 - h1 * 16 - Math.sin(t * 1.9 + k * 2.7) * 4)
            put(X, Y, col)
            // wings: out, then up (held out with reduce-flashing on)
            if (calm || Math.floor(t * 6 + k * 0.37) % 2) {
              put(X - 1, Y, DARKER[col]!)
              put(X + 1, Y, DARKER[col]!)
            } else put(X, Y - 1, DARKER[col]!)
          } else {
            // pollen: single grains rising slowly, winking out now and then
            if (Math.sin(t * (0.7 + h1) + k * 1.7) < -0.2) continue
            const f = (t * (0.05 + h2 * 0.05) + h1) % 1
            wx = wrap(h1 * T + Math.sin(t * 0.4 + k) * 9 + t * 2.5, view.cx)
            wy = wrap(h2 * T + Math.cos(t * 0.3 + k * 2) * 6, view.cy)
            if (world.regionAt(wx, wy) !== r.index) continue
            const q = toScreen(wx, wy)
            put(Math.round(q.x), Math.round(q.y - 3 - f * 26), col)
          }
        }
      }
    }
  }

  // Light pools (regions' decorate hooks): additive colour on the ground plane, quantised to
  // three world-anchored dither steps so it stays pixel-crisp. Pulse and flicker are slow and
  // shallow by construction (never a strobe); reduce-flashing holds them steady.
  private glow = new Float32Array(0)
  private glowOn = false
  private drawLights(world: World, view: View, ox: number, oy: number, c: number, s: number, calm: boolean, skip: boolean) {
    const gl = this.glow
    if (this.glowOn) gl.fill(0)
    this.glowOn = false
    if (skip) return
    const t = view.time
    for (const L of world.lights) {
      const dx0 = L.x - view.cx, dy0 = L.y - view.cy
      const R = Math.max(L.r, L.ry)
      if (Math.abs(dx0) > 250 + R || Math.abs(dy0) > 250 + R) continue
      const scx = ox + dx0 * c + dy0 * s, scy = oy + (-dx0 * s + dy0 * c) * SQUASH
      const X0 = Math.max(0, Math.floor(scx - R - 1)), X1 = Math.min(W - 1, Math.ceil(scx + R + 1))
      const Y0 = Math.max(0, Math.floor(scy - R * SQUASH - 1)), Y1 = Math.min(H - 1, Math.ceil(scy + R * SQUASH + 1))
      if (X0 > X1 || Y0 > Y1) continue
      let amp = L.k
      if (L.pulse) amp *= 1 - L.pulse * (calm ? 0.25 : 0.5) * (1 + Math.sin(t * L.hz * 6.283 + L.phase))
      if (L.flicker && !calm) amp *= 1 - L.flicker * vnoise(t * 1.6, L.phase * 9, 31) // about 1.6 turns a second, smooth
      const rgb = PAL_RGB[L.color]!
      const ar = rgb[0] * amp * 0.5 / 3, ag = rgb[1] * amp * 0.5 / 3, ab = rgb[2] * amp * 0.5 / 3
      const irx = 1 / L.r, iry = 1 / L.ry
      for (let Y = Y0; Y <= Y1; Y++) {
        const ry = (Y + 0.5 - oy) / SQUASH
        for (let X = X0; X <= X1; X++) {
          const rx = X + 0.5 - ox
          const wx = view.cx + rx * c - ry * s, wy = view.cy + rx * s + ry * c
          const ex = (wx - L.x) * irx, ey = (wy - L.y) * iry
          const q = ex * ex + ey * ey
          if (q >= 1) continue
          const lv = Math.floor((1 - q) * (1 - q) * 3 + BAYER4[(Math.floor(wx) & 3) + (Math.floor(wy) & 3) * 4]! / 16)
          if (!lv) continue
          const o = (Y * W + X) * 3
          gl[o] = gl[o]! + ar * lv
          gl[o + 1] = gl[o + 1]! + ag * lv
          gl[o + 2] = gl[o + 2]! + ab * lv
          this.glowOn = true
        }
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
    // hp is stored in half hearts: a heart is full, half (its left lobe) or empty
    for (let i = 0; i < sc.hero.maxHp / 2; i++) {
      const fill = sc.hero.hp - i * 2
      const full = fill >= 1
      const bx = 6 + i * 9, by = 6
      for (let y = -1; y <= 6; y++) {
        for (let x = -1; x <= 7; x++) {
          const on = (yy: number, xx: number) => heart[yy]?.[xx] === '1'
          const X = bx + x, Y = by + y
          if (on(y, x)) {
            const lit = full && (fill >= 2 || x <= 3)
            let v = lit ? C.red : C.navy
            if (lit && (y === 1 && (x === 1 || x === 2))) v = C.salmon
            if (lit && y >= 3) v = C.crimson
            if (!lit && y <= 1) v = C.grey4
            u[Y * W + X] = v
          } else if (on(y - 1, x) || on(y + 1, x) || on(y, x - 1) || on(y, x + 1)) u[Y * W + X] = C.ink
        }
      }
    }
    if (sc.nav) {
      if (this.miniFor !== sc.world) {
        this.mini = new MiniMap(sc.world)
        this.miniFor = sc.world
      }
      drawNavHud(u, W, H, { world: sc.world, map: this.mini!, nav: sc.nav, legend: sc.legend, hero: sc.hero, cam: view.angle, realTime: view.realTime, kills: sc.kills, slow: sc.feel.s.slowMo })
    }
    if (sc.banner && sc.banner.t < 1.8) {
      const k = sc.banner.t
      const tw = textWidth(sc.banner.text, 2)
      const slide = k < 0.2 ? (1 - k / 0.2) * 20 : 0
      if (!(k > 1.5 && Math.floor(k * 16) % 2)) drawText(u, W, H, sc.banner.text, W / 2 - tw / 2 - slide, 66, C.gold, C.ink, 2)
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
      const t2 = `${sc.kills} FOES FELLED`
      drawText(u, W, H, t2, W / 2 - textWidth(t2) / 2, H / 2 + 4, C.cream, C.ink)
      if (Math.floor(view.realTime * 2) % 2 === 0) {
        const t3 = 'PRESS R TO RISE AGAIN'
        drawText(u, W, H, t3, W / 2 - textWidth(t3) / 2, H / 2 + 18, C.gold, C.ink)
      }
    }
    if (!sc.nav && sc.feel.s.slowMo) drawText(u, W, H, 'SLOW 0.25X', W - 6 - textWidth('SLOW 0.25X'), 16, C.cyan, C.ink)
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
    const gl = this.glowOn ? this.glow : null, ly = this.layer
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
        // light pools: the ground and the props glow, actors and effects keep their own colours
        if (gl && ly[i] !== 2) {
          const q = i * 3
          if (gl[q]! + gl[q + 1]! + gl[q + 2]! > 0) {
            out[o] = out[o]! + gl[q]! * k
            out[o + 1] = out[o + 1]! + gl[q + 1]! * k
            out[o + 2] = out[o + 2]! + gl[q + 2]! * k
          }
        }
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
