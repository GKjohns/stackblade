// The Runnel Wood: ground index map, walk mask, river, props, collision queries. Geometry comes
// from docs/world_layout.json (layout.ts); each region's look comes from its own file under
// regions/ and is applied here by iterating the registry.
import { LAYOUT, START, WORLD_H, WORLD_W, type Ellipse } from './layout'
import { C } from './palette'
import { DEEPWOOD, REGIONS, RUNNEL, type RegionDef } from './regions'
import { runRule } from './regions/modes'
import { PROP_INFO, type AddOpts, type FeatureDef, type GroundKind, type PlaceCtx, type Pool, type Prop, type PropType } from './regions/types'
import { inBankBreak, RIVER, sideOf, streamDeep, streamHalf, streamX } from './river'
import { BAYER4, fbm, hash2, mulberry32, vnoise, type Rng } from './rng'
import { Grid } from './spatial'

export { sideOf, streamDeep, streamHalf, streamX }
export { WORLD_H, WORLD_W, START }
export type { Prop, PropType }

// tone-local dark/light steps for grass glyphs (stay inside the green family)
const DARK_OF: Record<number, number> = { [C.yellow]: C.greenL, [C.greenL]: C.green, [C.green]: C.greenD, [C.greenD]: C.teal, [C.teal]: C.teal }
const LIGHT_OF: Record<number, number> = { [C.yellow]: C.yellow, [C.greenL]: C.yellow, [C.green]: C.greenL, [C.greenD]: C.green, [C.teal]: C.greenD }

// Water = the deep channel (unsupported). Shallow = wadeable margin. Floor = Deepwood (blocked).
// Bridge = a deck over water (supported). Rail = the strip beside a railed deck (blocked).
export const enum Kind { Grass = 0, Dirt = 1, Water = 2, Bank = 3, Floor = 4, Shallow = 5, Bridge = 6, Rail = 7 }
const GROUND_OF: (GroundKind | 'water' | 'bank' | 'bridge')[] = ['grass', 'dirt', 'water', 'bank', 'floor', 'shallow', 'bridge', 'bridge']

export interface Stone { x: number, y: number, r: number }
export interface Solid { x: number, y: number, r: number }
export interface Bridge { id: string, x: number, y: number, len: number, width: number, lift: number, railed: boolean }
export interface Fireflies { x: number, y: number, n: number, color: number, colors?: number[], size: number, h0: number, h1: number, sx: number, sy: number }
export interface Light { x: number, y: number, r: number, ry: number, color: number, k: number, pulse: number, hz: number, flicker: number, phase: number }

// Water depth codes the renderer reads besides the plain 2..255 ramp (see groundPass):
export const DEPTH_WET = 1 // a wadeable pixel that still shows its ground (ragged puddle rims)
export const DEPTH_LIP = 47 // the shallow side of the drop-off: a foam line
export const DEPTH_SHELF = 69 // the deep side of the drop-off: a dark line
// clumpy per-pixel threshold: a dither that breaks up like litter instead of a Bayer grid
export const grain = (x: number, y: number, seed = 0) => hash2(x, y, seed + 71) * 0.55 + vnoise(x / 2.3, y / 2.3, seed + 72) * 0.45

// A region at runtime: its file (look) joined to its shape (layout JSON).
export interface Region extends Ellipse {
  def: RegionDef
  index: number // 1-based; 0 means "no region" (Deepwood, trails, riverbank)
  edgeNoise: number
  priority: number
  pools: Pool[]
  area: number
}

const G = 8 // coarse grid step (px) for smooth fields: region noise, path distance
const GW = WORLD_W / G + 1, GH = WORLD_H / G + 1
const CW = WORLD_W / G, CH = WORLD_H / G // cell-centred grids (region id, walkability)

export class World {
  w = WORLD_W
  h = WORLD_H
  ground = new Uint8Array(WORLD_W * WORLD_H)
  kind = new Uint8Array(WORLD_W * WORLD_H)
  depth = new Uint8Array(WORLD_W * WORLD_H) // water depth 0..255 (under 50 = shallows)
  wshade = new Uint8Array(WORLD_W * WORLD_H) // 1 dithered / 2 solid shade cast by the west bank
  props: Prop[] = []
  propGrid = new Grid<Prop>(WORLD_W, WORLD_H)
  solidGrid = new Grid<Solid>(WORLD_W, WORLD_H)
  stones: Stone[] = []
  bridges: Bridge[] = []
  fireflies: Fireflies[] = []
  lights: Light[] = []
  regions: Region[] = []
  regionGrid = new Uint8Array(CW * CH) // region index per 8 px cell
  stats = { groundMs: 0, propsMs: 0, totalMs: 0, props: 0, solids: 0 }
  private pathG = new Float32Array(GW * GH) // px to the edge of the nearest dirt path
  private toWalk = new Float32Array(CW * CH) // px from a Deepwood cell to walkable ground
  private toFloor = new Float32Array(CW * CH) // px from a walkable cell to the Deepwood
  private zones: { x: number, y: number, r: number, solidsOnly: boolean }[] = []

  constructor(seed = 7) {
    const t0 = performance.now()
    this.regions = REGIONS.map((def, i) => {
      const L = LAYOUT.regions.find(r => r.id === def.id)
      if (!L) throw new Error(`region file "${def.id}" has no shape in world_layout.json`)
      const { cx, cy, rx, ry } = L.shape
      const rnd = mulberry32(seed * 31 + i * 7919)
      const pools: Pool[] = [...(def.ground.sunPoolAt ?? [])]
      for (let t = 0; pools.length < def.ground.sunPools && t < 200; t++) {
        const a = rnd() * Math.PI * 2, k = Math.sqrt(rnd()) * 0.78
        const px = cx + Math.cos(a) * rx * k, py = cy + Math.sin(a) * ry * k
        if (pools.some(p => Math.hypot(p[0] - px, p[1] - py) < 110)) continue
        const s = 40 + rnd() * 14
        pools.push([px, py, s, s * 0.76])
      }
      return { def, index: i + 1, cx, cy, rx, ry, edgeNoise: L.edgeNoise, priority: L.priority ?? 0, pools, area: Math.PI * rx * ry }
    })
    for (const k of LAYOUT.crossings) {
      // the lone Otter Stone is a touch wider than drawn so the 24 px channel is a run-over
      for (const s of k.stones ?? []) this.stones.push({ x: s.x, y: s.y, r: s.r + 1 })
      if (k.type === 'plank_bridge') this.bridges.push({ id: k.id, x: k.x, y: k.y, len: k.length ?? 70, width: k.width, lift: 4, railed: true })
      if (k.type === 'log_bridge') this.bridges.push({ id: k.id, x: k.x, y: k.y, len: k.length ?? 64, width: k.width, lift: 7, railed: false })
    }
    for (const s of LAYOUT.stones) this.stones.push({ x: s.x, y: s.y, r: s.r + 1 })
    this.genGround(seed)
    this.stats.groundMs = performance.now() - t0
    const t1 = performance.now()
    this.genProps(seed)
    this.stats.propsMs = performance.now() - t1
    this.stats.totalMs = performance.now() - t0
    this.stats.props = this.props.length
    this.stats.solids = this.solidGrid.count
  }

  // ---------------------------------------------------------------- ground
  private sunAt(r: Region, x: number, y: number) {
    let s = 0
    for (const [px, py, rx, ry] of r.pools) {
      const dx = (x - px) / rx, dy = (y - py) / ry
      const d = dx * dx + dy * dy
      if (d < 1) s = Math.max(s, (1 - d) * (1 - d))
    }
    return s > 0 ? s * (0.75 + vnoise(x / 12, y / 12, 41) * 0.5) : 0
  }

  private genGround(seed: number) {
    const { ground, kind, depth, wshade } = this
    const W = WORLD_W, H = WORLD_H
    const RX = RIVER.x, RH = RIVER.half, RD = RIVER.deep
    const strip = LAYOUT.river.bankStrip.width
    const R = this.regions

    // ---- coarse fields (bilinear inside each 8 px cell)
    const lo = new Float32Array(GW * GH), en = new Float32Array(GW * GH), pd = this.pathG, wd = new Float32Array(GW * GH), rv = new Float32Array(GW * GH)
    interface Seg { ax: number, ay: number, bx: number, by: number, hw: number, cor: number, draw: boolean, x0: number, y0: number, x1: number, y1: number }
    const segs: Seg[] = []
    const CAP = 64
    const addSegs = (pts: [number, number][], hw: number, cor: number, draw: boolean) => {
      for (let k = 0; k < pts.length - 1; k++) {
        const [ax, ay] = pts[k]!, [bx, by] = pts[k + 1]!
        const m = CAP + cor
        segs.push({ ax, ay, bx, by, hw, cor, draw, x0: Math.min(ax, bx) - m, y0: Math.min(ay, by) - m, x1: Math.max(ax, bx) + m, y1: Math.max(ay, by) + m })
      }
    }
    for (const p of LAYOUT.paths) addSegs(p.points, p.width * 0.7, p.corridor, true)
    for (const k of LAYOUT.connectors) addSegs(k.points, 0, k.width / 2, false)
    const rdist = R.map(() => new Float32Array(GW * GH))
    for (let gy = 0; gy < GH; gy++) {
      const y = gy * G, yr = Math.min(H, y)
      for (let gx = 0; gx < GW; gx++) {
        const x = gx * G, i = gy * GW + gx
        lo[i] = fbm(x / 90, y / 90, seed + 11, 2)
        en[i] = vnoise(x / 18, y / 18, seed + 2)
        let bp = CAP, bw = CAP
        for (const s of segs) {
          if (x < s.x0 || x > s.x1 || y < s.y0 || y > s.y1) continue
          const vx = s.bx - s.ax, vy = s.by - s.ay
          const t = Math.max(0, Math.min(1, ((x - s.ax) * vx + (y - s.ay) * vy) / (vx * vx + vy * vy)))
          const d = Math.hypot(x - s.ax - vx * t, y - s.ay - vy * t)
          if (s.draw && d - s.hw < bp) bp = d - s.hw
          if (d - s.cor < bw) bw = d - s.cor
        }
        pd[i] = bp
        wd[i] = bw
        rv[i] = Math.abs(x - RX[yr]!) - RH[yr]!
        for (let k = 0; k < R.length; k++) {
          const r = R[k]!, dx = (x - r.cx) / r.rx, dy = (y - r.cy) / r.ry
          rdist[k]![i] = dx * dx + dy * dy
        }
      }
    }
    const breakRow = new Uint8Array(H)
    for (let y = 0; y < H; y++) breakRow[y] = inBankBreak(y) || y < 30 || y > H - 30 ? 1 : 0
    const isles = LAYOUT.river.islands
    const coveIdx = R.find(r => r.def.id === 'mooncove')?.index ?? 0
    const patchSeed = R.map((_r, k) => seed + 40 + k * 3)

    const cand: Region[] = []
    const hidCell = new Uint8Array(CW * CH)
    const near: Seg[] = []
    for (let gy = 0; gy < GH - 1; gy++) {
      for (let gx = 0; gx < GW - 1; gx++) {
        const c00 = gy * GW + gx, c10 = c00 + 1, c01 = c00 + GW, c11 = c01 + 1
        cand.length = 0
        for (let k = 0; k < R.length; k++) {
          const a = rdist[k]!
          if (Math.min(a[c00]!, a[c10]!, a[c01]!, a[c11]!) < 1.4) cand.push(R[k]!)
        }
        const riverNear = Math.min(rv[c00]!, rv[c10]!, rv[c01]!, rv[c11]!) < strip + 24
        const corridorNear = Math.min(wd[c00]!, wd[c10]!, wd[c01]!, wd[c11]!) < 8
        const x0 = gx * G, y0 = gy * G
        // near a path the distance is taken per pixel (a thin line is lost between grid nodes)
        near.length = 0
        if (Math.min(pd[c00]!, pd[c10]!, pd[c01]!, pd[c11]!, wd[c00]!, wd[c10]!, wd[c01]!, wd[c11]!) < 14) {
          for (const s of segs) if (x0 + 4 > s.x0 + CAP - 24 && x0 + 4 < s.x1 - CAP + 24 && y0 + 4 > s.y0 + CAP - 24 && y0 + 4 < s.y1 - CAP + 24) near.push(s)
        }
        if (!cand.length && !riverNear && !corridorNear) {
          // pure Deepwood cell: no per-pixel region, path or river work
          const lv = (lo[c00]! + lo[c10]! + lo[c01]! + lo[c11]!) / 4
          for (let py = 0; py < G; py++) {
            const y = y0 + py
            let i = y * W + x0
            for (let px = 0; px < G; px++, i++) {
              const x = x0 + px
              kind[i] = Kind.Floor
              ground[i] = lv + (BAYER4[(x & 3) + (y & 3) * 4]! / 16 - 0.5) * 0.25 > 0.55 ? C.greenD : C.teal
              const h = hash2(x, y, seed + 4)
              if (h < 0.04) ground[i] = h < 0.025 ? C.brown : h < 0.035 ? C.rust : C.greenD
            }
          }
          continue
        }
        for (let py = 0; py < G; py++) {
          const y = y0 + py, fy = py / G
          const loL = lo[c00]! + (lo[c01]! - lo[c00]!) * fy, loR = lo[c10]! + (lo[c11]! - lo[c10]!) * fy
          const enL = en[c00]! + (en[c01]! - en[c00]!) * fy, enR = en[c10]! + (en[c11]! - en[c10]!) * fy
          const pdL = pd[c00]! + (pd[c01]! - pd[c00]!) * fy, pdR = pd[c10]! + (pd[c11]! - pd[c10]!) * fy
          const wdL = wd[c00]! + (wd[c01]! - wd[c00]!) * fy, wdR = wd[c10]! + (wd[c11]! - wd[c10]!) * fy
          const sx = RX[y]!, sh = RH[y]!, dp = RD[y]!
          for (let px = 0; px < G; px++) {
            const x = x0 + px, fx = px / G, i = y * W + x
            const b = BAYER4[(x & 3) + (y & 3) * 4]! / 16
            const lov = loL + (loR - loL) * fx, env = enL + (enR - enL) * fx
            let pdv = pdL + (pdR - pdL) * fx, wdv = wdL + (wdR - wdL) * fx
            let secret = false // on a hidden connector: walkable, but it looks like Deepwood floor
            if (near.length) {
              pdv = CAP
              wdv = CAP
              let hid = CAP
              for (let k = 0; k < near.length; k++) {
                const s = near[k]!, vx = s.bx - s.ax, vy = s.by - s.ay
                const t = Math.max(0, Math.min(1, ((x - s.ax) * vx + (y - s.ay) * vy) / (vx * vx + vy * vy)))
                const d = Math.hypot(x - s.ax - vx * t, y - s.ay - vy * t)
                if (s.draw) {
                  if (d - s.hw < pdv) pdv = d - s.hw
                  if (d - s.cor < wdv) wdv = d - s.cor
                } else if (d - s.cor < hid) hid = d - s.cor
              }
              if (hid < 0 && wdv >= 0) secret = true
              if (hid < wdv) wdv = hid
            }
            // which region claims this pixel (soft noisy rim; higher priority wins overlaps)
            let best: Region | null = null, bestD = 9
            for (let k = 0; k < cand.length; k++) {
              const r = cand[k]!, dx = (x - r.cx) / r.rx, dy = (y - r.cy) / r.ry
              const dn = (dx * dx + dy * dy) / (1 + r.edgeNoise * (env - 0.5) * 2)
              if (dn < 1 && (!best || r.priority > best.priority || (r.priority === best.priority && dn < bestD))) {
                best = r
                bestD = dn
              }
            }
            let isle = -1
            if (riverNear) {
              for (const s of isles) {
                const dx = (x - s.cx) / s.rx, dy = (y - s.cy) / s.ry
                if (dx * dx + dy * dy < 1) isle = dx * dx + dy * dy
              }
            }
            if (px === 4 && py === 4) {
              this.regionGrid[(y >> 3) * CW + (x >> 3)] = isle >= 0 ? coveIdx : best ? best.index : 0
              if (secret && !best) hidCell[(y >> 3) * CW + (x >> 3)] = 1
            }
            const ds = Math.abs(x - sx)
            if (isle < 0 && ds < sh) {
              // ---- the river: deep channel in the middle, wadeable margins
              if (ds < dp) {
                kind[i] = Kind.Water
                depth[i] = dp - ds < 1.7 && sh - dp > 5 && dp > 4 ? DEPTH_SHELF : Math.min(255, Math.floor(70 + (dp - ds) / dp * 185))
              } else {
                kind[i] = Kind.Shallow
                depth[i] = ds - dp < 1.2 && sh - dp > 5 && dp > 4 ? DEPTH_LIP : Math.floor(3 + Math.min(1, (sh - ds) / Math.max(10, Math.min(sh - dp, 26))) * 41)
              }
              const fromW = x - (sx - sh)
              const lip = 3 + vnoise(x / 5, y / 7, seed + 14) * 3
              if (fromW < lip) wshade[i] = fromW < lip - 2 ? 2 : 1
              continue
            }
            const stripOk = !breakRow[y]
            if ((isle < 0 && ds < sh + 6 && ds < sh + 3 + vnoise(x / 6, y / 6, seed) * 3) || isle > 0.74 + b * 0.1) {
              // bank lip (walkable unless the Deepwood comes down to the water here)
              kind[i] = isle >= 0 || stripOk || best ? Kind.Bank : Kind.Floor
              const v = vnoise(x / 3, y / 3, seed + 1)
              ground[i] = ds < sh + 1.5 || isle > 0.93 ? C.brownD : v + b * 0.3 > 0.7 ? C.brownL : C.brown
              if (hash2(x, y, seed) < 0.05) ground[i] = C.grey3
              continue
            }
            const onStrip = stripOk && ds < sh + strip
            if (!best && isle < 0 && wdv >= 0 && !onStrip) {
              // ---- Deepwood floor
              kind[i] = Kind.Floor
              ground[i] = lov + (b - 0.5) * 0.25 > 0.55 ? C.greenD : C.teal
              const h = hash2(x, y, seed + 4)
              if (h < 0.04) ground[i] = h < 0.025 ? C.brown : h < 0.035 ? C.rust : C.greenD
              continue
            }
            if (isle < 0 && pdv + (env - 0.5) * 4 + Math.sin(x / 13 + y / 17) * 1.5 < 0) {
              // ---- dirt path
              kind[i] = Kind.Dirt
              ground[i] = pdv > -1.5 ? C.brownL : hash2(x >> 1, y >> 1, seed + 3) + (b - 0.5) * 0.5 > 0.62 ? C.tan : C.brownL
              const h = hash2(x, y, seed + 6)
              if (h < 0.05) ground[i] = h < 0.01 ? C.cream : C.brown
              continue
            }
            kind[i] = Kind.Grass
            if (secret && !best && !onStrip) {
              ground[i] = lov + (b - 0.5) * 0.25 > 0.55 ? C.greenD : C.teal
              const h = hash2(x, y, seed + 4)
              if (h < 0.04) ground[i] = h < 0.025 ? C.brown : h < 0.035 ? C.rust : C.greenD
            } else if (best || isle >= 0) {
              const r = best ?? R[coveIdx - 1]!
              const k = R.indexOf(r)
              this.paintRegion(r, x, y, i, isle >= 0 ? isle * 0.6 : bestD, lov, pdv, b, seed, patchSeed[k]!)
            } else {
              // ---- trail verge / riverbank strip under the Deepwood's eaves
              const open = onStrip ? Math.min(1, (sh + strip - ds) / strip * 1.6) : 0
              const near = Math.max(open, Math.min(1, -wdv / 16))
              const v = 0.18 + (lov - 0.5) * 0.3 + near * 0.42 + (b - 0.5) * 0.14
              let g = v > 0.52 ? C.green : v > 0.26 ? C.greenD : C.teal
              const cx = Math.floor(x / 7), cy = Math.floor(y / 6)
              const hb = hash2(cx, cy, seed + 8)
              if (hb < 0.3) {
                const lx = x - (cx * 7 + 1 + Math.floor(hash2(cx, cy, seed + 12) * 4)), ly = y - (cy * 6 + 1 + Math.floor(hash2(cx, cy, seed + 13) * 3))
                if ((ly === 1 && lx === 1) || (ly === 0 && (lx === 0 || lx === 2))) g = DARK_OF[g]!
              }
              const h = hash2(x, y, seed + 4)
              if (h < 0.012) g = h < 0.008 ? C.brown : C.rust
              ground[i] = g
            }
          }
        }
      }
    }
    // ---- bridge decks: supported ground over the water, rails beside the planked one
    for (const br of this.bridges) {
      const x0 = Math.round(br.x - br.len / 2), x1 = Math.round(br.x + br.len / 2)
      const y0 = Math.round(br.y - br.width / 2), y1 = Math.round(br.y + br.width / 2)
      for (let y = y0 - 3; y <= y1 + 3; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * W + x, k = kind[i]!
          if (y >= y0 && y <= y1) {
            if (k === Kind.Water || k === Kind.Shallow) kind[i] = Kind.Bridge
          } else if (br.railed && (k === Kind.Water || k === Kind.Shallow)) kind[i] = Kind.Rail
        }
      }
    }
    // ---- a ring of broken water round every stepping stone (looks only: the kind is untouched)
    for (const st of this.stones) {
      const R = st.r + 2.6
      for (let y = Math.floor(st.y - R); y <= Math.ceil(st.y + R); y++) {
        for (let x = Math.floor(st.x - R); x <= Math.ceil(st.x + R); x++) {
          const i = y * W + x, d = Math.hypot(x + 0.5 - st.x, (y + 0.5 - st.y) * 1.12)
          if (d > R || (kind[i] !== Kind.Water && kind[i] !== Kind.Shallow)) continue
          if (d > st.r + 1.2 && hash2(x, y, seed + 21) < 0.45) continue // ragged outer edge
          depth[i] = 3
        }
      }
    }
    // ---- walkability on the cell grid + distance to / from the Deepwood
    const INF = 1e6
    const tw = this.toWalk, tf = this.toFloor
    for (let cy = 0; cy < CH; cy++) {
      for (let cx = 0; cx < CW; cx++) {
        const k = kind[(cy * G + 4) * W + cx * G + 4]!
        const walk = k !== Kind.Floor && !hidCell[cy * CW + cx] // the wood closes over hidden ways
        tw[cy * CW + cx] = walk ? 0 : INF
        tf[cy * CW + cx] = walk ? INF : 0
      }
    }
    for (const a of [tw, tf]) {
      const relax = (i: number, j: number, cost: number) => {
        if (a[j]! + cost < a[i]!) a[i] = a[j]! + cost
      }
      for (let cy = 0; cy < CH; cy++) {
        for (let cx = 0; cx < CW; cx++) {
          const i = cy * CW + cx
          if (cx > 0) relax(i, i - 1, G)
          if (cy > 0) relax(i, i - CW, G)
          if (cx > 0 && cy > 0) relax(i, i - CW - 1, G * 1.414)
          if (cx < CW - 1 && cy > 0) relax(i, i - CW + 1, G * 1.414)
        }
      }
      for (let cy = CH - 1; cy >= 0; cy--) {
        for (let cx = CW - 1; cx >= 0; cx--) {
          const i = cy * CW + cx
          if (cx < CW - 1) relax(i, i + 1, G)
          if (cy < CH - 1) relax(i, i + CW, G)
          if (cx < CW - 1 && cy < CH - 1) relax(i, i + CW + 1, G * 1.414)
          if (cx > 0 && cy < CH - 1) relax(i, i + CW - 1, G * 1.414)
        }
      }
    }
  }

  // One pixel of a region's ground from its GroundSpec: quantised tones (calm noise, darker at
  // the rim, lifted in sun pools), bare patches, puddles, grass-blade glyphs, flecks.
  private paintRegion(r: Region, x: number, y: number, i: number, dn: number, lov: number, pdv: number, b: number, seed: number, pseed: number) {
    const S = r.def.ground
    const { ground, kind, depth } = this
    // the last stretch before the rim stipples into the Deepwood floor
    if (dn > 0.88 && b < (dn - 0.88) / 0.12 * 0.85) {
      ground[i] = lov + (b - 0.5) * 0.25 > 0.55 ? C.greenD : C.teal
      return
    }
    if (S.puddles && pdv > 5) {
      const s = S.puddles.scale
      const n = vnoise(x / s, y / s, pseed + 1) * 0.65 + vnoise(x / s * 2.3, y / s * 2.3, pseed + 2) * 0.35
      const T = 0.5 + (0.5 - S.puddles.coverage) * 0.5
      const wet = S.patches?.kind === 'mud' ? S.patches.colors[0]! : C.greenD
      if (n > T) {
        kind[i] = Kind.Shallow
        // the rim breaks up: some wadeable pixels still show wet ground, fewer further in
        if (n < T + 0.03 && grain(x, y, pseed) > (n - T) / 0.03 * 0.75 + 0.2) {
          depth[i] = DEPTH_WET
          ground[i] = wet
        } else depth[i] = n > T + 0.06 ? 26 : 5
        return
      }
      // and the ground beside it is dark and damp for a pixel or three
      if (n > T - 0.035 && grain(x, y, pseed + 5) < (n - T + 0.035) / 0.035 * 0.8) {
        ground[i] = wet
        return
      }
    }
    if (S.patches) {
      const s = S.patches.scale, P = S.patches.colors
      const n = vnoise(x / s, y / s, pseed) * 0.65 + vnoise(x / s * 2.3, y / s * 2.3, pseed + 7) * 0.35 + (b - 0.5) * 0.05
      if (n > 0.5 + (0.5 - S.patches.coverage) * 0.5) {
        if (S.patches.kind === 'flagstone') {
          // slabs in offset courses with mossy joints
          const row = Math.floor(y / 9)
          const hs = hash2(Math.floor((x + row * 5) / 13), row, pseed)
          ground[i] = y % 9 === 0 || (x + row * 5) % 13 === 0 ? C.greenD : hs < 0.22 ? P[2 % P.length]! : hs < 0.55 ? P[1 % P.length]! : P[0]!
        } else {
          const hs = hash2(x >> 1, y >> 1, pseed) + (b - 0.5) * 0.4
          ground[i] = hs < 0.14 ? P[P.length - 1]! : hs < 0.5 ? P[1 % P.length]! : P[0]!
        }
        return
      }
    }
    const rim = Math.max(0, (dn - 0.62) / 0.38)
    const sun = r.pools.length ? this.sunAt(r, x, y) : 0
    const v = 0.42 + S.bias + (lov - 0.5) * 0.3 - rim * 0.3 + sun * 0.42 + (b - 0.5) * (0.07 + sun * 0.14) - (pdv < 3 ? 0.05 : 0)
    const tone = v > 0.84 ? 3 : v > 0.62 ? 2 : v > 0.2 ? 1 : 0
    let g = S.tones[tone]!
    // yellow never goes down flat: it is stippled over the green below it
    if (g === C.yellow) g = b < (tone === 3 ? 0.75 : 0.9) ? C.greenL : C.yellow
    if (tone === 0 && v < 0.1 && b < 0.5) g = DARK_OF[g] ?? g
    ground[i] = g
    // blade clusters: tiny grass glyphs on a jittered grid (dark stems, light tips)
    const cx = Math.floor(x / 7), cy = Math.floor(y / 6)
    const hb = hash2(cx, cy, seed + 8)
    if (hb < S.glyphDensity) {
      const lx = x - (cx * 7 + 1 + Math.floor(hash2(cx, cy, seed + 12) * 4)), ly = y - (cy * 6 + 1 + Math.floor(hash2(cx, cy, seed + 13) * 3))
      const tip = ly === 0 && (lx === 0 || lx === 2)
      const stem = ly === 1 && lx === 1
      const dark = DARK_OF[g] ?? g
      if (stem || (ly === 1 && (lx === 0 || lx === 2) && hb < S.glyphDensity * 0.32)) ground[i] = dark
      else if (tip) ground[i] = tone >= 2 ? LIGHT_OF[g] ?? g : dark
    }
    let h = hash2(x, y, seed + 9)
    for (const [col, p] of S.flecks) {
      if (h < p) {
        ground[i] = col
        break
      }
      h -= p
    }
  }

  // ---------------------------------------------------------------- props
  private makeCtx(shape: Region | null, rng: Rng, on: GroundKind[], sample: () => [number, number], edge: { length: number, point: (a: number, b: number) => [number, number] }, area: number): PlaceCtx {
    const self = this // eslint-disable-line @typescript-eslint/no-this-alias
    const ctx: PlaceCtx = {
      rng,
      shape: shape ? { cx: shape.cx, cy: shape.cy, rx: shape.rx, ry: shape.ry } : null,
      area,
      pools: shape ? shape.pools : [],
      shade: shape ? shape.def.propShade : 0,
      inside: (x, y) => shape ? self.regionAt(x, y) === shape.index : self.kindAt(x, y) === Kind.Floor,
      dNorm: (x, y) => shape ? Math.hypot((x - shape.cx) / shape.rx, (y - shape.cy) / shape.ry) : 0,
      ground: (x, y) => GROUND_OF[self.kindAt(x, y)]!,
      free: (x, y, sep) => !self.solidGrid.some(x, y, sep + 16, s => Math.hypot(s.x - x, s.y - y) < sep + s.r),
      reserved: (x, y, solid) => {
        for (const z of self.zones) if ((solid || !z.solidsOnly) && Math.abs(z.x - x) < z.r && Math.hypot(z.x - x, z.y - y) < z.r) return true
        return false
      },
      pathDist: (x, y) => self.pathG[Math.max(0, Math.min(GH - 1, Math.round(y / G))) * GW + Math.max(0, Math.min(GW - 1, Math.round(x / G)))]!,
      walkDepth: (x, y) => self.toWalk[Math.max(0, Math.min(CH - 1, y >> 3)) * CW + Math.max(0, Math.min(CW - 1, x >> 3))]!,
      countNear: (type, x, y, r) => {
        let n = 0
        self.propGrid.each(x, y, r, (p) => {
          if (p.type === type && Math.hypot(p.x - x, p.y - y) < r) n++
        })
        return n
      },
      samplePoint: sample,
      edgePoint: edge.point,
      edgeLength: edge.length,
      add: (type, x, y, o: AddOpts = {}) => {
        const info = PROP_INFO[type]
        const p: Prop = {
          type, x, y, variant: o.variant ?? Math.floor(rng() * info.variants), r: o.r ?? info.r, phase: o.phase ?? rng() * 6.28,
          shade: o.shade ?? ctx.shade, flat: o.flat ?? info.flat
        }
        self.props.push(p)
        self.propGrid.add(p)
        if (p.r > 0) self.solidGrid.add({ x, y, r: p.r })
        return p
      },
      place: (type, x, y, sep, rule, o) => {
        if (x < 6 || y < 6 || x > WORLD_W - 6 || y > WORLD_H - 6) return null
        if (!(rule?.on ?? on).includes(ctx.ground(x, y) as GroundKind)) return null
        const info = PROP_INFO[type], solid = info.r > 0
        if (ctx.reserved(x, y, solid)) return null
        if (rule?.keepClearOf) for (const z of rule.keepClearOf) if (Math.hypot(z[0] - x, z[1] - y) < z[2]) return null
        if (solid) {
          if (ctx.pathDist(x, y) < info.r + 5 || !ctx.free(x, y, sep)) return null
        } else if (!ctx.free(x, y, -3)) return null
        return ctx.add(type, x, y, { shade: rule?.shade, ...o })
      },
      reserve: (x, y, r, solidsOnly = false) => { self.zones.push({ x, y, r, solidsOnly }) },
      firefly: (x, y, n = 4, color = C.yellow, o = {}) => {
        self.fireflies.push({ x, y, n, color, colors: o.colors, size: o.size ?? 1, h0: o.height?.[0] ?? 10, h1: o.height?.[1] ?? 40, sx: o.spread?.[0] ?? 22, sy: o.spread?.[1] ?? 18 })
      },
      light: (x, y, o) => {
        self.lights.push({
          x, y, r: o.radius, ry: o.ry ?? o.radius, color: o.color, k: o.intensity ?? 0.5, pulse: o.pulse ?? 0, hz: Math.min(1, o.hz ?? 0.25), flicker: o.flicker ?? 0,
          phase: hash2(Math.round(x), Math.round(y), 97) * 6.28
        })
      },
      noise: (x, y, scale = 12, seed = 0) => vnoise(x / scale, y / scale, seed + 300),
      grain,
      paintSoft: (cx, cy, rx, ry, fn, o = {}) => {
        const wob = o.wobble ?? 0.3, fe = o.feather ?? 0.35, sd = (o.seed ?? 0) + Math.round(cx) * 3 + Math.round(cy) * 7
        const sc = Math.max(7, Math.min(rx, ry) * 0.55), m = 1 + wob
        ctx.paint(cx, cy, rx * m, ry * m, (x, y, d0, cur) => {
          const d = d0 * m + (vnoise(x / sc, y / sc, sd) - 0.5) * 2 * wob + (vnoise(x / 4, y / 4, sd + 1) - 0.5) * wob * 0.4
          if (d >= 1) return -1
          if (d > 1 - fe && grain(x, y, sd) < (d - (1 - fe)) / fe) return -1
          return fn(x, y, Math.max(0, d), cur)
        })
      },
      paint: (cx, cy, rx, ry, fn) => {
        for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(WORLD_H - 1, Math.ceil(cy + ry)); y++) {
          for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(WORLD_W - 1, Math.ceil(cx + rx)); x++) {
            const dx = (x - cx) / rx, dy = (y - cy) / ry, d = dx * dx + dy * dy
            const i = y * WORLD_W + x
            if (d >= 1 || (self.kind[i] !== Kind.Grass && self.kind[i] !== Kind.Dirt)) continue
            const v = fn(x, y, Math.sqrt(d), self.ground[i]!)
            if (v >= 0) self.ground[i] = v
          }
        }
      }
    }
    return ctx
  }

  private regionCtx(r: Region, seed: number) {
    const rng = mulberry32(seed * 977 + r.index * 131)
    const sample = (): [number, number] => {
      for (;;) {
        const dx = rng() * 2 - 1, dy = rng() * 2 - 1
        if (dx * dx + dy * dy <= 1) return [r.cx + dx * r.rx, r.cy + dy * r.ry]
      }
    }
    const edge = {
      length: 2 * Math.PI * Math.sqrt((r.rx * r.rx + r.ry * r.ry) / 2),
      point: (a: number, b: number): [number, number] => {
        const an = rng() * Math.PI * 2, c = Math.cos(an), s = Math.sin(an)
        const rad = 1 / Math.sqrt((c / r.rx) ** 2 + (s / r.ry) ** 2) - (a + rng() * (b - a))
        return [r.cx + c * rad, r.cy + s * rad]
      }
    }
    return this.makeCtx(r, rng, ['grass'], sample, edge, r.area)
  }

  // The Deepwood and the river have no single shape: they sample the cell grid instead.
  private featureCtx(f: FeatureDef, seed: number, salt: number) {
    const rng = mulberry32(seed * 977 + salt)
    const deep: number[] = [], band: number[] = []
    let rim = 0
    if (f === DEEPWOOD) {
      for (let i = 0; i < CW * CH; i++) {
        const d = this.toWalk[i]!
        if (d > 0 && d <= 236) deep.push(i)
        if (d > 0 && d <= G) rim++
        if (d <= 48 && this.toFloor[i]! <= 36) band.push(i)
      }
    }
    const cellPoint = (i: number): [number, number] => [((i % CW) + rng()) * G, (Math.floor(i / CW) + rng()) * G]
    const sample = (): [number, number] => deep.length ? cellPoint(deep[Math.floor(rng() * deep.length)]!) : [0, 0]
    const edge = {
      length: rim * G,
      point: (a: number, b: number): [number, number] => {
        for (let t = 0; t < 12 && band.length; t++) {
          const i = band[Math.floor(rng() * band.length)]!
          const s = this.toWalk[i]! > 0 ? this.toWalk[i]! : -this.toFloor[i]! // + = into the wood
          if (s >= a && s <= b) return cellPoint(i)
        }
        return [0, 0]
      }
    }
    return this.makeCtx(null, rng, f === DEEPWOOD ? ['floor'] : ['grass'], sample, edge, deep.length * G * G)
  }

  private genProps(seed: number) {
    // keep-clear zones the engine owns: shrines, the spawn, the hidden ways through, stones
    const Z = this.zones
    for (const s of LAYOUT.shrines) {
      Z.push({ x: s.x, y: s.y, r: 38, solidsOnly: true })
      Z.push({ x: s.x, y: s.y, r: 14, solidsOnly: false })
    }
    Z.push({ x: START.x, y: START.y, r: 44, solidsOnly: true })
    for (const k of LAYOUT.connectors) {
      for (let j = 0; j < k.points.length - 1; j++) {
        const [ax, ay] = k.points[j]!, [bx, by] = k.points[j + 1]!
        const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 8)
        for (let t = 0; t <= n; t++) Z.push({ x: ax + (bx - ax) * t / n, y: ay + (by - ay) * t / n, r: k.width / 2 + 9, solidsOnly: true })
      }
    }
    for (const s of this.stones) Z.push({ x: s.x, y: s.y, r: 10, solidsOnly: false })
    const run = (f: { props: FeatureDef['props'], decorate?: FeatureDef['decorate'] }, ctx: PlaceCtx, phase: 'decorate' | 'rules') => {
      if (phase === 'decorate') f.decorate?.(ctx)
      else for (const rule of f.props) runRule(rule, ctx)
    }
    // landmarks first (so recipes plant around them), then every recipe, the Deepwood last
    const riverCtx = this.featureCtx(RUNNEL, seed, 5)
    run(RUNNEL, riverCtx, 'decorate')
    const ctxs = this.regions.map(r => this.regionCtx(r, seed))
    this.regions.forEach((r, i) => run(r.def, ctxs[i]!, 'decorate'))
    this.regions.forEach((r, i) => run(r.def, ctxs[i]!, 'rules'))
    run(RUNNEL, riverCtx, 'rules')
    const deepCtx = this.featureCtx(DEEPWOOD, seed, 9)
    run(DEEPWOOD, deepCtx, 'decorate')
    run(DEEPWOOD, deepCtx, 'rules')
  }

  // ---------------------------------------------------------------- queries
  kindAt(x: number, y: number): Kind {
    const xi = Math.floor(x), yi = Math.floor(y)
    if (xi < 0 || yi < 0 || xi >= WORLD_W || yi >= WORLD_H) return Kind.Floor
    return this.kind[yi * WORLD_W + xi] as Kind
  }

  // Deep water only: the channel that drops you. Shallows are ground you wade.
  isWater(x: number, y: number) { return this.kindAt(x, y) === Kind.Water }
  isShallow(x: number, y: number) { return this.kindAt(x, y) === Kind.Shallow }

  onStone(x: number, y: number) {
    for (const s of this.stones) if (Math.hypot(s.x - x, s.y - y) < s.r) return true
    return false
  }

  // Pull a point that is within `grace` px of a stone's edge onto the stone (landing forgiveness).
  catchStone(e: { x: number, y: number }, grace: number) {
    for (const s of this.stones) {
      const dx = e.x - s.x, dy = e.y - s.y, d = Math.hypot(dx, dy)
      if (d >= s.r && d < s.r + grace) {
        e.x = s.x + dx / d * (s.r - 1)
        e.y = s.y + dy / d * (s.r - 1)
        return true
      }
    }
    return false
  }

  // Ground supports you unless you're over the deep channel.
  supported(x: number, y: number) {
    return !this.isWater(x, y) || this.onStone(x, y)
  }

  // Dry footing a dunk can put you back on: ground, bank, bridge deck or a stone.
  dry(x: number, y: number) {
    const k = this.kindAt(x, y)
    return k === Kind.Grass || k === Kind.Dirt || k === Kind.Bank || k === Kind.Bridge || this.onStone(x, y)
  }

  // The walk mask: the Deepwood, bridge rails and the world edge.
  blocked(x: number, y: number) {
    const k = this.kindAt(x, y)
    return k === Kind.Floor || k === Kind.Rail
  }

  // How far a bridge deck raises whoever stands on it (px).
  deckLift(x: number, y: number) {
    if (this.kindAt(x, y) !== Kind.Bridge) return 0
    for (const b of this.bridges) if (Math.abs(x - b.x) <= b.len / 2 + 1 && Math.abs(y - b.y) <= b.width / 2 + 1) return b.lift
    return 0
  }

  // Region index at a point (0 = Deepwood, trail or riverbank); regions[index - 1] is the region.
  regionAt(x: number, y: number) {
    if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return 0
    return this.regionGrid[(y >> 3) * CW + (x >> 3)]!
  }

  regionById(id: string) { return this.regions.find(r => r.def.id === id) }

  addSolid(s: Solid) { this.solidGrid.add(s) }

  solidNear(x: number, y: number, pad: number) {
    return this.solidGrid.some(x, y, pad + 16, s => Math.hypot(s.x - x, s.y - y) < s.r + pad)
  }

  propsNear(x: number, y: number, r: number, fn: (p: Prop) => boolean) {
    const out: Prop[] = []
    this.propGrid.each(x, y, r, (p) => {
      if (fn(p)) out.push(p)
    })
    return out
  }

  // Clear a stage (tests, effect studies): removes everything but ground cover within r.
  clearProps(x: number, y: number, r: number) {
    const gone = (p: { x: number, y: number }) => Math.hypot(p.x - x, p.y - y) <= r
    const small = (p: Prop) => p.type === 'tuft' || p.type === 'flower'
    this.props = this.props.filter(p => !gone(p) || small(p))
    this.propGrid.removeIf(p => gone(p) && !small(p))
    this.solidGrid.removeIf(s => gone(s))
  }

  // The nearest open ground to a point (teleports, spawns): walkable, dry, clear of solids.
  openNear(x: number, y: number, pad = 8) {
    for (let r = 0; r < 160; r += 6) {
      for (let a = 0; a < (r ? 12 : 1); a++) {
        const px = x + Math.cos(a * Math.PI / 6) * r, py = y + Math.sin(a * Math.PI / 6) * r
        const k = this.kindAt(px, py)
        if ((k === Kind.Grass || k === Kind.Dirt) && !this.solidNear(px, py, pad)) return { x: px, y: py }
      }
    }
    return { x, y }
  }

  // Push a circle out of solids and keep it on walkable ground (slides along the mask).
  collide(e: { x: number, y: number }, r: number) {
    this.solidGrid.each(e.x, e.y, r + 16, (s) => {
      const dx = e.x - s.x, dy = e.y - s.y
      const d = Math.hypot(dx, dy), m = s.r + r
      if (d < m && d > 1e-4) {
        e.x = s.x + dx / d * m
        e.y = s.y + dy / d * m
      }
    })
    e.x = Math.max(6, Math.min(WORLD_W - 6, e.x))
    e.y = Math.max(6, Math.min(WORLD_H - 6, e.y))
    if (!this.blocked(e.x, e.y)) return
    // nearest open point: rings outward, so motion along a wall slides instead of sticking
    for (let rad = 1; rad <= 28; rad += rad < 8 ? 1 : 2) {
      let bx = 0, by = 0, n = 0
      for (let a = 0; a < 16; a++) {
        const px = e.x + Math.cos(a * Math.PI / 8) * rad, py = e.y + Math.sin(a * Math.PI / 8) * rad
        if (!this.blocked(px, py)) {
          bx += px
          by += py
          n++
        }
      }
      if (n) {
        // aim at the middle of the open arc, then step out only as far as needed
        const tx = bx / n - e.x, ty = by / n - e.y, tl = Math.hypot(tx, ty) || 1
        for (let s = 1; s <= rad + 2; s++) {
          const px = e.x + tx / tl * s, py = e.y + ty / tl * s
          if (!this.blocked(px, py)) {
            e.x = px
            e.y = py
            return
          }
        }
        // the arc's middle is itself blocked (a notch): take any open sample
        for (let a = 0; a < 16; a++) {
          const px = e.x + Math.cos(a * Math.PI / 8) * rad, py = e.y + Math.sin(a * Math.PI / 8) * rad
          if (!this.blocked(px, py)) {
            e.x = px
            e.y = py
            return
          }
        }
      }
    }
  }
}
