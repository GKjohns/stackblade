// Hero controller: run, 3-hit combo with grace window, dodge roll with i-frames,
// hop with coyote time off stream banks, input buffering on every action.
// Hold attack past the swing to charge (three tiers), release to unleash. The equipped
// legendary weapon supplies the swings; worn gear adds the air hop / glide / fast charge.
import { angDiff, setState, squash, type Actor } from './actors'
import type { Ctx } from './ctx'
import { CHARGE_ENTER, GearBit, TIER_AT, WEAPONS, type Swing } from './gear'
import { C } from './palette'

export type { Swing } from './gear'

const RUN_FPS = 12

export const RUN = 82
const HOP_V = 150
const GRAV = 700
const ROLL_T = 0.4
const ROLL_IFRAMES = 0.22
export const HURT_IFRAMES = 0.85
export const DUNK_T = 0.36 // seconds sinking before he is put back on dry ground
export const DUNK_FADE = 0.3 // fade-in after a dunk
const WADE = 0.7 // speed in the shallows
const LAND_GRACE = 5 // px a landing may miss a stepping stone by and still catch it
export const REST_BLADE = 2.3 // resting blade angle (hit-test bookkeeping only; the rig poses the sword)

// The starter sword's swings (kept for reference; the live set comes from the equipped weapon).
export const SWINGS: Swing[] = WEAPONS[0]!.swings

const T = 1 / 60
// Charged releases, in 60 Hz ticks (cut to the chargeL1/L2/L3 clips): windup | active | recover.
export const RELEASE = [
  { w: 0, a: 0, r: 0 },
  { w: 3, a: 6, r: 17 }, // L1: heavy rising cut
  { w: 3, a: 12, r: 11 }, // L2: full spin + shockwave
  { w: 10, a: 9, r: 20 } // L3: the finisher (per weapon)
]
const CHARGE_WALK = 0.34 // movement speed while winding up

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
  // --- charge move
  holdT: number // real-ish game seconds attack has been held (in a chargeable state)
  chargeT: number // nominal charge seconds (holdT scaled by the Feel Lab scale and the crown)
  tier: number // 0..3 reached while winding up
  tierT: number // game s since the last tier-up (pose snap + flash)
  relTier: number // tier being released
  relFired: number // release sub-events already fired (shockwave / impact)
  relX: number // where the release started (comet lunge path)
  relY: number
  releases: [number, number, number] // counts per tier (tests / readouts)
  // --- gear
  airHops: number // air hops used since leaving the ground (Harefoot Greaves)
  rollId: number // swing id of the current glide (Owlwing Mantle)
  // --- water
  dunkT: number // game s since a dunk put him back on dry ground (drives the fade-in)
  dunks: number // times he has fallen in (tests / readouts)
  wadeT: number // splash-ring timer while wading
  // --- claim sequence (driven by the legend system on real time)
  claimClip: string
  claimTick: number
}

export function makeHeroCtl(x: number, y: number): HeroCtl {
  return {
    combo: -1, swingId: 0, grace: 0, iframes: 0, rollDir: { x: 0, y: 1 }, lastSupported: 0, safeX: x, safeY: y,
    bladeAngle: REST_BLADE, bladePrev: REST_BLADE, landT: 1, coyoteHops: 0, bufferedActions: 0, airMoveX: 0, airMoveY: 0,
    holdT: 0, chargeT: 0, tier: 0, tierT: 9, relTier: 0, relFired: 0, relX: x, relY: y, releases: [0, 0, 0],
    airHops: 0, rollId: -1, dunkT: 9, dunks: 0, wadeT: 0, claimClip: 'claim', claimTick: 0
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
  const { input, s, world, legend } = ctx
  const buf = s.bufferMs / 1000
  const weapon = legend.weapon()
  const SW = weapon.swings
  h.stateT += dt
  h.sqT += dt
  hc.iframes = Math.max(0, hc.iframes - dt)
  hc.grace = Math.max(0, hc.grace - dt)
  hc.landT += dt
  hc.tierT += dt
  hc.dunkT += dt
  if (h.state === 'dead') return
  if (h.state === 'claim') {
    // the claim sequence owns him (legend.ts, real time)
    h.vx = 0
    h.vy = 0
    hc.holdT = 0
    return
  }

  const ax = input.axis()
  const moveW = camToWorld(ctx, ax.x, ax.y)
  const moving = Math.hypot(ax.x, ax.y) > 0.1
  const grounded = h.z <= 0 && h.vz <= 0

  // --- support / coyote bookkeeping ---
  const supported = world.supported(h.x, h.y)
  if (grounded && supported) {
    hc.lastSupported = ctx.time
    // the spot a dunk puts him back on: dry ground, a stone or a bridge deck (never the shallows)
    if (world.dry(h.x, h.y)) {
      hc.safeX = h.x
      hc.safeY = h.y
    }
  }
  const sinceSupport = ctx.time - hc.lastSupported
  const coyote = s.coyoteMs / 1000

  // --- falling into the stream ---
  if (h.state === 'fall') {
    h.z -= 26 * dt
    if (h.stateT > DUNK_T) {
      // a dunk, not a death: half a heart (never the last one), back on the last dry footing,
      // facing the water he fell into
      const fx = h.x, fy = h.y
      h.x = hc.safeX
      h.y = hc.safeY
      h.z = 0
      h.vz = 0
      h.vx = h.vy = h.kx = h.ky = 0
      h.hp = Math.max(1, h.hp - 1)
      hc.iframes = HURT_IFRAMES
      if (Math.hypot(fx - h.x, fy - h.y) > 1) h.facing = Math.atan2(fy - h.y, fx - h.x)
      hc.dunkT = 0
      hc.dunks++
      hc.lastSupported = ctx.time
      setState(h, 'idle')
      ctx.fx.splash(h.x, h.y, 7)
      ctx.fx.ring(h.x, h.y, C.white, 0.3, 10)
      ctx.debug('DUNKED - HALF A HEART', C.cyan)
    }
    return
  }
  if (grounded && !supported && h.state !== 'hop' && !(h.state === 'release' && h.stateT < (RELEASE[hc.relTier]!.w + RELEASE[hc.relTier]!.a) * T)) {
    if (sinceSupport > coyote + 1e-6) {
      setState(h, 'fall')
      ctx.fx.splash(h.x, h.y, 14)
      ctx.feel.feedback('small', { x: h.x, y: h.y, z: 0 }, { trauma: 0.25 })
      return
    }
  }

  const canAct = h.state === 'idle' || h.state === 'run'
  const sw = h.state === 'attack' ? SW[hc.combo]! : null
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
      hc.airHops = 0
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
  if (h.state !== 'roll' && h.state !== 'hop' && h.state !== 'hurt' && (canAct || ph === 'recover' || ph === 'windup' || h.state === 'charge')) {
    const b = input.buffered('dodge', buf)
    if (b.ok) {
      if (b.age > 1 / 60 + 1e-6) hc.bufferedActions++
      setState(h, 'roll')
      const d = moving ? moveW : { x: Math.cos(h.facing), y: Math.sin(h.facing) }
      const l = Math.hypot(d.x, d.y) || 1
      hc.rollDir = { x: d.x / l, y: d.y / l }
      h.facing = Math.atan2(hc.rollDir.y, hc.rollDir.x)
      hc.iframes = Math.max(hc.iframes, ROLL_IFRAMES)
      if (legend.has(GearBit.Mantle)) {
        // Owlwing Mantle: the roll is a glide — invulnerable the whole way, cuts what it passes
        hc.iframes = Math.max(hc.iframes, ROLL_T + 0.04)
        hc.rollId = ++hc.swingId
      } else hc.rollId = -1
      squash(h, 1)
      ctx.fx.dust(h.x, h.y, 5)
    }
  }

  // --- charge bookkeeping: hold attack through / after a swing to wind up
  const held = s.charge && input.held.has('attack')
  const chargeable = h.state === 'attack' || h.state === 'charge' || h.state === 'idle' || h.state === 'run'
  if (h.state === 'charge' && !held) {
    // released: unleash the tier reached (a short hold just relaxes)
    if (hc.tier > 0) {
      hc.relTier = hc.tier
      hc.relFired = 0
      hc.relX = h.x
      hc.relY = h.y
      hc.releases[hc.tier - 1]!++
      hc.swingId++
      hc.combo = -1
      hc.grace = 0
      if (moving) h.facing = Math.atan2(moveW.y, moveW.x)
      if (hc.tier >= 2) hc.iframes = Math.max(hc.iframes, hc.tier === 3 ? 0.6 : 0.25)
      setState(h, 'release')
      legend.onRelease(ctx, hc.tier)
    } else setState(h, moving ? 'run' : 'idle')
    hc.tier = 0
  }
  if (held && chargeable) {
    hc.holdT += dt
    const scale = Math.max(0.05, s.chargeScale) * (legend.has(GearBit.Crown) ? 0.5 : 1)
    hc.chargeT = hc.holdT / scale
  } else {
    hc.holdT = 0
    hc.chargeT = 0
    if (h.state !== 'charge') hc.tier = 0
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
    hc.relFired = 0
    if (moving) h.facing = Math.atan2(moveW.y, moveW.x)
    setState(h, 'attack')
    hc.bladeAngle = SW[next]!.from
    hc.bladePrev = hc.bladeAngle
    if (SW[next]!.big) squash(h, 1)
    return true
  }
  if (canAct) {
    // a fresh press always swings; only a hold that outlived the swing winds up
    if (!tryAttack() && held && hc.holdT >= CHARGE_ENTER) {
      setState(h, 'charge')
      hc.tier = 0
      hc.tierT = 9
      legend.onChargeStart(ctx)
    }
  } else if (h.state === 'attack' && ph === 'recover') tryAttack()
  if (h.state === 'charge') {
    const tier = hc.chargeT >= TIER_AT[2]! ? 3 : hc.chargeT >= TIER_AT[1]! ? 2 : hc.chargeT >= TIER_AT[0]! ? 1 : 0
    if (tier > hc.tier) {
      hc.tier = tier
      hc.tierT = 0
      legend.onTier(ctx, tier)
    }
  }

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
    case 'charge': {
      // slowed shuffle; he keeps turning to face where you steer
      if (moving) {
        h.vx = moveW.x * RUN * CHARGE_WALK
        h.vy = moveW.y * RUN * CHARGE_WALK
        h.facing = Math.atan2(moveW.y, moveW.x)
      } else {
        h.vx *= Math.exp(-20 * dt)
        h.vy *= Math.exp(-20 * dt)
      }
      break
    }
    case 'release': {
      const tier = hc.relTier, R = RELEASE[tier]!
      const w = R.w * T, a = R.a * T, t = h.stateT
      const fwd = { x: Math.cos(h.facing), y: Math.sin(h.facing) }
      const base = SW[2]!
      const hit = (e2: Actor, dmg: number, stopMs: number) => {
        e2.lastHitSwing = hc.swingId
        onHit(e2, { ...base, dmg, big: true, stopMs, sparks: weapon.sparks, kb: 240 })
      }
      if (t >= w + a + R.r * T) {
        setState(h, moving ? 'run' : 'idle')
        break
      }
      if (tier === 1) {
        // heavy rising cut: a wide arc with a long lunge
        if (t < w) {
          h.vx = 0
          h.vy = 0
        } else if (t < w + a) {
          const k = (t - w) / a
          h.vx = fwd.x * 150 * (1 - k)
          h.vy = fwd.y * 150 * (1 - k)
          const ang = 2.2 - 4.5 * (1 - (1 - k) * (1 - k))
          const reach = base.reach + 6 + weapon.chargeReach
          for (const e2 of ctx.enemies) {
            if (e2.dead || e2.spawnT < 1 || e2.lastHitSwing === hc.swingId) continue
            const dx = e2.x - h.x, dy = e2.y - h.y, d = Math.hypot(dx, dy)
            if (d > reach + e2.r) continue
            const rel = angDiff(Math.atan2(dy, dx), h.facing)
            if (d < e2.r + 4 || (rel >= ang - 0.35 && rel <= 2.55)) hit(e2, 3 + weapon.chargeDmg, 110)
          }
        } else {
          h.vx *= Math.exp(-14 * dt)
          h.vy *= Math.exp(-14 * dt)
        }
      } else if (tier === 2) {
        // spin: everything around him, then a shockwave rolls out
        if (t < w) {
          h.vx = 0
          h.vy = 0
        } else if (t < w + a) {
          h.vx = fwd.x * 46
          h.vy = fwd.y * 46
          const reach = base.reach + 8 + weapon.chargeReach
          for (const e2 of ctx.enemies) {
            if (e2.dead || e2.spawnT < 1 || e2.lastHitSwing === hc.swingId) continue
            if (Math.hypot(e2.x - h.x, e2.y - h.y) <= reach + e2.r) hit(e2, 4 + weapon.chargeDmg, 120)
          }
          if (!hc.relFired && t >= w + a * 0.5) {
            hc.relFired = 1
            legend.shockwave(ctx, h.x, h.y, reach)
          }
        } else {
          h.vx *= Math.exp(-14 * dt)
          h.vy *= Math.exp(-14 * dt)
        }
      } else if (weapon.l3 === 'comet') {
        // Moonthorn: a lunge that goes through everything in a line
        if (t < w) {
          h.vx = 0
          h.vy = 0
        } else if (t < w + a) {
          if (!hc.relFired) {
            hc.relFired = 1
            hc.relX = h.x
            hc.relY = h.y
            legend.cometStart(ctx, h.x, h.y, h.facing)
          }
          // the lunge stops at the water's edge rather than carrying him into the stream
          const ahead = world.supported(h.x + fwd.x * 760 * dt * 1.5, h.y + fwd.y * 760 * dt * 1.5)
          h.vx = ahead ? fwd.x * 760 : 0
          h.vy = ahead ? fwd.y * 760 : 0
          for (const e2 of ctx.enemies) {
            if (e2.dead || e2.spawnT < 1 || e2.lastHitSwing === hc.swingId) continue
            const dx = e2.x - h.x, dy = e2.y - h.y
            const along = dx * fwd.x + dy * fwd.y, side = Math.abs(-dx * fwd.y + dy * fwd.x)
            if (along > -14 && along < base.reach + 6 && side < 15 + e2.r) hit(e2, 8, 90)
          }
        } else {
          if (hc.relFired === 1) {
            hc.relFired = 2
            legend.cometEnd(ctx, hc.relX, hc.relY, h.x, h.y, h.facing)
          }
          h.vx *= Math.exp(-16 * dt)
          h.vy *= Math.exp(-16 * dt)
        }
      } else {
        // leap, hang, bring it down: the impact lands a blade's length ahead
        const impactAt = w + 3 * T
        if (t < 3 * T || t >= impactAt) {
          h.vx *= Math.exp(-30 * dt)
          h.vy *= Math.exp(-30 * dt)
        } else {
          h.vx = fwd.x * 120
          h.vy = fwd.y * 120
        }
        if (!hc.relFired && t >= impactAt) {
          hc.relFired = 1
          legend.l3Impact(ctx, h.x + fwd.x * 26, h.y + fwd.y * 26, h.facing)
        }
      }
      break
    }
    case 'attack': {
      const sw2 = SW[hc.combo]!
      const p = swingPhase(sw2, h.stateT)
      hc.bladePrev = hc.bladeAngle
      const fwd = { x: Math.cos(h.facing), y: Math.sin(h.facing) }
      if (p === 'windup') {
        hc.bladeAngle = sw2.from - Math.sign(sw2.to - sw2.from) * 0.25 * (h.stateT / sw2.windup)
        h.vx = 0
        h.vy = 0
      } else if (p === 'active') {
        const k = (h.stateT - sw2.windup) / sw2.active
        // multi-hit swings (spear jabs) re-arm part-way through the active window
        if (sw2.hits && sw2.hits > 1 && hc.relFired < Math.min(sw2.hits - 1, Math.floor(k * sw2.hits))) {
          hc.relFired++
          hc.swingId++
        }
        if (hc.combo === 2 && hc.relFired < 9 && k >= 0.55) {
          hc.relFired = 9
          legend.onFinisher(ctx, h, sw2)
        }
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
      const glide = hc.rollId >= 0
      const sp = (200 * (1 - k) + 50 * k) * (glide ? 1.35 : 1)
      h.vx = hc.rollDir.x * sp
      h.vy = hc.rollDir.y * sp
      if (glide) {
        legend.glideTrail(ctx, h)
        for (const e2 of ctx.enemies) {
          if (e2.dead || e2.spawnT < 1 || e2.lastHitSwing === hc.rollId) continue
          if (Math.hypot(e2.x - h.x, e2.y - h.y) > 15 + e2.r) continue
          e2.lastHitSwing = hc.rollId
          onHit(e2, { ...SW[0]!, dmg: 2, big: false, stopMs: 40, sparks: [C.white, C.cyan, C.cream], kb: 120 })
        }
      }
      if (ctx.rng() < 0.3) ctx.fx.dust(h.x, h.y, 1, 0.5)
      if (h.stateT >= ROLL_T) setState(h, moving ? 'run' : 'idle')
      break
    }
    case 'hop': {
      // Harefoot Greaves: one more hop off thin air (composes with a coyote hop off the bank)
      if (legend.has(GearBit.Greaves) && hc.airHops < 1 && h.stateT > 0.09 && h.z > 2) {
        const b = input.buffered('hop', Math.min(buf, 0.1))
        if (b.ok) {
          hc.airHops++
          h.vz = HOP_V * 0.96
          h.stateT = 0.05
          if (moving) {
            hc.airMoveX = moveW.x * RUN * 1.2
            hc.airMoveY = moveW.y * RUN * 1.2
          }
          legend.airHop(ctx, h)
        }
      }
      // limited air control on top of launch momentum
      if (moving) {
        hc.airMoveX += (moveW.x * RUN * 1.1 - hc.airMoveX) * Math.min(1, dt * 4)
        hc.airMoveY += (moveW.y * RUN * 1.1 - hc.airMoveY) * Math.min(1, dt * 4)
        h.facing = Math.atan2(moveW.y, moveW.x)
      } else {
        // let go to drop short: without input the hop bleeds its drift (so a hop can be any length)
        hc.airMoveX *= Math.exp(-5 * dt)
        hc.airMoveY *= Math.exp(-5 * dt)
      }
      h.vx = hc.airMoveX
      h.vy = hc.airMoveY
      h.vz -= GRAV * dt
      h.z += h.vz * dt
      if (h.vz < 0 && h.sqAmt === -1 && h.sqT > 0.18) h.sqAmt = 0
      if (h.z <= 0) {
        h.z = 0
        h.vz = 0
        // landing grace: a hop that comes down a few px shy of a stepping stone still catches it
        if (!world.supported(h.x, h.y)) world.catchStone(h, LAND_GRACE)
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
  // wading: the shallows slow his feet (not a roll, a hop or a release) and ring as he goes
  let wade = 1
  if (h.z <= 0 && h.state !== 'roll' && h.state !== 'release' && h.state !== 'hop' && world.isShallow(h.x, h.y) && !world.onStone(h.x, h.y)) {
    wade = WADE
    hc.wadeT -= dt
    if (hc.wadeT <= 0 && Math.hypot(h.vx, h.vy) > 12) {
      hc.wadeT = 0.25
      if (s.particles) ctx.fx.ring(h.x, h.y, C.white, 0.34, 8)
    }
  }
  h.x += (h.vx * wade + h.kx) * dt
  h.y += (h.vy * wade + h.ky) * dt
  world.collide(h, h.r)
}
