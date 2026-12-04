// Actor state shared by the hero and enemies, plus shared helpers.
import type { Flashable } from './feel'

export type ActorType = 'hero' | 'slime' | 'goblin' | 'wolf'

export interface Actor extends Flashable {
  id: number
  type: ActorType
  x: number
  y: number
  z: number
  vz: number
  vx: number // locomotion velocity (world px/s)
  vy: number
  kx: number // knockback velocity
  ky: number
  facing: number // world angle of the facing direction
  hp: number
  maxHp: number
  r: number
  state: string
  stateT: number
  stunT: number
  walk: number // walk cycle phase
  sqAmt: number // squash amount: +1 = squash (wide/short), -1 = stretch
  sqT: number // time since squash kicked (game s)
  spawnT: number // 0..1 slice-bloom entrance
  dead: boolean
  lastHitSwing: number
  tx: number // AI target scratch
  ty: number
  timer: number
  // --- open-world population (spawner.ts); unset on test spawns, which always hunt
  home?: { x: number, y: number } // where it spawned: the leash centre
  region?: number // region index it belongs to
  aggro?: boolean // false = has not noticed the hero yet (or lost him past the leash)
  enc?: boolean // part of a scripted encounter (never despawns on distance)
  gone?: boolean // dropped silently by the spawner (no corpse)
}

let nextId = 1

export function makeActor(type: ActorType, x: number, y: number, hp: number, r: number): Actor {
  return {
    id: nextId++, type, x, y, z: 0, vz: 0, vx: 0, vy: 0, kx: 0, ky: 0, facing: Math.PI / 2,
    hp, maxHp: hp, r, state: 'idle', stateT: 0, stunT: 0, walk: 0, sqAmt: 0, sqT: 1, spawnT: 1,
    dead: false, lastHitSwing: -1, tx: 0, ty: 0, timer: 0, flashT: 0, tintT: 0
  }
}

export function setState(a: Actor, s: string) {
  a.state = s
  a.stateT = 0
}

export function squash(a: Actor, amt: number) {
  a.sqAmt = amt
  a.sqT = 0
}

export function easeOutBack(k: number) {
  const c1 = 1.70158, c3 = c1 + 1, m = k - 1
  return 1 + c3 * m * m * m + c1 * m * m
}

// spacing / footprint scales for squash & stretch (pop → rest over 180 ms, ease-out-back)
export function squashScales(a: Actor, enabled: boolean): { spacing: number, foot: number } {
  if (!enabled || a.sqT >= 0.18) return { spacing: 1, foot: 1 }
  const k = a.sqAmt * (1 - easeOutBack(a.sqT / 0.18))
  return { spacing: 1 - 0.3 * k, foot: 1 + 0.3 * k }
}

export function angDiff(a: number, b: number) {
  let d = a - b
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}
