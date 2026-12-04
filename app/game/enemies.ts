// Enemy behaviours: slimes hop at you, goblins wind up a club swing, wolves circle then lunge.
import { angDiff, makeActor, setState, squash, type Actor, type ActorType } from './actors'
import type { Ctx } from './ctx'
import { LAYOUT } from './layout'
import type { World } from './world'
import { sideOf, streamHalf, streamX } from './world'

export const ENEMY_STATS: Record<Exclude<ActorType, 'hero'>, { hp: number, r: number }> = {
  slime: { hp: 3, r: 6 },
  goblin: { hp: 4, r: 6 },
  wolf: { hp: 3, r: 7 }
}

export function spawnEnemy(type: Exclude<ActorType, 'hero'>, x: number, y: number) {
  const st = ENEMY_STATS[type]
  const a = makeActor(type, x, y, st.hp, st.r)
  a.spawnT = 0
  a.state = 'spawn'
  a.timer = 0.5
  return a
}

// Crossings enemies may use: fords and bridges have no deep water at all; at stepping stones
// they skip across the channel.
const CROSSINGS = LAYOUT.crossings.map(c => c.y)
const STONE_ROWS = LAYOUT.crossings.filter(c => c.type === 'stepping_stones').map(c => c.y)
export const NOTICE = 170 // px at which a resident enemy notices the hero
export const LEASH = 260 // px from its spawn point it will chase
const CROSS_REACH = 230 // an enemy only detours to a crossing this close (else it holds the bank)

// Enemies never enter the deep channel (they wade the shallows freely).
function blockedFor(world: World, x: number, y: number) {
  if (!world.isWater(x, y)) return false
  for (const cy of STONE_ROWS) if (Math.abs(y - cy) < 7) return false
  return true
}

// Where to walk to reach (tx,ty): straight there, or via the nearest crossing.
function navTarget(e: Actor, tx: number, ty: number) {
  if (sideOf(e.x, e.y) === sideOf(tx, ty)) return { x: tx, y: ty }
  let best = CROSSINGS[0]!, bd = Infinity
  for (const cy of CROSSINGS) {
    const d = Math.abs(e.y - cy) + Math.abs(ty - cy)
    if (d < bd) {
      bd = d
      best = cy
    }
  }
  if (bd > CROSS_REACH) return { x: tx, y: ty }
  const sx = streamX(best), sh = streamHalf(best)
  const side = sideOf(e.x, e.y)
  if (Math.abs(e.y - best) > 5 && Math.abs(e.x - sx) > sh - 2) return { x: sx + side * (sh + 10), y: best }
  return { x: sx - side * (sh + 12), y: best }
}

function moveToward(ctx: Ctx, e: Actor, tx: number, ty: number, speed: number) {
  const dx = tx - e.x, dy = ty - e.y
  const d = Math.hypot(dx, dy)
  if (d < 1) {
    e.vx = 0
    e.vy = 0
    return
  }
  e.vx = dx / d * speed
  e.vy = dy / d * speed
  e.facing = Math.atan2(dy, dx)
}

function integrate(ctx: Ctx, e: Actor, dt: number) {
  e.kx *= Math.pow(0.85, dt * 60)
  e.ky *= Math.pow(0.85, dt * 60)
  const w = ctx.world
  // shoved into the channel (separation, a wall): climb straight back out toward its own bank
  if (e.z <= 0 && blockedFor(w, e.x, e.y)) e.x += (sideOf(e.x, e.y) || 1) * 2
  const nx = e.x + (e.vx + e.kx) * dt, ny = e.y + (e.vy + e.ky) * dt
  if (!blockedFor(w, nx, e.y)) e.x = nx
  if (!blockedFor(w, e.x, ny)) e.y = ny
  w.collide(e, e.r)
}

function touchHero(ctx: Ctx, e: Actor, extra = 0) {
  const h = ctx.hero
  if (h.state === 'dead' || h.z > 6) return
  if (Math.hypot(h.x - e.x, h.y - e.y) < h.r + e.r + extra) ctx.hurtHero(e, 1)
}

export function updateEnemy(ctx: Ctx, e: Actor, dt: number) {
  e.stateT += dt
  e.sqT += dt
  const h = ctx.hero
  if (e.state === 'spawn') {
    e.spawnT = Math.min(1, e.stateT / 0.55)
    if (e.spawnT >= 1) setState(e, 'idle')
    return
  }
  if (e.stunT > 0) {
    e.stunT -= dt
    e.vx = 0
    e.vy = 0
    e.z = Math.max(0, e.z + e.vz * dt)
    e.vz -= 600 * dt
    if (e.z <= 0) e.vz = 0
    integrate(ctx, e, dt)
    return
  }
  const dx = h.x - e.x, dy = h.y - e.y
  const dist = Math.hypot(dx, dy)
  // notice the hero when he comes near; give up once he is past the leash from home
  if (e.home && e.aggro !== undefined) {
    if (!e.aggro) {
      if (!e.enc && dist < NOTICE && h.state !== 'dead') e.aggro = true
    } else if (!e.enc && Math.hypot(h.x - e.home.x, h.y - e.home.y) > LEASH + 60) e.aggro = false
  }
  const heroAlive = h.state !== 'dead' && e.aggro !== false
  const nav = navTarget(e, h.x, h.y)

  if (e.type === 'slime') {
    switch (e.state) {
      case 'idle':
        e.vx = 0
        e.vy = 0
        if (e.stateT > 0.55 + (e.id % 5) * 0.12 && heroAlive) {
          setState(e, 'crouch')
          squash(e, 1)
        }
        break
      case 'crouch':
        if (e.stateT > 0.28) {
          setState(e, 'leap')
          e.vz = 130
          squash(e, -1)
          moveToward(ctx, e, nav.x, nav.y, Math.min(90, dist * 2.2 + 20))
        }
        break
      case 'leap':
        e.vz -= 520 * dt
        e.z += e.vz * dt
        if (e.z <= 0) {
          e.z = 0
          e.vz = 0
          squash(e, 1)
          ctx.fx.dust(e.x, e.y, 3, 0.6)
          setState(e, 'idle')
          touchHero(ctx, e, 2)
        } else if (e.z < 8) touchHero(ctx, e)
        break
    }
  } else if (e.type === 'goblin') {
    switch (e.state) {
      case 'idle':
      case 'chase':
        if (e.state === 'idle') setState(e, 'chase')
        if (!heroAlive) {
          e.vx = 0
          e.vy = 0
          break
        }
        moveToward(ctx, e, nav.x, nav.y, 36)
        e.walk += dt * 7
        if (dist < 24 && sideOf(e.x, e.y) === sideOf(h.x, h.y)) {
          setState(e, 'windup')
          e.facing = Math.atan2(dy, dx)
          e.vx = 0
          e.vy = 0
        }
        break
      case 'windup':
        e.facing += angDiff(Math.atan2(dy, dx), e.facing) * Math.min(1, dt * 4)
        if (e.stateT > 0.45) {
          setState(e, 'swing')
          squash(e, -1)
        }
        break
      case 'swing': {
        const fwd = { x: Math.cos(e.facing), y: Math.sin(e.facing) }
        e.vx = fwd.x * 60 * (1 - e.stateT / 0.18)
        e.vy = fwd.y * 60 * (1 - e.stateT / 0.18)
        const rel = Math.abs(angDiff(Math.atan2(dy, dx), e.facing))
        if (dist < 25 && rel < 1.3 && heroAlive) ctx.hurtHero(e, 1)
        if (e.stateT > 0.18) setState(e, 'recover')
        break
      }
      case 'recover':
        e.vx *= 0.8
        e.vy *= 0.8
        if (e.stateT > 0.55) setState(e, 'chase')
        break
    }
  } else if (e.type === 'wolf') {
    switch (e.state) {
      case 'idle':
        setState(e, 'circle')
        e.timer = 1.2 + ctx.rng() * 1.2
        e.tx = ctx.rng() < 0.5 ? 1 : -1
        break
      case 'circle': {
        if (!heroAlive) {
          e.vx = 0
          e.vy = 0
          break
        }
        if (sideOf(e.x, e.y) !== sideOf(h.x, h.y)) {
          moveToward(ctx, e, nav.x, nav.y, 70)
        } else {
          const ux = dx / (dist || 1), uy = dy / (dist || 1)
          const radial = (dist - 62) * 1.6
          e.vx = ux * radial + -uy * 62 * e.tx
          e.vy = uy * radial + ux * 62 * e.tx
          const sp = Math.hypot(e.vx, e.vy)
          if (sp > 95) {
            e.vx *= 95 / sp
            e.vy *= 95 / sp
          }
          e.facing = Math.atan2(e.vy, e.vx)
          if (e.stateT > e.timer && dist < 110) {
            setState(e, 'crouch')
            e.facing = Math.atan2(dy, dx)
            e.vx = 0
            e.vy = 0
          }
        }
        e.walk += dt * 10
        break
      }
      case 'crouch':
        e.facing += angDiff(Math.atan2(dy, dx), e.facing) * Math.min(1, dt * 8)
        if (e.stateT > 0.38) {
          setState(e, 'lunge')
          squash(e, -1)
          e.tx = Math.cos(e.facing)
          e.ty = Math.sin(e.facing)
        }
        break
      case 'lunge':
        e.vx = e.tx * 230
        e.vy = e.ty * 230
        e.z = Math.sin(Math.min(1, e.stateT / 0.32) * Math.PI) * 7
        touchHero(ctx, e, 1)
        if (e.stateT > 0.32) {
          e.z = 0
          setState(e, 'rest')
          ctx.fx.dust(e.x, e.y, 3)
        }
        break
      case 'rest':
        e.vx *= 0.85
        e.vy *= 0.85
        if (e.stateT > 0.6) setState(e, 'idle')
        break
    }
  }
  if (e.z > 0 && e.type !== 'slime' && e.state !== 'lunge') {
    e.vz -= 600 * dt
    e.z = Math.max(0, e.z + e.vz * dt)
  }
  integrate(ctx, e, dt)
}

// Keep enemies from stacking on top of each other.
export function separate(list: Actor[]) {
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]!, b = list[j]!
      if (a.dead || b.dead) continue
      const dx = b.x - a.x, dy = b.y - a.y
      const d = Math.hypot(dx, dy), m = a.r + b.r
      if (d < m && d > 1e-3) {
        const push = (m - d) * 0.5
        a.x -= dx / d * push
        a.y -= dy / d * push
        b.x += dx / d * push
        b.y += dy / d * push
      }
    }
  }
}
