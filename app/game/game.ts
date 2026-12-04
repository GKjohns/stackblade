// Game: owns the two clocks (realDt, gameDt), the simulation, the world's residents, camera and the hooks
// exposed for automated testing (window.advanceTime, window.render_game_to_text).
import { makeActor, setState, squash, type Actor } from './actors'
import type { Ctx, DamageNumber, DebugPop } from './ctx'
import { ENEMY_STATS, separate, spawnEnemy, updateEnemy } from './enemies'
import type { NavState } from './hud'
import { LAYOUT } from './layout'
import type { EnemyKind } from './regions/types'
import { Spawner } from './spawner'
import { toCorpse, updateCorpses } from './enemyAnim'
import { Feel, type FeelSettings, type Tier, type Vec3, type FeedbackOpts } from './feel'
import { HURT_IFRAMES, makeHeroCtl, updateHero, type HeroCtl, type Swing } from './hero'
import { Input } from './input'
import { Legend } from './legend'
import { C } from './palette'
import { Particles } from './particles'
import { Renderer } from './renderer'
import { mulberry32, type Rng } from './rng'
import { Kind, START, World, sideOf, streamDeep, streamHalf, streamX } from './world'

const STEP = 1 / 60
const ROT_TIME = 0.25

const ENEMY_COLORS: Record<string, number[]> = {
  slime: [C.sky, C.cyan, C.blue, C.white],
  goblin: [C.rust, C.orange, C.plum, C.brownD],
  wolf: [C.grey3, C.grey2, C.navy, C.grey1],
  hero: [C.red, C.white, C.salmon]
}

export class Game implements Ctx {
  world: World
  input = new Input()
  feel: Feel
  fx: Particles
  rng: Rng
  s: FeelSettings
  renderer: Renderer
  legend: Legend
  canvas: HTMLCanvasElement | null
  time = 0
  realTime = 0
  camAngle = 0
  camFrom = 0
  camTo = 0
  camT = 1
  camX = START.x
  camY = START.y
  hero!: Actor
  hc!: HeroCtl
  enemies: Actor[] = []
  corpses: Actor[] = [] // killed enemies playing their death clip (never simulated as enemies)
  numbers: DamageNumber[] = []
  pops: DebugPop[] = []
  kills = 0
  spawner = new Spawner()
  river = { x: streamX, half: streamHalf, deep: streamDeep } // for scripted tests
  nav: NavState
  private regionT = 0
  banner: { text: string, t: number } | null = null
  over = false
  overT = 0
  manual = false
  leafT = 0
  frames = 0
  private raf = 0
  private last = 0
  private hitTargets: Actor[] = []

  constructor(canvas: HTMLCanvasElement | null, settings: FeelSettings, seed = 1) {
    this.canvas = canvas
    this.s = settings
    this.rng = mulberry32(seed)
    this.fx = new Particles(mulberry32(seed + 1))
    this.world = new World(7)
    this.nav = { toast: null, explored: new Uint8Array(this.world.regions.length + 1), region: -1 }
    this.legend = new Legend(this.world) // shrines + legendary loadout (adds the pedestals to world.solids)
    this.feel = new Feel(settings, { particles: (t, p, o, n) => this.juiceParticles(t, p, o, n) })
    this.renderer = new Renderer()
    this.reset()
    this.renderer.baker.prime(0)
  }

  reset() {
    // hp is in half hearts (a dunk costs one, a hit two)
    this.hero = makeActor('hero', START.x, START.y, 10, 4)
    this.hero.facing = 0
    this.hc = makeHeroCtl(this.hero.x, this.hero.y)
    this.enemies = []
    this.corpses = []
    this.numbers = []
    this.pops = []
    this.fx.list = []
    this.kills = 0
    const paused = this.spawner.paused
    this.spawner = new Spawner()
    this.spawner.paused = paused
    // an unbeaten guard seals its shrine again
    for (const s of this.legend.shrines) if (!s.claimed && LAYOUT.shrines.find(l => l.legendary === s.item.id)?.guarded) s.sealed = true
    this.nav.region = -1
    this.nav.toast = null
    this.over = false
    this.overT = 0
    this.banner = null
    this.camX = this.hero.x
    this.camY = this.hero.y
  }

  get heroCtl() { return this.hc }

  // ------------------------------------------------------------ loop
  start() {
    this.input.attach(window)
    const tick = (ts: number) => {
      const dt = this.last ? Math.min(0.05, (ts - this.last) / 1000) : STEP
      this.last = ts
      if (!this.manual) this.step(dt)
      this.renderer.baker.drain(3)
      this.renderer.heroBank.drain(2.5)
      this.renderer.drainEnemies(1.5)
      this.render()
      this.raf = requestAnimationFrame(tick)
    }
    this.raf = requestAnimationFrame(tick)
  }

  stop() {
    cancelAnimationFrame(this.raf)
    this.input.detach(window)
  }

  advanceTime(ms: number) {
    this.manual = true
    const n = Math.max(1, Math.round(ms / (1000 * STEP)))
    for (let i = 0; i < n; i++) this.step(STEP)
    this.render()
  }

  step(realDt: number) {
    this.realTime += realDt
    this.input.pollPad()
    this.feel.update(realDt)
    // camera rotation runs on real time so it stays responsive in slow-mo / hit stop
    if (this.input.takePending('rotL')) this.rotate(-1)
    if (this.input.takePending('rotR')) this.rotate(1)
    if (this.input.takePending('restart') && this.over) this.reset()
    // legendary loadout keys + the claim sequence (real time: it slows game time itself)
    for (let i = 0; i < 4; i++) if (this.input.takePending(`w${i + 1}` as 'w1')) this.legend.equipWeapon(i)
    for (let i = 0; i < 3; i++) if (this.input.takePending(`g${i + 1}` as 'g1')) this.legend.toggleGear(i)
    if (this.input.takePending('grant')) this.legend.grantAll()
    if (this.input.takePending('map')) this.nav.mapOff = !this.nav.mapOff
    this.legend.update(this, realDt, this.input.pending.includes('attack') || this.input.pending.includes('dodge'))
    this.input.clearPending()
    if (this.camT < 1) {
      this.camT = Math.min(1, this.camT + realDt / ROT_TIME)
      const e = -(Math.cos(Math.PI * this.camT) - 1) / 2
      this.camAngle = this.camFrom + (this.camTo - this.camFrom) * e
    }
    for (const t of this.hitTargets) {
      t.flashT = Math.max(0, t.flashT - realDt)
      t.tintT = Math.max(0, t.tintT - realDt)
    }
    this.hitTargets = this.hitTargets.filter(t => t.flashT > 0 || t.tintT > 0)
    for (const p of this.pops) p.t += realDt
    this.pops = this.pops.filter(p => p.t < 1.3)
    if (this.over) this.overT += realDt

    let gdt = realDt * this.feel.timeScale()
    while (gdt > 1e-9) {
      const d = Math.min(gdt, STEP)
      this.sim(d)
      gdt -= d
    }
  }

  private rotate(dir: number) {
    this.camFrom = this.camAngle
    this.camTo = (this.camT < 1 ? this.camTo : this.camAngle) + dir * Math.PI / 4
    this.camT = 0
    this.renderer.baker.prime(this.camTo)
  }

  private sim(dt: number) {
    this.time += dt
    this.input.gameTime = this.time
    const h = this.hero
    updateHero(this, h, this.hc, dt, (e, sw) => this.onHit(e, sw))
    this.legend.sim(this, dt, (e, sw) => this.onHit(e, sw))
    if (h.state === 'dead' && !this.over) {
      this.over = true
      this.overT = 0
    }
    for (const e of this.enemies) {
      if (e.state === 'dying') {
        e.stateT += dt
        if (e.stateT > 0.06) e.dead = true
        continue
      }
      updateEnemy(this, e, dt)
    }
    separate(this.enemies)
    for (const e of this.enemies) if (e.dead && !e.gone) this.corpses.push(toCorpse(e, h))
    this.enemies = this.enemies.filter(e => !e.dead && !e.gone)
    this.corpses = updateCorpses(this.corpses, dt, this.world)
    this.fx.update(dt)
    for (const n of this.numbers) n.t += dt
    this.numbers = this.numbers.filter(n => n.t < 0.9)
    if (this.banner) this.banner.t += dt

    // the world's residents: per-region populations and the guard encounter
    if (!this.over) this.spawner.update(this, dt)

    // which region he is in: a toast when he crosses into one, and it joins the map
    const ri = this.world.regionAt(h.x, h.y)
    if (ri !== this.nav.region) {
      this.regionT += dt
      if (this.regionT > 0.2 || this.nav.region < 0) {
        this.nav.region = ri
        this.regionT = 0
        if (ri) {
          const def = this.world.regions[ri - 1]!.def
          const first = !this.nav.explored[ri]
          this.nav.explored[ri] = 1
          this.nav.toast = { text: def.name.toUpperCase(), t: 0, found: !!def.hidden && first }
        }
      }
    } else this.regionT = 0
    if (this.nav.toast) this.nav.toast.t += dt

    // camera follow (game time, so the freeze holds the frame)
    const look = h.state === 'attack' ? 6 : 12
    const tx = h.x + Math.cos(h.facing) * look, ty = h.y + Math.sin(h.facing) * look
    const k = 1 - Math.exp(-6 * dt)
    this.camX += (tx - this.camX) * k
    this.camY += (ty - this.camY) * k

    // ambient leaves from nearby canopies
    this.leafT -= dt
    if (this.leafT <= 0 && this.s.particles) {
      this.leafT = 0.09
      const trees = this.world.propsNear(this.camX, this.camY, 200, p => (p.type === 'oak' || p.type === 'birch') && Math.abs(p.x - this.camX) < 200 && Math.abs(p.y - this.camY) < 160)
      const t = trees[Math.floor(this.rng() * trees.length)]
      if (t) this.fx.leaf(t.x + (this.rng() - 0.5) * 22, t.y + (this.rng() - 0.5) * 22, 26 + this.rng() * 18)
    }
  }

  // Drop a pack around the hero, already hunting (tests, demos). Ambient life is the spawner's.
  spawnPack(types: EnemyKind[] = ['slime', 'slime', 'slime']) {
    const h = this.hero
    const heroSide = sideOf(h.x, h.y)
    for (const t of types) {
      for (let tries = 0; tries < 80; tries++) {
        const a = this.rng() * Math.PI * 2, d = 80 + this.rng() * 90
        const x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d
        const k = this.world.kindAt(x, y)
        if (k !== Kind.Grass && k !== Kind.Dirt) continue
        if (tries < 60 && sideOf(x, y) !== heroSide) continue
        if (this.world.solidNear(x, y, ENEMY_STATS[t].r + 2)) continue
        const e = spawnEnemy(t, x, y)
        e.facing = Math.atan2(h.y - y, h.x - x)
        this.enemies.push(e)
        this.fx.ring(x, y, C.cream, 0.5, 14)
        this.fx.dust(x, y, 5, 0.8)
        break
      }
    }
  }

  // ------------------------------------------------------------ dev teleport
  // Jump to a region, a shrine (by legendary id), a crossing, 'start' or 'x,y'. For testers and
  // region work: window.teleport('gloamhollow').
  teleportTargets() {
    return {
      regions: this.world.regions.map(r => ({ id: r.def.id, name: r.def.name })),
      shrines: this.legend.shrines.map(s => ({ id: s.item.id, name: s.item.name })),
      crossings: LAYOUT.crossings.map(c => ({ id: c.id, name: c.name }))
    }
  }

  teleport(id: string) {
    const w = this.world
    let p: { x: number, y: number } | null = null
    const reg = w.regionById(id)
    const shrine = this.legend.shrines.find(s => s.item.id === id)
    const cross = LAYOUT.crossings.find(c => c.id === id)
    if (id === 'start') p = { x: START.x, y: START.y }
    else if (/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(id)) {
      const [x, y] = id.split(',').map(Number)
      p = { x: x!, y: y! }
    } else if (reg) {
      // open ground near the middle, but not on top of a shrine or inside a guard's trigger
      const far = (x: number, y: number) => this.legend.shrines.every(s => Math.hypot(s.x - x, s.y - y) > (s.sealed ? 150 : 30))
      for (const [fx, fy] of [[0, 0], [-0.4, 0], [0, 0.4], [0.4, 0], [0, -0.4], [-0.6, 0], [0, 0.6]] as const) {
        const q = w.openNear(reg.cx + fx * reg.rx, reg.cy + fy * reg.ry)
        if (w.regionAt(q.x, q.y) === reg.index && far(q.x, q.y)) {
          p = q
          break
        }
      }
      p ??= w.openNear(reg.cx, reg.cy)
    } else if (shrine) {
      // beside the shrine, just outside its claim radius (west and south first)
      search: for (let r = 20; r < 70; r += 2) {
        for (const a of [2.6, 3.6, 1.6, 4.6, 0.6, 5.6]) {
          const x = shrine.x + Math.cos(a) * r, y = shrine.y + Math.sin(a) * r
          if (w.dry(x, y) && !w.blocked(x, y) && !w.solidNear(x, y, 6)) {
            p = { x, y }
            break search
          }
        }
      }
    } else if (cross) p = w.openNear(streamX(cross.y) - streamHalf(cross.y) - 16, cross.y, 6)
    if (!p) return false
    const h = this.hero
    h.x = p.x
    h.y = p.y
    h.z = h.vz = h.vx = h.vy = h.kx = h.ky = 0
    if (h.state !== 'dead' && h.state !== 'claim') setState(h, 'idle')
    this.hc.safeX = p.x
    this.hc.safeY = p.y
    this.hc.lastSupported = this.time
    this.camX = p.x
    this.camY = p.y
    return true
  }

  // ------------------------------------------------------------ combat
  private onHit(e: Actor, sw: Swing) {
    const h = this.hero
    const dx = e.x - h.x, dy = e.y - h.y
    const d = Math.hypot(dx, dy) || 1
    const dir = { x: dx / d, y: dy / d }
    e.hp -= sw.dmg
    if (e.aggro === false) e.aggro = true
    const kill = e.hp <= 0
    if (this.s.knockback) {
      const kb = sw.kb ?? (kill ? 200 : sw.big ? 190 : 150)
      e.kx = dir.x * kb
      e.ky = dir.y * kb
      if (e.type === 'slime') e.vz = 60
    }
    e.stunT = 0.2
    if (e.type === 'goblin' && e.state === 'windup' && sw.big) setState(e, 'recover')
    squash(e, 1)
    this.numbers.push({ x: e.x, y: e.y, z: e.z, text: String(sw.dmg), color: sw.big ? C.gold : C.white, t: 0, dx: (this.rng() - 0.5) * 14 })
    const tier: Tier = kill || sw.big ? 'large' : 'medium'
    const stopsBefore = this.feel.stopsFired, impBefore = this.feel.impactsFired
    this.feel.feedback(tier, { x: e.x, y: e.y, z: 8 }, { target: e, dir, colors: ENEMY_COLORS[e.type], stopMs: sw.stopMs, sparks: sw.sparks })
    this.hitTargets.push(e)
    if (this.s.feelDebug) {
      if (this.feel.impactsFired > impBefore) this.debug('IMPACT FRAME', C.white)
      if (this.feel.stopsFired > stopsBefore) this.debug(`HIT STOP ${Math.round(this.feel.stopLeft * 1000)}MS`, C.salmon)
    }
    if (kill) {
      this.kills++
      setState(e, 'dying')
      e.hp = 0
      if (this.s.particles) {
        this.fx.chunks(e.x, e.y, 4, ENEMY_COLORS[e.type]!, 26)
        this.fx.ring(e.x, e.y, C.white, 0.3, 22)
        this.fx.dust(e.x, e.y, 8, 1.2)
      }
    }
  }

  hurtHero(src: Actor, dmg: number) {
    const h = this.hero
    if (this.hc.iframes > 0 || h.state === 'dead' || h.state === 'fall') return
    h.hp -= dmg * 2 // a hit is a whole heart
    this.hc.iframes = HURT_IFRAMES
    const dx = h.x - src.x, dy = h.y - src.y
    const d = Math.hypot(dx, dy) || 1
    const dir = { x: dx / d, y: dy / d }
    if (this.s.knockback) {
      h.kx = dir.x * 170
      h.ky = dir.y * 170
    }
    squash(h, 1)
    this.numbers.push({ x: h.x, y: h.y, z: h.z, text: `-${dmg}`, color: C.red, t: 0, dx: 0 })
    this.hitTargets.push(h)
    if (h.hp <= 0) {
      h.hp = 0
      setState(h, 'dead')
      this.feel.feedback('large', { x: h.x, y: h.y, z: 8 }, { target: h, dir, colors: ENEMY_COLORS.hero })
    } else {
      setState(h, 'hurt')
      this.feel.feedback('medium', { x: h.x, y: h.y, z: 8 }, { target: h, dir, colors: ENEMY_COLORS.hero, trauma: 0.5 })
    }
  }

  private juiceParticles(tier: Tier, p: Vec3, o: FeedbackOpts, n: number) {
    const dir = o.dir ?? { x: 0, y: -1 }
    if (tier === 'small') {
      this.fx.dust(p.x, p.y, n, 0.6)
      return
    }
    this.fx.sparks(p.x, p.y, p.z, dir, Math.ceil(n * 0.6), o.sparks)
    if (o.colors) this.fx.chunks(p.x, p.y, p.z, o.colors, Math.floor(n * 0.4))
    if (tier === 'large') this.fx.ring(p.x, p.y, C.white, 0.25, 20)
  }

  debug(text: string, color: number = C.white) {
    this.pops.unshift({ text, t: 0, color })
    if (this.pops.length > 5) this.pops.length = 5
  }

  // ------------------------------------------------------------ render + test hooks
  render() {
    this.frames++
    this.renderer.render({
      world: this.world, hero: this.hero, hc: this.hc, enemies: this.enemies, corpses: this.corpses, particles: this.fx.list,
      numbers: this.numbers, pops: this.pops, feel: this.feel, s: this.s, kills: this.kills, nav: this.nav,
      banner: this.banner, over: this.over, overT: this.overT, legend: this.legend
    }, { cx: this.camX, cy: this.camY, angle: this.camAngle, time: this.time, realTime: this.realTime }, this.canvas)
  }

  textState() {
    const h = this.hero
    const r1 = (v: number) => Math.round(v * 10) / 10
    return JSON.stringify({
      note: `world px, origin top-left of a ${this.world.w}x${this.world.h} map, +x east, +y south; camera angle rad (Q/E rotate 45deg); the river runs north-south near x=1030; hp in hearts (half steps)`,
      mode: this.over ? 'gameover' : 'playing',
      time: r1(this.time),
      camera: { x: r1(this.camX), y: r1(this.camY), angle: r1(this.camAngle), rotating: this.camT < 1 },
      hero: {
        x: r1(h.x), y: r1(h.y), z: r1(h.z), hp: h.hp / 2, state: h.state, facing: r1(h.facing), combo: this.hc.combo,
        iframes: r1(this.hc.iframes), overWater: this.world.isWater(h.x, h.y), onStone: this.world.onStone(h.x, h.y),
        wading: this.world.isShallow(h.x, h.y), blocked: this.world.blocked(h.x, h.y), dunks: this.hc.dunks,
        side: h.x < streamX(h.y) ? 'west' : 'east', coyoteHops: this.hc.coyoteHops, bufferedActions: this.hc.bufferedActions
      },
      enemies: this.enemies.map(e => ({ type: e.type, x: r1(e.x), y: r1(e.y), hp: e.hp, state: e.state })),
      kills: this.kills,
      region: this.nav.region > 0 ? this.world.regions[this.nav.region - 1]!.def.id : null,
      explored: this.world.regions.filter(r => this.nav.explored[r.index]).map(r => r.def.id),
      toast: this.nav.toast && this.nav.toast.t < 2.4 ? this.nav.toast.text : null,
      encounter: this.spawner.enc.state,
      worldGen: { ms: Math.round(this.world.stats.totalMs), groundMs: Math.round(this.world.stats.groundMs), propsMs: Math.round(this.world.stats.propsMs), props: this.world.stats.props, solids: this.world.stats.solids },
      feel: {
        timeScale: this.feel.timeScale(), hitStopMs: Math.round(this.feel.stopLeft * 1000), trauma: r1(this.feel.trauma),
        impactFrame: this.feel.impactLeft > 0, stopsFired: this.feel.stopsFired, impactsFired: this.feel.impactsFired
      },
      particles: this.fx.list.length,
      charge: {
        holdMs: Math.round(this.hc.holdT * 1000), chargeS: r1(this.hc.chargeT), tier: this.hc.tier, releasing: h.state === 'release' ? this.hc.relTier : 0,
        releases: this.hc.releases, airHops: this.hc.airHops
      },
      gear: {
        weapon: this.legend.weapon().id, worn: this.legend.snapshot().items.filter(i => i.kind === 'gear' && i.equipped).map(i => i.id),
        claimed: [...this.legend.claimed], claiming: this.legend.claim ? { item: this.legend.claim.shrine.item.id, t: r1(this.legend.claim.T) } : null,
        shrines: this.legend.shrines.map(s => ({ item: s.item.id, x: s.x, y: s.y, claimed: s.claimed, hidden: s.hidden, discovered: s.discovered, sealed: s.sealed })),
        hazards: this.legend.hazards.length, fx: this.legend.fx.length, timeScale: r1(this.feel.ext)
      }
    })
  }
}
