// Finding your way: the compass rose (counter-rotates with the camera), the region-name toast,
// and the minimap (explored regions, the river, paths, shrines you have seen).
import { drawText, textWidth } from './font'
import type { Legend } from './legend'
import { C, TRANSPARENT } from './palette'
import { Kind, WORLD_H, WORLD_W, type World } from './world'

export interface Toast { text: string, t: number, found: boolean }
export interface NavState {
  toast: Toast | null
  explored: Uint8Array // by region index: 1 once the hero has set foot in it
  region: number // region index he is in (0 = between regions)
  mapOff?: boolean // minimap hidden (M toggles it)
}

export const TOAST_HOLD = 1.6
const TOAST_IN = 0.3, TOAST_OUT = 0.5
export const MAP_W = 48, MAP_H = 42
const MAP_CELL = WORLD_W / MAP_W // 42.67 world px per map pixel (the map is the world's 8:7)

const CLS_WOOD = 0, CLS_TRAIL = 1, CLS_RIVER = 2, CLS_PATH = 3

// One pixel per MAP_CELL world px, classified once from the ground map.
export class MiniMap {
  cls = new Uint8Array(MAP_W * MAP_H)
  reg = new Uint8Array(MAP_W * MAP_H)

  constructor(world: World) {
    for (let my = 0; my < MAP_H; my++) {
      for (let mx = 0; mx < MAP_W; mx++) {
        let water = 0, dirt = 0, walk = 0
        const count = new Map<number, number>()
        for (let sy = 0; sy < 4; sy++) {
          for (let sx = 0; sx < 4; sx++) {
            const x = Math.floor((mx + (sx + 0.5) / 4) * MAP_CELL), y = Math.floor((my + (sy + 0.5) / 4) * MAP_CELL)
            if (x >= WORLD_W || y >= WORLD_H) continue
            const k = world.kindAt(x, y)
            if (k === Kind.Water || k === Kind.Shallow || k === Kind.Bridge) water++
            if (k === Kind.Dirt) dirt++
            if (k !== Kind.Floor) walk++
            const r = world.regionAt(x, y)
            if (r) count.set(r, (count.get(r) ?? 0) + 1)
          }
        }
        let reg = 0, best = 3
        for (const [r, n] of count) {
          if (n > best) {
            best = n
            reg = r
          }
        }
        const i = my * MAP_W + mx
        this.reg[i] = reg
        this.cls[i] = water >= 4 ? CLS_RIVER : dirt >= 2 ? CLS_PATH : walk >= 6 ? CLS_TRAIL : CLS_WOOD
      }
    }
  }
}

function frame(u: Uint8Array, W: number, x0: number, y0: number, w: number, h: number) {
  for (let x = x0 - 2; x < x0 + w + 2; x++) {
    for (let y = y0 - 2; y < y0 + h + 2; y++) {
      const edge = x < x0 || y < y0 || x >= x0 + w || y >= y0 + h
      if (!edge) continue
      const outer = x === x0 - 2 || y === y0 - 2 || x === x0 + w + 1 || y === y0 + h + 1
      u[y * W + x] = outer ? C.ink : C.grey2
    }
  }
}

export interface NavHudOpts {
  world: World
  map: MiniMap
  nav: NavState
  legend?: Legend
  hero: { x: number, y: number }
  cam: number
  realTime: number
  kills: number
  slow: boolean
}

export function drawNavHud(u: Uint8Array, W: number, H: number, o: NavHudOpts) {
  const { world, map, nav } = o
  // ---------------------------------------------------------------- minimap
  const on = !nav.mapOff
  const x0 = W - 8 - (on ? MAP_W : -4), y0 = 8
  if (on) frame(u, W, x0, y0, MAP_W, MAP_H)
  for (let my = 0; on && my < MAP_H; my++) {
    for (let mx = 0; mx < MAP_W; mx++) {
      const i = my * MAP_W + mx
      const cls = map.cls[i]!, ri = map.reg[i]!
      const reg = ri ? world.regions[ri - 1]! : null
      const known = reg ? nav.explored[ri] === 1 : false
      let v: number = C.ink
      if (cls === CLS_RIVER) v = reg && !known && reg.def.hidden ? C.blue : C.sky
      else if (reg && known) v = cls === CLS_PATH ? C.tan : reg.def.mapColor
      else if (reg && !reg.def.hidden) v = cls === CLS_PATH ? C.grey3 : (mx + my) & 1 ? C.grey4 : C.navy // somewhere to go, not yet seen
      else if (cls === CLS_PATH) v = C.brown
      else if (cls === CLS_TRAIL && !reg) v = C.navy
      u[(y0 + my) * W + x0 + mx] = v
    }
  }
  const pip = (wx: number, wy: number, v: number, big: boolean) => {
    if (!on) return
    const px = x0 + Math.max(0, Math.min(MAP_W - 1, Math.floor(wx / MAP_CELL))), py = y0 + Math.max(0, Math.min(MAP_H - 1, Math.floor(wy / MAP_CELL)))
    if (big) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const X = px + dx, Y = py + dy
        if (X >= x0 && X < x0 + MAP_W && Y >= y0 && Y < y0 + MAP_H) u[Y * W + X] = C.ink
      }
    }
    u[py * W + px] = v
  }
  // shrines he has seen: lit while they still hold something
  if (o.legend) {
    for (const s of o.legend.shrines) {
      if (!s.seen && !s.claimed) continue
      pip(s.x, s.y, s.claimed ? C.grey2 : Math.floor(o.realTime * 2.5 + s.phase) % 2 ? s.item.colors[1] : s.item.colors[0], true)
    }
  }
  pip(o.hero.x, o.hero.y, Math.floor(o.realTime * 4) % 2 ? C.white : C.red, true)

  // ---------------------------------------------------------------- compass rose
  // world north on screen is (-sin, -cos) of the camera angle: the rose turns against the camera
  const cx = x0 - 13, cy = y0 + 8, R = 7
  for (let y = -R - 1; y <= R + 1; y++) {
    for (let x = -R - 1; x <= R + 1; x++) {
      const d = Math.hypot(x, y)
      if (d > R + 1.3) continue
      u[(cy + y) * W + cx + x] = d > R + 0.3 ? C.ink : d > R - 0.8 ? C.grey2 : C.navy
    }
  }
  const nx = -Math.sin(o.cam), ny = -Math.cos(o.cam)
  const line = (ax: number, ay: number, len: number, v: number) => {
    for (let k = 1; k <= len; k++) u[Math.round(cy + ay * k) * W + Math.round(cx + ax * k)] = v
  }
  line(nx, ny, R - 2, C.cream) // N
  line(-nx, -ny, R - 3, C.grey3) // S
  line(-ny, nx, R - 4, C.grey3) // E
  line(ny, -nx, R - 4, C.grey3) // W
  u[Math.round(cy + ny * (R - 1)) * W + Math.round(cx + nx * (R - 1))] = C.red // the north tip
  u[cy * W + cx] = C.white
  drawText(u, W, H, 'N', Math.round(cx + nx * (R + 5)) - 1, Math.round(cy + ny * (R + 5)) - 2, C.cream, C.ink)

  // ---------------------------------------------------------------- counters
  const right = `KILLS ${o.kills}`
  const ty0 = y0 + (on ? MAP_H : 20) + 6
  drawText(u, W, H, right, W - 8 - textWidth(right), ty0, C.cream, C.ink)
  if (o.slow) drawText(u, W, H, 'SLOW 0.25X', W - 8 - textWidth('SLOW 0.25X'), ty0 + 9, C.cyan, C.ink)

  // ---------------------------------------------------------------- region toast
  const t = nav.toast
  if (t && t.t < TOAST_IN + TOAST_HOLD + TOAST_OUT) {
    const k = t.t
    const scale = textWidth(t.text, 2) < W - 150 ? 2 : 1
    const tw = textWidth(t.text, scale)
    const ty = 40
    const shown = Math.min(t.text.length, Math.ceil(k / TOAST_IN * t.text.length))
    const out = k > TOAST_IN + TOAST_HOLD ? (k - TOAST_IN - TOAST_HOLD) / TOAST_OUT : 0
    const tx = Math.round(W / 2 - tw / 2)
    const col = t.found ? C.cyan : C.cream
    if (!(out > 0 && Math.floor(k * 18) % 2)) {
      drawText(u, W, H, t.text.slice(0, shown), tx + 1, ty + 1, C.brownD, null, scale)
      drawText(u, W, H, t.text.slice(0, shown), tx, ty, col, C.ink, scale)
      if (t.found) {
        const cap = 'A HIDDEN PLACE'
        drawText(u, W, H, cap, W / 2 - textWidth(cap) / 2, ty - 10, C.sky, C.ink)
      }
    }
    // a gold rule opens from the middle under the name, a diamond at each end
    const half = Math.round((tw / 2 + 10) * Math.min(1, k / TOAST_IN) * (1 - out))
    const ry = ty + 5 * scale + 4
    for (let x = -half; x <= half; x++) {
      const X = Math.round(W / 2) + x
      if (X < 1 || X >= W - 1) continue
      u[ry * W + X] = Math.abs(x) > half - 3 ? C.yellow : C.gold
      if (u[(ry + 1) * W + X] === TRANSPARENT) u[(ry + 1) * W + X] = C.ink
      if (u[(ry - 1) * W + X] === TRANSPARENT) u[(ry - 1) * W + X] = C.ink
    }
    if (half > 6) {
      for (const sx of [-1, 1]) {
        const X = Math.round(W / 2) + sx * (half + 3)
        for (const [dx, dy, v] of [[0, 0, C.gold], [1, 0, C.ink], [-1, 0, C.ink], [0, 1, C.ink], [0, -1, C.ink]] as const) {
          if (X + dx > 0 && X + dx < W) u[(ry + dy) * W + X + dx] = v
        }
      }
    }
  }
}
