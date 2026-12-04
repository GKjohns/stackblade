// Enemy rigs: one bank (rig + clips + sprite caches) per enemy type, and the pure mapping from
// sim state to the held frame. Like the hero's, the mapping only reads game-clock state, so hit
// stop freezes the animation with everything else.
import type { Actor, ActorType } from './actors'
import { EM } from './enemyMats'
import { GOBLIN_CLIPS, GOBLIN_CLUB, GOBLIN_T, makeGoblinRig } from './goblinRig'
import { MAT } from './palette'
import { RigBank, type CFrame } from './rig'
import { makeSlimeRig, SLIME_CLIPS } from './slimeRig'
import type { VoxelModel } from './voxel'
import { makeWolfRig, WOLF_CLIPS } from './wolfRig'
import type { World } from './world'

export type EnemyType = Exclude<ActorType, 'hero'>

// The club's smear is dust-coloured, not the hero's cyan steel.
class EnemyBank extends RigBank {
  private warm = new WeakSet<VoxelModel>()
  override model(f: CFrame, smear = true): VoxelModel {
    const m = super.model(f, smear)
    if (f.smear && smear && !this.warm.has(m)) {
      this.warm.add(m)
      for (let i = 0; i < m.mat.length; i++) {
        const v = m.mat[i]!
        if (v === MAT.smearW) m.mat[i] = EM.smW
        else if (v === MAT.smearC) m.mat[i] = EM.smC
        else if (v === MAT.smearS) m.mat[i] = EM.smT
      }
    }
    return m
  }
}

const banks = new Map<EnemyType, RigBank>()
export function enemyBank(type: EnemyType): RigBank {
  let b = banks.get(type)
  if (!b) {
    b = type === 'slime'
      ? new EnemyBank(makeSlimeRig(), SLIME_CLIPS)
      : type === 'goblin' ? new EnemyBank(makeGoblinRig(), GOBLIN_CLIPS, GOBLIN_CLUB) : new EnemyBank(makeWolfRig(), WOLF_CLIPS)
    // enemy poses are rebuilt in a millisecond or two; keep few models, many small sprites
    b.modelCap = 8
    b.spriteCap = 1400
    banks.set(type, b)
  }
  return b
}
export const ENEMY_TYPES: EnemyType[] = ['slime', 'goblin', 'wolf']

export const STUN_T = 0.2
const LAND_TICKS = 14

// Which way the model points. Slimes have no gameplay facing on the ground: they watch the hero.
export function enemyFacing(a: Actor, hero: Actor) {
  if (a.type === 'slime' && a.state !== 'leap' && a.state !== 'dead' && a.state !== 'dying') return Math.atan2(hero.y - a.y, hero.x - a.x)
  return a.facing
}

// Which frame an enemy shows right now: clip + tick (60 Hz game ticks into the clip).
export function enemyAnim(a: Actor, squash: boolean): { clip: string, tick: number } {
  const t = a.stateT * 60 + 1e-4
  const seg = (from: number, to: number) => Math.min(from + t, to - 0.01)
  if (a.state === 'spawn') return { clip: 'spawn', tick: t }
  if (a.state === 'dying' || a.state === 'dead') return { clip: 'death', tick: t }
  if (a.stunT > 0) return { clip: 'hurt', tick: (STUN_T - a.stunT) * 60 + 1e-4 }
  const still = a.vx === 0 && a.vy === 0
  const vary = a.id * 17 // per-instance phase so a pack never idles in unison
  if (a.type === 'slime') {
    switch (a.state) {
      case 'crouch': return squash ? { clip: 'crouch', tick: t } : { clip: 'idle', tick: 0 }
      case 'leap': return { clip: 'leap', tick: !squash ? 8 : a.vz > 80 ? 0 : a.vz > 25 ? 4 : a.vz > -50 ? 8 : 12 }
    }
    if (squash && a.sqAmt > 0 && a.sqT * 60 < LAND_TICKS) return { clip: 'land', tick: a.sqT * 60 + 1e-4 }
    return { clip: 'idle', tick: t + vary }
  }
  if (a.type === 'goblin') {
    switch (a.state) {
      case 'windup': return { clip: 'attack', tick: seg(GOBLIN_T.windup, GOBLIN_T.swing) }
      case 'swing': return { clip: 'attack', tick: seg(GOBLIN_T.swing, GOBLIN_T.recover) }
      case 'recover': return { clip: 'attack', tick: seg(GOBLIN_T.recover, GOBLIN_T.end) }
      case 'chase': if (!still) return { clip: 'walk', tick: a.walk * 8 + 1e-4 }
    }
    return { clip: 'idle', tick: t + vary }
  }
  switch (a.state) {
    case 'crouch': return { clip: 'crouch', tick: t }
    case 'lunge': return { clip: 'lunge', tick: t }
    case 'rest': return { clip: 'rest', tick: t }
    case 'circle': if (!still) return { clip: 'run', tick: a.walk * 6 + 1e-4 }
  }
  return { clip: 'idle', tick: t + vary }
}

// ---- corpses: a killed enemy leaves the sim at once (waves, separation and targeting never
// see it) but its body plays the death clip, sliding on the last knockback.
export function toCorpse(e: Actor, hero: Actor): Actor {
  e.facing = enemyFacing(e, hero)
  e.state = 'dead'
  e.stunT = 0
  e.vz = 0
  return e
}

export function deathTicks(type: EnemyType) {
  return enemyBank(type).clips.get('death')!.total
}

export function updateCorpses(list: Actor[], dt: number, world: World): Actor[] {
  for (const c of list) {
    c.stateT += dt
    c.kx *= Math.pow(0.82, dt * 60)
    c.ky *= Math.pow(0.82, dt * 60)
    const nx = c.x + c.kx * dt, ny = c.y + c.ky * dt
    if (!world.isWater(nx, ny)) {
      c.x = nx
      c.y = ny
    }
    c.z = Math.max(0, c.z - 60 * dt)
    world.collide(c, c.r)
  }
  return list.filter(c => c.stateT * 60 < deathTicks(c.type as EnemyType) + 8)
}
