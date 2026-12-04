// The legendary system: what is claimed / equipped, the shrines, the claim sequence, and the
// gameplay side of charged finishers (delayed bursts, shockwaves, the flame wave). Visual-only
// effects are queued here as plain data and drawn by fx/gearFx.ts.
//
// Two clocks, like the rest of the game: sim() runs on game time (so hit stop freezes it),
// update() runs on real time (the claim sequence slows game time itself).
import { setState, type Actor } from './actors'
import type { Ctx } from './ctx'
import { GEAR, ITEMS, loadoutKey, WEAPONS, type GearSnapshot, type ItemDef, type Swing, type WeaponDef } from './gear'
import { setHeroLoadout } from './heroAnim'
import { C } from './palette'
import { PK } from './particles'
import { LAYOUT } from './layout'
import { Kind, type World } from './world'

export interface Shrine {
  item: ItemDef
  x: number
  y: number
  claimed: boolean
  phase: number
  hidden: boolean // tucked away: no chevron until discovered
  discovered: boolean // the hero has been within DISCOVER_R of it (always true for plain shrines)
  seen: boolean // has been on screen: shows on the minimap
  sealed: boolean // guarded: cannot be claimed until its encounter is cleared
}
export const DISCOVER_R = 110 // px: a hidden shrine earns its chevron once the hero has been this close
export const CHEVRON_R = 520 // px: chevrons only point at shrines this near

export type FxKind = 'ring' | 'pillar' | 'crater' | 'spike' | 'wave' | 'beam' | 'trail' | 'burst' | 'flash' | 'glint'
export interface Fx {
  kind: FxKind
  x: number
  y: number
  z: number
  t: number // game seconds alive (negative = still delayed)
  life: number
  colors: [number, number, number]
  r0: number
  r1: number
  dir: number
  x2: number
  y2: number
  v: number // variant / seed
  hz?: Hazard
}

export interface Hazard {
  kind: 'ring' | 'wave' | 'burst'
  x: number
  y: number
  dir: number
  t: number
  delay: number
  life: number
  r0: number
  r1: number
  speed: number
  dmg: number
  stopMs: number
  hit: Set<number>
  onFire?: () => void
}

export interface Claim {
  shrine: Shrine
  T: number // real seconds
  fromKey: number
  flashed: boolean
  equipped: boolean
  ended: boolean
  ix: number // where the item started (the shrine)
  iy: number
}

// claim timeline (real seconds)
export const CLAIM = { rise: 0.42, flash: 0.56, equip: 1.45, sweep: 0.42, end: 2.3 }
export const CARD_LIFE = 3.0
export const EQUIP_SWEEP = 0.4 // bottom-to-top assemble on any loadout change

export const SHRINE_R = 10

const ease = (k: number) => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k)

export class Legend {
  weaponIdx = 0
  worn = 0
  claimed = new Set<string>()
  shrines: Shrine[] = []
  fx: Fx[] = []
  hazards: Hazard[] = []
  claim: Claim | null = null
  card: { item: ItemDef, T: number } | null = null
  seenClaim = false
  realT = 0
  equipT = 9 // real s since the last loadout change
  equipFrom = 0
  equipColors: [number, number, number] = [C.white, C.cyan, C.sky]
  // camera / grade contributions, eased here and read by the renderer
  cine = 0 // 0..1 push-in
  dim = 0 // 0..1 world dims around the hero
  pan = 0 // px the horizon drops (room for the raised item)
  chargeSeed = 1
  onChange: ((s: GearSnapshot) => void) | null = null
  private onHit: (e: Actor, sw: Swing) => void = () => {}

  constructor(world: World) {
    this.placeShrines(world)
  }

  get key() { return loadoutKey(this.weaponIdx, this.worn) }
  weapon(): WeaponDef { return WEAPONS[this.weaponIdx]! }
  has(bit: number) { return (this.worn & bit) !== 0 }
  colors(): [number, number, number] { return this.weapon().colors }

  // ------------------------------------------------------------ shrines
  // Shrine positions come from the layout JSON, matched by legendary id. Props are planted
  // around them (the engine reserves the ground), so the nudge is a few px at most and the
  // island shrine never leaves its island.
  private placeShrines(world: World) {
    const ok = (x: number, y: number) => {
      for (let a = 0; a < 8; a++) {
        const k = world.kindAt(x + Math.cos(a * Math.PI / 4) * 13, y + Math.sin(a * Math.PI / 4) * 13)
        if (k !== Kind.Grass && k !== Kind.Dirt && k !== Kind.Bank) return false
      }
      return !world.solidNear(x, y, 20)
    }
    ITEMS.forEach((item, i) => {
      const L = LAYOUT.shrines.find(s => s.legendary === item.id)
      if (!L) throw new Error(`no shrine for ${item.id} in world_layout.json`)
      let x = L.x, y = L.y
      search: for (let r = 0; r <= 12; r += 4) {
        for (let a = 0; a < (r ? 8 : 1); a++) {
          const px = L.x + Math.cos(a * Math.PI / 4 + i) * r, py = L.y + Math.sin(a * Math.PI / 4 + i) * r
          if (ok(px, py)) {
            x = Math.round(px)
            y = Math.round(py)
            break search
          }
        }
      }
      this.shrines.push({ item, x, y, claimed: false, phase: i * 1.7, hidden: L.hidden, discovered: !L.hidden, seen: false, sealed: L.guarded })
    })
    for (const s of this.shrines) world.addSolid({ x: s.x, y: s.y, r: SHRINE_R })
  }

  // ------------------------------------------------------------ loadout
  private setLoadout(weapon: number, worn: number, colors: [number, number, number]) {
    const from = this.key
    this.weaponIdx = weapon
    this.worn = worn
    if (this.key !== from) {
      this.equipFrom = from
      this.equipT = 0
      this.equipColors = colors
      setHeroLoadout(this.key)
    }
    this.changed()
  }

  equipWeapon(i: number) {
    if (this.claim || i < 0 || i >= WEAPONS.length) return false
    if (i > 0 && !this.claimed.has(WEAPONS[i]!.id)) return false
    this.setLoadout(i, this.worn, WEAPONS[i]!.colors)
    return true
  }

  toggleGear(i: number) {
    const g = GEAR[i]
    if (this.claim || !g || !this.claimed.has(g.id)) return false
    this.setLoadout(this.weaponIdx, this.worn ^ g.bit, g.colors)
    return true
  }

  // Demo key: every legendary, no ceremony.
  grantAll() {
    if (this.claim) return
    for (const it of ITEMS) this.claimed.add(it.id)
    for (const s of this.shrines) s.claimed = true
    this.setLoadout(this.weaponIdx || 1, 7, [C.white, C.yellow, C.gold])
  }

  resetAll() {
    if (this.claim) return
    this.claimed.clear()
    for (const s of this.shrines) s.claimed = false
    this.card = null
    this.setLoadout(0, 0, [C.white, C.cyan, C.sky])
  }

  snapshot(): GearSnapshot {
    const items = [
      { id: WEAPONS[0]!.id, kind: 'weapon', name: WEAPONS[0]!.name, title: WEAPONS[0]!.title, ability: WEAPONS[0]!.ability, claimed: true, equipped: this.weaponIdx === 0, key: '1' },
      ...ITEMS.map((it) => {
        const equipped = it.kind === 'weapon' ? this.weaponIdx === it.index : (this.worn & GEAR[it.index]!.bit) !== 0
        return { id: it.id, kind: it.kind, name: it.name, title: it.title, ability: it.ability, claimed: this.claimed.has(it.id), equipped, key: it.kind === 'weapon' ? String(it.index + 1) : String(it.index + 5) }
      })
    ]
    items.sort((a, b) => (a.kind === 'weapon' ? 0 : 1) - (b.kind === 'weapon' ? 0 : 1) || a.key.localeCompare(b.key))
    return { weapon: this.weaponIdx, worn: this.worn, claimed: [...this.claimed], items }
  }

  private changed() { this.onChange?.(this.snapshot()) }

  // ------------------------------------------------------------ real-time: claim sequence + lenses
  update(ctx: Ctx, realDt: number, pressed: boolean) {
    this.realT += realDt
    this.equipT += realDt
    if (this.card) {
      this.card.T += realDt
      if (this.card.T > CARD_LIFE) this.card = null
    }
    const h = ctx.hero, hc = ctx.heroCtl
    let scale = 1, cine = 0, dim = 0, pan = 0
    const c = this.claim
    if (c) {
      if (h.state !== 'claim') {
        // something else took him (he died mid-claim): hand over what he reached for anyway
        if (!c.equipped) this.grant(c)
        this.claim = null
      } else {
        c.T += realDt
        // after the first time, attack / dodge skips straight to the equip beat
        if (pressed && this.seenClaim && c.T > 0.25 && c.T < CLAIM.equip - 0.05) {
          c.T = CLAIM.equip - 0.05
          if (!c.flashed) this.claimFlash(ctx, c)
        }
        const T = c.T
        if (T < CLAIM.equip + CLAIM.sweep) {
          hc.claimClip = 'claim'
          const tk = T * 36
          hc.claimTick = tk < 17 ? tk : 17 + ((T - 17 / 36) * 60) % 20
        } else {
          hc.claimClip = 'claimEnd'
          hc.claimTick = (T - CLAIM.equip - CLAIM.sweep) * 60
        }
        if (!c.flashed && T >= CLAIM.flash) this.claimFlash(ctx, c)
        if (!c.equipped && T >= CLAIM.equip) this.grant(c)
        if (!c.ended && T >= CLAIM.equip + CLAIM.sweep) {
          c.ended = true
          ctx.feel.addTrauma(0.45)
          if (ctx.s.zoomPunch) ctx.feel.zoom = 1
          const col = c.shrine.item.colors
          this.add('ring', h.x, h.y, { colors: col, r0: 6, r1: 64, life: 0.4 })
          this.add('ring', h.x, h.y, { colors: col, r0: 4, r1: 40, life: 0.5, t: -0.08 })
          this.add('burst', h.x, h.y, { z: 34, colors: col, r1: 46, life: 0.3 })
        }
        const out = ease((CLAIM.end - T) / 0.3)
        const inn = ease(T / 0.34)
        scale = T < CLAIM.end - 0.3 ? 1 - 0.97 * inn : 1 - 0.97 * out
        // push in while the item comes to him; the flash cuts back out to the wide shot + title card
        cine = T < CLAIM.flash ? inn : 0
        dim = Math.min(inn, out)
        pan = 14 * Math.min(inn, out)
        if (T >= CLAIM.end) {
          this.claim = null
          this.seenClaim = true
          setState(h, 'idle')
          hc.iframes = Math.max(hc.iframes, 1.2)
          hc.holdT = 0
        }
      }
    } else if (h.state === 'charge' && hc.tier >= 3) {
      // the long hold: the world leans in
      const k = Math.min(1, hc.tierT / 0.5)
      scale = 1 - 0.2 * k
      dim = 0.5 + 0.34 * k
    } else if (h.state === 'charge' && hc.tier === 2) {
      dim = 0.5 * Math.min(1, hc.tierT / 0.4)
    } else if (h.state === 'release' && hc.relTier === 3 && h.stateT < 0.22) {
      dim = 0.84
    }
    ctx.feel.ext = scale
    const k = 1 - Math.exp(-realDt * 14)
    this.cine = c ? cine : this.cine + (0 - this.cine) * k
    this.dim = c ? dim : this.dim + (dim - this.dim) * k
    this.pan = c ? pan : this.pan + (0 - this.pan) * k
  }

  private startClaim(ctx: Ctx, s: Shrine) {
    const h = ctx.hero, hc = ctx.heroCtl
    s.claimed = true
    this.claim = { shrine: s, T: 0, fromKey: this.key, flashed: false, equipped: false, ended: false, ix: s.x, iy: s.y }
    setState(h, 'claim')
    h.vx = h.vy = h.kx = h.ky = 0
    h.z = 0
    h.vz = 0
    // he turns to face the camera
    h.facing = Math.atan2(Math.cos(ctx.camAngle), -Math.sin(ctx.camAngle))
    hc.iframes = Math.max(hc.iframes, CLAIM.end + 0.5)
    hc.tier = 0
    hc.holdT = 0
    hc.claimClip = 'claim'
    hc.claimTick = 0
    if (ctx.s.feelDebug) ctx.debug(`CLAIM ${s.item.name}`, s.item.colors[1])
  }

  private claimFlash(ctx: Ctx, c: Claim) {
    c.flashed = true
    const h = ctx.hero, col = c.shrine.item.colors
    ctx.feel.impact(0.06)
    ctx.feel.addTrauma(0.55)
    this.card = { item: c.shrine.item, T: 0 }
    this.add('ring', h.x, h.y, { colors: col, r0: 8, r1: 90, life: 0.5 })
    this.add('ring', h.x, h.y, { colors: col, r0: 4, r1: 56, life: 0.6, t: -0.1 })
  }

  private grant(c: Claim) {
    c.equipped = true
    const it = c.shrine.item
    this.claimed.add(it.id)
    if (it.kind === 'weapon') this.setLoadout(it.index, this.worn, it.colors)
    else this.setLoadout(this.weaponIdx, this.worn | GEAR[it.index]!.bit, it.colors)
  }

  // ------------------------------------------------------------ game-time: hazards + fx
  sim(ctx: Ctx, dt: number, onHit: (e: Actor, sw: Swing) => void) {
    this.onHit = onHit
    const h = ctx.hero, hc = ctx.heroCtl
    for (const f of this.fx) f.t += dt
    this.fx = this.fx.filter(f => f.t < f.life)
    for (const z of this.hazards) {
      if (z.delay > 0) {
        z.delay -= dt
        continue
      }
      const first = z.t === 0
      z.t += dt
      if (first) z.onFire?.()
      const k = Math.min(1, z.t / z.life)
      for (const e of ctx.enemies) {
        if (e.dead || e.spawnT < 1 || e.state === 'dying' || z.hit.has(e.id)) continue
        const dx = e.x - z.x, dy = e.y - z.y
        let inside: boolean
        if (z.kind === 'burst') inside = Math.hypot(dx, dy) <= z.r1 + e.r
        else if (z.kind === 'ring') inside = Math.hypot(dx, dy) <= z.r0 + (z.r1 - z.r0) * (1 - (1 - k) * (1 - k)) + e.r
        else {
          const fx = Math.cos(z.dir), fy = Math.sin(z.dir)
          const along = dx * fx + dy * fy - z.speed * z.t, side = Math.abs(-dx * fy + dy * fx)
          inside = along > -16 && along < 12 && side < z.r0 + (z.r1 - z.r0) * k + e.r
        }
        if (!inside) continue
        z.hit.add(e.id)
        this.strike(ctx, e, z.dmg, z.stopMs)
      }
      if (z.kind === 'wave' && ctx.s.particles) {
        const fx = Math.cos(z.dir), fy = Math.sin(z.dir), hw = z.r0 + (z.r1 - z.r0) * k
        for (let i = 0; i < 2; i++) {
          const u = (ctx.fx.rng() - 0.5) * 2 * hw
          const px = z.x + fx * (z.speed * z.t - Math.abs(u) * 0.35) - fy * u, py = z.y + fy * (z.speed * z.t - Math.abs(u) * 0.35) + fx * u
          ctx.fx.add({ kind: PK.Ember, x: px, y: py, z: 2 + ctx.fx.rng() * 6, vz: 30 + ctx.fx.rng() * 40, vx: -fx * 30, vy: -fy * 30, life: 0.3 + ctx.fx.rng() * 0.35, color: [C.yellow, C.amber, C.red][Math.floor(ctx.fx.rng() * 3)]!, size: ctx.fx.rng() < 0.5 ? 2 : 1 })
        }
      }
    }
    this.hazards = this.hazards.filter(z => z.delay > 0 || (z.kind === 'burst' ? z.t === 0 : z.t < z.life))

    // what he has found: a hidden shrine is discovered up close, any shrine is seen on screen
    for (const s of this.shrines) {
      const d = Math.hypot(s.x - h.x, s.y - h.y)
      if (d < DISCOVER_R) s.discovered = true
      if (d < (s.hidden ? DISCOVER_R : 190)) s.seen = true
    }
    // walk into a shrine to claim it
    if (!this.claim && (h.state === 'idle' || h.state === 'run' || h.state === 'charge') && h.z <= 0) {
      for (const s of this.shrines) {
        if (!s.claimed && !s.sealed && Math.hypot(s.x - h.x, s.y - h.y) < SHRINE_R + h.r + 4.5) {
          this.startClaim(ctx, s)
          break
        }
      }
    }

    // winding up kicks dust and, at full charge, keeps the ground trembling
    if (h.state === 'charge' && hc.tier > 0) {
      if (hc.tier >= 3) ctx.feel.trauma = Math.max(ctx.feel.trauma, 0.2)
      if (ctx.s.particles && ctx.fx.rng() < dt * (4 + hc.tier * 5)) {
        const a = ctx.fx.rng() * Math.PI * 2, r = 12 + hc.tier * 5
        ctx.fx.add({
          kind: PK.Dust, x: h.x + Math.cos(a) * r, y: h.y + Math.sin(a) * r, z: 1, vx: -Math.cos(a) * 16, vy: -Math.sin(a) * 16, vz: 26 + hc.tier * 10,
          life: 0.4 + ctx.fx.rng() * 0.3, color: ctx.fx.rng() < 0.5 ? C.cream : C.tan, size: ctx.fx.rng() < 0.35 ? 2 : 1, drag: 2
        })
      }
    }
  }

  private strike(ctx: Ctx, e: Actor, dmg: number, stopMs: number) {
    const w = this.weapon()
    this.onHit(e, { ...w.swings[2]!, dmg, big: true, stopMs, sparks: w.sparks, kb: 230 })
  }

  add(kind: FxKind, x: number, y: number, o: Partial<Fx> = {}) {
    const f: Fx = { kind, x, y, z: 0, t: 0, life: 0.4, colors: this.colors(), r0: 0, r1: 20, dir: 0, x2: x, y2: y, v: this.fx.length, ...o }
    this.fx.push(f)
    if (this.fx.length > 90) this.fx.shift()
    return f
  }

  private hazard(z: Partial<Hazard> & { kind: Hazard['kind'], x: number, y: number, dmg: number }) {
    const hz: Hazard = { dir: 0, t: 0, delay: 0, life: 0.3, r0: 0, r1: 20, speed: 0, stopMs: 60, hit: new Set(), ...z }
    this.hazards.push(hz)
    return hz
  }

  // ------------------------------------------------------------ charge events (from hero.ts)
  onChargeStart(_ctx: Ctx) {
    this.chargeSeed = (this.chargeSeed * 7 + 3) % 97
  }

  onTier(ctx: Ctx, tier: number) {
    const h = ctx.hero, col = this.colors()
    ctx.feel.addTrauma(0.1 + tier * 0.1)
    this.add('ring', h.x, h.y, { colors: col, r0: 6, r1: 22 + tier * 14, life: 0.28 + tier * 0.04 })
    this.add('burst', h.x, h.y, { z: 24, colors: col, r1: 14 + tier * 9, life: 0.22 })
    if (tier === 3) {
      this.add('ring', h.x, h.y, { colors: col, r0: 4, r1: 84, life: 0.45, t: -0.06 })
      if (ctx.s.zoomPunch) ctx.feel.zoom = 0.7
      if (ctx.s.particles) ctx.fx.chunks(h.x, h.y, 1, [C.brown, C.brownL, C.greenD, C.green], 12)
    }
    if (ctx.s.particles) ctx.fx.dust(h.x, h.y, 4 + tier * 3, 1 + tier * 0.4)
    if (ctx.s.feelDebug) ctx.debug(tier === 3 ? `CHARGE MAX - ${this.weapon().l3Name}` : `CHARGE L${tier}`, col[1])
  }

  onRelease(ctx: Ctx, tier: number) {
    const h = ctx.hero
    if (ctx.s.particles) ctx.fx.dust(h.x, h.y, 3 + tier * 3, 1.2)
  }

  shockwave(ctx: Ctx, x: number, y: number, reach: number) {
    const col = this.colors()
    ctx.feel.addTrauma(0.5)
    this.add('ring', x, y, { colors: col, r0: reach * 0.6, r1: reach + 46, life: 0.34, v: 3 })
    this.add('ring', x, y, { colors: col, r0: reach * 0.3, r1: reach + 20, life: 0.4, t: -0.05 })
    this.hazard({ kind: 'ring', x, y, r0: reach * 0.6, r1: reach + 44, life: 0.3, dmg: 2 + this.weapon().chargeDmg, stopMs: 50 })
    if (ctx.s.particles) {
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * Math.PI * 2
        ctx.fx.add({ kind: PK.Dust, x: x + Math.cos(a) * reach * 0.7, y: y + Math.sin(a) * reach * 0.7, z: 1, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, vz: 14, life: 0.4, color: i % 2 ? C.cream : C.tan, size: 2, drag: 5 })
      }
    }
  }

  // The big one (leaping finishers). Common: longest hit stop, impact frame, pillar, rings, debris.
  l3Impact(ctx: Ctx, x: number, y: number, facing: number) {
    const w = this.weapon(), col = w.colors
    const fx = Math.cos(facing), fy = Math.sin(facing)
    this.slam(ctx, x, y, col, 1)
    if (w.l3 === 'rootquake') {
      this.hazard({ kind: 'burst', x, y, r1: 48, dmg: 10, stopMs: 0 })
      // a spine of roots tears forward out of the ground
      for (let i = 0; i < 6; i++) {
        const side = (i % 2 ? 1 : -1) * (4 + (i * 5) % 7)
        const px = x + fx * (26 + i * 22) - fy * side, py = y + fy * (26 + i * 22) + fx * side
        this.hazard({
          kind: 'burst', x: px, y: py, r1: 25, dmg: 6, stopMs: 0, delay: 0.07 + i * 0.055,
          onFire: () => {
            this.add('spike', px, py, { life: 1.15 + i * 0.05, v: i, colors: col })
            this.add('ring', px, py, { colors: col, r0: 3, r1: 22, life: 0.22 })
            ctx.feel.addTrauma(0.22)
            if (ctx.s.particles) {
              ctx.fx.chunks(px, py, 1, [C.brown, C.brownL, C.greenD, C.greenL], 7)
              ctx.fx.dust(px, py, 4, 1.1)
            }
          }
        })
      }
      for (let i = 0; i < 5; i++) {
        const a = facing + Math.PI * 0.5 + i / 4 * Math.PI
        this.add('spike', x + Math.cos(a) * 24, y + Math.sin(a) * 24, { life: 0.9, v: i + 6, colors: col, t: -0.03 * i })
      }
    } else if (w.l3 === 'firewave') {
      this.hazard({ kind: 'burst', x, y, r1: 46, dmg: 7, stopMs: 0 })
      const hz = this.hazard({ kind: 'wave', x, y, dir: facing, speed: 250, life: 1.0, r0: 30, r1: 58, dmg: 6, stopMs: 70, delay: 0.02 })
      this.add('wave', x, y, { hz, life: 1.1, colors: col, dir: facing })
    } else {
      this.hazard({ kind: 'burst', x, y, r1: 66, dmg: 8, stopMs: 0 })
    }
    if (ctx.s.feelDebug) ctx.debug(w.l3Name, col[1])
  }

  private slam(ctx: Ctx, x: number, y: number, col: [number, number, number], k: number) {
    ctx.feel.hitStop(230 * k, 0.3)
    ctx.feel.impact(0.05)
    ctx.feel.addTrauma(1)
    if (ctx.s.zoomPunch) ctx.feel.zoom = 1
    this.add('flash', x, y, { life: 0.07, colors: col })
    this.add('crater', x, y, { life: 3.2, r1: 30 * k, colors: col, v: this.chargeSeed })
    this.add('pillar', x, y, { life: 0.6, r1: 17 * k, colors: col })
    this.add('ring', x, y, { colors: col, r0: 8, r1: 74 * k, life: 0.34, v: 3 })
    this.add('ring', x, y, { colors: col, r0: 6, r1: 100 * k, life: 0.46, t: -0.07 })
    this.add('ring', x, y, { colors: col, r0: 4, r1: 128 * k, life: 0.6, t: -0.15 })
    this.add('burst', x, y, { z: 6, colors: col, r1: 60 * k, life: 0.28 })
    if (ctx.s.particles) {
      ctx.fx.chunks(x, y, 2, [C.brown, C.brownL, C.brownD, C.greenD, C.green, C.grey2], Math.round(40 * k))
      ctx.fx.dust(x, y, 18, 2.2)
      for (let i = 0; i < 20; i++) {
        const a = i / 20 * Math.PI * 2
        ctx.fx.sparks(x, y, 4, { x: Math.cos(a), y: Math.sin(a) }, 1, [col[i % 3]!])
      }
    }
  }

  cometStart(ctx: Ctx, x: number, y: number, _facing: number) {
    const col = this.colors()
    ctx.feel.addTrauma(0.4)
    this.add('ring', x, y, { colors: col, r0: 6, r1: 40, life: 0.25 })
    if (ctx.s.particles) ctx.fx.dust(x, y, 10, 1.6)
  }

  cometEnd(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, facing: number) {
    const col = this.colors()
    this.add('trail', x0, y0, { x2: x1, y2: y1, colors: col, life: 0.5 })
    const tx = x1 + Math.cos(facing) * 30, ty = y1 + Math.sin(facing) * 30
    this.slam(ctx, tx, ty, col, 0.7)
    this.hazard({ kind: 'burst', x: tx, y: ty, r1: 40, dmg: 5, stopMs: 0 })
    // moonfall: the sky answers along the path he cut
    const n = 5
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n
      const px = x0 + (x1 - x0) * k, py = y0 + (y1 - y0) * k
      this.hazard({
        kind: 'burst', x: px, y: py, r1: 24, dmg: 3, stopMs: 0, delay: 0.12 + i * 0.07,
        onFire: () => {
          this.add('beam', px, py, { colors: col, life: 0.34, r1: 5 })
          this.add('ring', px, py, { colors: col, r0: 2, r1: 20, life: 0.22 })
          ctx.feel.addTrauma(0.16)
          if (ctx.s.particles) ctx.fx.sparks(px, py, 2, { x: 0, y: -1 }, 5, [C.white, C.pink, C.plum])
        }
      })
    }
    if (ctx.s.feelDebug) ctx.debug(this.weapon().l3Name, col[1])
  }

  // Combo finisher signatures.
  onFinisher(ctx: Ctx, h: Actor, sw: Swing) {
    const w = this.weapon(), col = w.colors
    const fx = Math.cos(h.facing), fy = Math.sin(h.facing)
    if (w.id === 'rootbreaker') {
      const px = h.x + fx * sw.reach * 0.8, py = h.y + fy * sw.reach * 0.8
      this.hazard({
        kind: 'burst', x: px, y: py, r1: 30, dmg: 2, stopMs: 0, delay: 0.07,
        onFire: () => {
          for (let i = 0; i < 3; i++) {
            const a = h.facing + (i - 1) * 1.1
            this.add('spike', px + Math.cos(a) * 11, py + Math.sin(a) * 11, { life: 0.85, v: i + 2, colors: col, t: -0.03 * i })
          }
          this.add('ring', px, py, { colors: col, r0: 4, r1: 34, life: 0.26 })
          ctx.feel.addTrauma(0.3)
          if (ctx.s.particles) ctx.fx.chunks(px, py, 1, [C.brown, C.brownL, C.greenD, C.greenL], 10)
        }
      })
    } else if (w.id === 'cinderwake') {
      const hz = this.hazard({ kind: 'wave', x: h.x + fx * 16, y: h.y + fy * 16, dir: h.facing, speed: 250, life: 0.5, r0: 13, r1: 24, dmg: 2, stopMs: 40, delay: 0.03 })
      this.add('wave', hz.x, hz.y, { hz, life: 0.55, colors: col, dir: h.facing })
    } else if (w.id === 'moonthorn') {
      this.add('ring', h.x + fx * sw.reach, h.y + fy * sw.reach, { colors: col, r0: 3, r1: 26, life: 0.24 })
    }
  }

  glideTrail(ctx: Ctx, h: Actor) {
    if (!ctx.s.particles || ctx.fx.rng() > 0.55) return
    const r = ctx.fx.rng
    ctx.fx.add({
      kind: PK.Leaf, x: h.x + (r() - 0.5) * 10, y: h.y + (r() - 0.5) * 10, z: 6 + r() * 16, vx: -h.vx * 0.08, vy: -h.vy * 0.08, vz: -8 - r() * 8,
      life: 0.5 + r() * 0.5, color: r() < 0.7 ? C.white : C.cream, phase: r() * 6.28
    })
  }

  airHop(ctx: Ctx, h: Actor) {
    const col = GEAR[2]!.colors
    this.add('ring', h.x, h.y, { z: h.z, colors: col, r0: 3, r1: 17, life: 0.26 })
    if (ctx.s.particles) {
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * Math.PI * 2
        ctx.fx.add({ kind: PK.Ember, x: h.x + Math.cos(a) * 5, y: h.y + Math.sin(a) * 4, z: h.z, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, vz: -50, life: 0.3, color: i % 2 ? C.greenL : C.white, size: 1 })
      }
    }
    if (ctx.s.feelDebug) ctx.debug('AIR HOP', col[1])
  }
}
