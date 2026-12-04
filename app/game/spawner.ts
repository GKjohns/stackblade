// Who lives where. Each region keeps a small standing population from its own enemy table
// (regions/<id>.ts): groups spawn off screen, up to a cap, on a respawn timer; they hold a
// leash around where they spawned and are dropped once the hero is far away. Also runs the
// one scripted encounter (the Cold Hearth guard that seals the Cinderwake shrine).
import type { Actor } from './actors'
import { ENEMY_STATS, spawnEnemy } from './enemies'
import { LAYOUT } from './layout'
import type { Legend, Shrine } from './legend'
import { C } from './palette'
import type { Particles } from './particles'
import type { EnemyKind, EnemyTable } from './regions/types'
import type { Rng } from './rng'
import { Kind, sideOf, type World } from './world'

export const SPAWN_MIN = 215 // px from the hero: past the screen edge
export const SPAWN_MAX = 340
export const DESPAWN = 500

export interface SpawnHost {
  world: World
  hero: Actor
  enemies: Actor[]
  rng: Rng
  legend: Legend
  fx: Particles
  banner: { text: string, t: number } | null
}

function pickType(t: EnemyTable['table'], rng: Rng): EnemyKind {
  let total = 0
  for (const k in t) total += t[k as EnemyKind]!
  let r = rng() * total
  for (const k in t) {
    r -= t[k as EnemyKind]!
    if (r <= 0) return k as EnemyKind
  }
  return 'slime'
}

type EncState = 'idle' | 'camp' | 'active' | 'cleared'

export class Spawner {
  paused = false // tests: no ambient spawns, no encounter
  private timers: number[] = []
  private tick = 0
  enc: { state: EncState, t: number, wolf: boolean } = { state: 'idle', t: 0, wolf: false }

  update(g: SpawnHost, dt: number) {
    if (this.paused) return
    this.tick -= dt
    if (this.tick > 0) return
    const step = 0.25 - this.tick
    this.tick = 0.25
    const h = g.hero, w = g.world
    if (h.state === 'dead') return
    // drop whoever the hero has left far behind (never the encounter's guard)
    for (const e of g.enemies) if (e.home && !e.enc && Math.hypot(e.x - h.x, e.y - h.y) > DESPAWN) e.gone = true
    this.encounter(g, step)
    const ri = w.regionAt(h.x, h.y)
    if (!ri) return
    const reg = w.regions[ri - 1]!, T = reg.def.enemies
    if (T.maxAlive <= 0 || (T.afterFirstShrine && g.legend.claimed.size === 0)) return
    let alive = 0
    for (const e of g.enemies) if (e.region === ri && !e.dead && !e.gone) alive++
    this.timers[ri] = (this.timers[ri] ?? 1.5) - step
    if (alive >= T.maxAlive || this.timers[ri]! > 0) return
    const n = Math.min(T.maxAlive - alive, T.groupSize[0] + Math.floor(g.rng() * (T.groupSize[1] - T.groupSize[0] + 1)))
    const side = sideOf(h.x, h.y)
    for (let tries = 0; tries < 70; tries++) {
      const dx = g.rng() * 2 - 1, dy = g.rng() * 2 - 1
      if (dx * dx + dy * dy > 1) continue
      const x = reg.cx + dx * reg.rx, y = reg.cy + dy * reg.ry
      const d = Math.hypot(x - h.x, y - h.y)
      if (d < (tries < 45 ? SPAWN_MIN : 150) || d > SPAWN_MAX) continue
      if (w.regionAt(x, y) !== ri || !this.spot(w, x, y, 9)) continue
      if (tries < 45 && sideOf(x, y) !== side) continue
      if (T.safeZone && Math.hypot(x - T.safeZone[0], y - T.safeZone[1]) < T.safeZone[2]) continue
      if (T.avoid?.some(z => Math.hypot(x - z[0], y - z[1]) < z[2])) continue
      if (g.legend.shrines.some(s => Math.hypot(s.x - x, s.y - y) < 70)) continue
      const type = pickType(T.table, g.rng) // one kind per group: a pack, not a zoo
      let made = 0
      for (let k = 0; k < n * 6 && made < n; k++) {
        const a = g.rng() * Math.PI * 2, r = made ? 12 + g.rng() * 18 : 0
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r
        if (!this.spot(w, px, py, ENEMY_STATS[type].r + 2)) continue
        const e = spawnEnemy(type, px, py)
        e.home = { x: px, y: py }
        e.region = ri
        e.aggro = false
        e.facing = Math.atan2(h.y - py, h.x - px)
        g.enemies.push(e)
        made++
      }
      break
    }
    // fill a fresh region briskly, then settle to its respawn rhythm
    this.timers[ri] = alive + n < T.maxAlive * 0.6 ? 5 : T.respawnS
  }

  private spot(w: World, x: number, y: number, pad: number) {
    const k = w.kindAt(x, y)
    return (k === Kind.Grass || k === Kind.Dirt) && !w.solidNear(x, y, pad)
  }

  // ---- the Cold Hearth: four goblins camp inside the stone ring; stepping in wakes them and
  // a wolf joins two seconds later. The shrine stays sealed until they are all dead.
  private encounter(g: SpawnHost, step: number) {
    const E = LAYOUT.encounters[0], enc = this.enc
    if (!E || enc.state === 'cleared') return
    const shrine: Shrine | undefined = g.legend.shrines.find(s => s.item.id === E.shrine)
    if (!shrine || shrine.claimed) return
    if (!shrine.sealed) {
      enc.state = 'cleared'
      return
    }
    const h = g.hero, w = g.world
    const d = Math.hypot(h.x - E.trigger.x, h.y - E.trigger.y)
    const guard = g.enemies.filter(e => e.enc && !e.dead && !e.gone)
    if (enc.state === 'idle') {
      if (d > 430) return
      const n = E.spawns.find(s => s.type === 'goblin')?.count ?? 4
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2 + 0.6
        const x = shrine.x + Math.cos(a) * 30, y = shrine.y + Math.sin(a) * 26
        const e = spawnEnemy('goblin', x, y)
        e.spawnT = 1
        e.state = 'idle'
        e.home = { x, y }
        e.enc = true
        e.aggro = false
        e.facing = Math.PI // they watch the way in (west)
        g.enemies.push(e)
      }
      enc.state = 'camp'
      return
    }
    if (enc.state === 'camp') {
      if (d > 560) {
        for (const e of guard) e.gone = true
        enc.state = 'idle'
      } else if (d < E.trigger.r || guard.some(e => e.aggro || e.hp < e.maxHp)) {
        for (const e of guard) e.aggro = true
        enc.state = 'active'
        enc.t = 0
        enc.wolf = false
        g.banner = { text: 'THE COLD HEARTH', t: 0 }
      }
      return
    }
    // active
    enc.t += step
    if (!enc.wolf && enc.t >= 2) {
      enc.wolf = true
      // the wolf comes in from the far side of the ring
      const away = Math.atan2(E.trigger.y - h.y, E.trigger.x - h.x)
      for (let t = 0; t < 24; t++) {
        const a = away + (g.rng() - 0.5) * 2.4, r = E.spawnRing[1] + g.rng() * 14
        const x = E.trigger.x + Math.cos(a) * r, y = E.trigger.y + Math.sin(a) * r
        if (!this.spot(w, x, y, 9)) continue
        const e = spawnEnemy('wolf', x, y)
        e.home = { x, y }
        e.enc = true
        e.aggro = true
        g.enemies.push(e)
        g.fx.ring(x, y, C.cream, 0.5, 14)
        break
      }
      return
    }
    if (enc.wolf && guard.length === 0) {
      enc.state = 'cleared'
      shrine.sealed = false
      g.banner = { text: 'THE HEARTH WAKES', t: 0 }
      g.fx.ring(shrine.x, shrine.y, C.gold, 0.6, 46)
      g.fx.ring(shrine.x, shrine.y, C.white, 0.45, 30)
    } else if (d > 640) {
      // he ran: the camp resets
      for (const e of guard) e.gone = true
      enc.state = 'idle'
    }
  }
}
