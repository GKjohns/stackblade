// Hero controller: run, 3-hit combo with grace window, dodge roll with i-frames,
// hop with coyote time off stream banks, input buffering on every action.
import { angDiff, setState, squash, type Actor } from './actors'
import type { Ctx } from './ctx'
import { C } from './palette'

const RUN_FPS = 12

export const RUN = 82
const HOP_V = 150
const GRAV = 700
const ROLL_T = 0.4
const ROLL_IFRAMES = 0.22
export const HURT_IFRAMES = 0.85
export const REST_BLADE = 2.3 // resting blade angle (hit-test bookkeeping only; the rig poses the sword)

export interface Swing {
  dmg: number
  from: number // blade angle relative to facing (0 = straight ahead)
  to: number
  windup: number
  active: number
  recover: number
  reach: number
  lunge: number
  big: boolean
}

export const SWINGS: Swing[] = [
  // 1: horizontal slash right → left, 2: rising backhand left → right, 3: leaping overhead chop.
  // Timings are unchanged from the pre-rig build; the clips in heroAnim.ts are cut to them.
  { dmg: 1, from: 1.7, to: -1.5, windup: 0.05, active: 0.09, recover: 0.16, reach: 30, lunge: 70, big: false },
  { dmg: 1, from: -1.6, to: 1.6, windup: 0.05, active: 0.09, recover: 0.16, reach: 30, lunge: 70, big: false },
  { dmg: 2, from: -1.2, to: 1.2, windup: 0.1, active: 0.14, recover: 0.26, reach: 36, lunge: 120, big: true }
]

export interface HeroCtl {
  combo: number // index of current/last swing
  swingId: number
  grace: number // combo grace timer (game s)
  iframes: number
  rollDir: { x: number, y: number }
  lastSupported: number // game time last standing on solid ground
  safeX: number
  safeY: number
  bladeAngle: number // current blade angle relative to facing
  bladePrev: number
  landT: number // game s since the last hop landed (drives the land squash frames)
  coyoteHops: number
  bufferedActions: number
  airMoveX: number
  airMoveY: number
}

export function makeHeroCtl(x: number, y: number): HeroCtl {
  return {
    combo: -1, swingId: 0, grace: 0, iframes: 0, rollDir: { x: 0, y: 1 }, lastSupported: 0, safeX: x, safeY: y,
    bladeAngle: REST_BLADE, bladePrev: REST_BLADE, landT: 1, coyoteHops: 0, bufferedActions: 0, airMoveX: 0, airMoveY: 0
  }
}

function camToWorld(ctx: Ctx, x: number, y: number) {
  const c = Math.cos(ctx.camAngle), s = Math.sin(ctx.camAngle)
  return { x: x * c - y * s, y: x * s + y * c }
}

function swingPhase(sw: Swing, t: number) {
  if (t < sw.windup) return 'windup'
  if (t < sw.windup + sw.active) return 'active'
  if (t < sw.windup + sw.active + sw.recover) return 'recover'
  return 'done'
}

export function updateHero(ctx: Ctx, h: Actor, hc: HeroCtl, dt: number, onHit: (e: Actor, sw: Swing) => void) {
  const { input, s, world } = ctx
  const buf = s.bufferMs / 1000
  h.stateT += dt
  h.sqT += dt
  hc.iframes = Math.max(0, hc.iframes - dt)
  hc.grace = Math.max(0, hc.grace - dt)
  hc.landT += dt
  if (h.state === 'dead') return

  const ax = input.axis()
  const moveW = camToWorld(ctx, ax.x, ax.y)
  const moving = Math.hypot(ax.x, ax.y) > 0.1
  const grounded = h.z <= 0 && h.vz <= 0

  // --- support / coyote bookkeeping ---
  const supported = world.supported(h.x, h.y)
  if (grounded && supported) {
    hc.lastSupported = ctx.time
    if (!world.isWater(h.x, h.y) || world.onStone(h.x, h.y)) {
      hc.safeX = h.x
      hc.safeY = h.y
    }
  }
  const sinceSupport = ctx.time - hc.lastSupported
  const coyote = s.coyoteMs / 1000

  // --- falling into the stream ---
  if (h.state === 'fall') {
    h.z -= 26 * dt
    if (h.stateT > 0.5) {
      h.x = hc.safeX
      h.y = hc.safeY
      h.z = 0
      h.vz = 0
      h.hp -= 1
      hc.iframes = HURT_IFRAMES
      setState(h, h.hp <= 0 ? 'dead' : 'idle')
      ctx.fx.dust(h.x, h.y, 5)
      ctx.debug('SPLASH -1', C.cyan)
    }
    return
  }
  if (grounded && !supported && h.state !== 'hop') {
    if (sinceSupport > coyote + 1e-6) {
      setState(h, 'fall')
      ctx.fx.splash(h.x, h.y, 14)
      ctx.feel.feedback('small', { x: h.x, y: h.y, z: 0 }, { trauma: 0.25 })
      return
    }
  }

  const canAct = h.state === 'idle' || h.state === 'run'
  const sw = h.state === 'attack' ? SWINGS[hc.combo]! : null
  const ph = sw ? swingPhase(sw, h.stateT) : null

  // --- hop (buffered; coyote applies after leaving a bank) ---
  const canHopState = canAct || (h.state === 'attack' && ph === 'recover') || (h.state === 'roll' && h.stateT > ROLL_IFRAMES)
  if (grounded && canHopState && (supported || sinceSupport <= coyote + 1e-6)) {
    const b = input.buffered('hop', buf)
    if (b.ok) {
      if (b.age > 1 / 60 + 1e-6) {
        hc.bufferedActions++
        if (s.feelDebug) ctx.debug(`BUFFERED HOP ${Math.round(b.age * 1000)}MS`, C.gold)
      }
      if (!supported) {
        hc.coyoteHops++
        if (s.feelDebug) ctx.debug(`COYOTE HOP +${Math.round(sinceSupport * 1000)}MS`, C.cyan)
      }
      setState(h, 'hop')
      h.vz = HOP_V
      const dirx = moving ? moveW.x : Math.cos(h.facing) * 0.0
      const diry = moving ? moveW.y : Math.sin(h.facing) * 0.0
      hc.airMoveX = dirx * RUN * 1.1
      hc.airMoveY = diry * RUN * 1.1
      squash(h, -1)
      ctx.fx.dust(h.x, h.y, 4, 0.6)
    }
  }

  // --- dodge roll (buffered) ---
  if (h.state !== 'roll' && h.state !== 'hop' && h.state !== 'hurt' && (canAct || ph === 'recover' || ph === 'windup')) {
    const b = input.buffered('dodge', buf)
    if (b.ok) {
      if (b.age > 1 / 60 + 1e-6) hc.bufferedActions++
      setState(h, 'roll')
      const d = moving ? moveW : { x: Math.cos(h.facing), y: Math.sin(h.facing) }
      const l = Math.hypot(d.x, d.y) || 1
      hc.rollDir = { x: d.x / l, y: d.y / l }
      h.facing = Math.atan2(hc.rollDir.y, hc.rollDir.x)
      hc.iframes = Math.max(hc.iframes, ROLL_IFRAMES)
      squash(h, 1)
      ctx.fx.dust(h.x, h.y, 5)
    }
  }

  // --- attack / combo ---
  const tryAttack = () => {
    const b = input.buffered('attack', buf)
    if (!b.ok) return false
    if (b.age > 1 / 60 + 1e-6) {
      hc.bufferedActions++
      if (s.feelDebug && h.state === 'attack') ctx.debug(`BUFFERED SWING ${Math.round(b.age * 1000)}MS`, C.gold)
    }
    let next = 0
    if (h.state === 'attack' && hc.combo < 2) next = hc.combo + 1
    else if (hc.grace > 0 && hc.combo >= 0 && hc.combo < 2) {
      next = hc.combo + 1
      if (s.feelDebug) ctx.debug(`COMBO GRACE ${Math.round((s.comboGraceMs / 1000 - hc.grace) * 1000)}MS`, C.pink)
    }
    hc.combo = next
    hc.swingId++
    if (moving) h.facing = Math.atan2(moveW.y, moveW.x)
    setState(h, 'attack')
    hc.bladeAngle = SWINGS[next]!.from
    hc.bladePrev = hc.bladeAngle
    if (SWINGS[next]!.big) squash(h, 1)
    return true
  }
  if (canAct) tryAttack()
  else if (h.state === 'attack' && ph === 'recover') tryAttack()

  // --- state updates ---
  switch (h.state) {
    case 'idle':
    case 'run': {
      if (moving) {
        h.vx = moveW.x * RUN
        h.vy = moveW.y * RUN
        h.facing = Math.atan2(moveW.y, moveW.x)
        if (h.state !== 'run') setState(h, 'run')
        // h.walk counts run frames (12 fps); feet strike on frames 0 and 4 of the 8-frame cycle
        const before = Math.floor(h.walk)
        h.walk += dt * RUN_FPS
        if (Math.floor(h.walk) !== before && Math.floor(h.walk) % 4 === 0 && ctx.rng() < 0.6) ctx.fx.dust(h.x, h.y, 1, 0.4)
      } else {
        h.vx *= Math.exp(-20 * dt)
        h.vy *= Math.exp(-20 * dt)
        if (h.state !== 'idle') setState(h, 'idle')
        h.walk = 0
      }
      hc.bladeAngle += (REST_BLADE - hc.bladeAngle) * Math.min(1, dt * 14)
      break
    }
    case 'attack': {
      const sw2 = SWINGS[hc.combo]!
      const p = swingPhase(sw2, h.stateT)
      hc.bladePrev = hc.bladeAngle
      const fwd = { x: Math.cos(h.facing), y: Math.sin(h.facing) }
      if (p === 'windup') {
        hc.bladeAngle = sw2.from - Math.sign(sw2.to - sw2.from) * 0.25 * (h.stateT / sw2.windup)
        h.vx = 0
        h.vy = 0
      } else if (p === 'active') {
        const k = (h.stateT - sw2.windup) / sw2.active
        const e = 1 - (1 - k) * (1 - k)
        hc.bladeAngle = sw2.from + (sw2.to - sw2.from) * e
        h.vx = fwd.x * sw2.lunge * (1 - k)
        h.vy = fwd.y * sw2.lunge * (1 - k)
        // hit test against the swept arc
        const lo = Math.min(sw2.from, hc.bladeAngle) - 0.35, hi = Math.max(sw2.from, hc.bladeAngle) + 0.35
        for (const e2 of ctx.enemies) {
          if (e2.dead || e2.spawnT < 1 || e2.lastHitSwing === hc.swingId) continue
          const dx = e2.x - h.x, dy = e2.y - h.y
          const d = Math.hypot(dx, dy)
          if (d > sw2.reach + e2.r) continue
          const rel = angDiff(Math.atan2(dy, dx), h.facing)
          if (d < e2.r + 4 || (rel >= lo && rel <= hi)) {
            e2.lastHitSwing = hc.swingId
            onHit(e2, sw2)
          }
        }
      } else if (p === 'recover') {
        h.vx *= Math.exp(-18 * dt)
        h.vy *= Math.exp(-18 * dt)
      } else {
        // swing finished: open the combo grace window (none after the finisher)
        hc.grace = hc.combo < 2 ? s.comboGraceMs / 1000 : 0
        if (hc.combo >= 2) hc.combo = -1
        setState(h, moving ? 'run' : 'idle')
      }
      break
    }
    case 'roll': {
      const k = h.stateT / ROLL_T
      const sp = 200 * (1 - k) + 50 * k
      h.vx = hc.rollDir.x * sp
      h.vy = hc.rollDir.y * sp
      if (ctx.rng() < 0.3) ctx.fx.dust(h.x, h.y, 1, 0.5)
      if (h.stateT >= ROLL_T) setState(h, moving ? 'run' : 'idle')
      break
    }
    case 'hop': {
      // limited air control on top of launch momentum
      if (moving) {
        hc.airMoveX += (moveW.x * RUN * 1.1 - hc.airMoveX) * Math.min(1, dt * 4)
        hc.airMoveY += (moveW.y * RUN * 1.1 - hc.airMoveY) * Math.min(1, dt * 4)
        h.facing = Math.atan2(moveW.y, moveW.x)
      }
      h.vx = hc.airMoveX
      h.vy = hc.airMoveY
      h.vz -= GRAV * dt
      h.z += h.vz * dt
      if (h.vz < 0 && h.sqAmt === -1 && h.sqT > 0.18) h.sqAmt = 0
      if (h.z <= 0) {
        h.z = 0
        h.vz = 0
        if (world.supported(h.x, h.y)) {
          hc.lastSupported = ctx.time
          hc.landT = 0
          squash(h, 1)
          ctx.fx.dust(h.x, h.y, 4, 0.7)
          ctx.feel.feedback('small', { x: h.x, y: h.y, z: 0 }, { trauma: 0.06 })
          setState(h, moving ? 'run' : 'idle')
          // a hop pressed just before touchdown fires now (input buffer)
        } else {
          setState(h, 'fall')
          ctx.fx.splash(h.x, h.y, 14)
          ctx.feel.feedback('small', { x: h.x, y: h.y, z: 0 }, { trauma: 0.25 })
        }
      }
      break
    }
    case 'hurt': {
      h.vx *= Math.exp(-10 * dt)
      h.vy *= Math.exp(-10 * dt)
      if (h.stateT > 0.22) setState(h, 'idle')
      break
    }
  }

  // integrate
  h.kx *= Math.pow(0.85, dt * 60)
  h.ky *= Math.pow(0.85, dt * 60)
  h.x += (h.vx + h.kx) * dt
  h.y += (h.vy + h.ky) * dt
  world.collide(h, h.r)
}
