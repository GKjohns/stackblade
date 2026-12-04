import type { Actor } from './actors'
import type { Feel, FeelSettings } from './feel'
import type { HeroCtl } from './hero'
import type { Input } from './input'
import type { Legend } from './legend'
import type { Particles } from './particles'
import type { Rng } from './rng'
import type { World } from './world'

export interface DamageNumber { x: number, y: number, z: number, text: string, color: number, t: number, dx: number }
export interface DebugPop { text: string, t: number, color: number }

// Everything a system needs; owned by Game.
export interface Ctx {
  world: World
  input: Input
  feel: Feel
  fx: Particles
  s: FeelSettings
  rng: Rng
  time: number // game seconds
  camAngle: number
  hero: Actor
  heroCtl: HeroCtl
  enemies: Actor[]
  legend: Legend
  numbers: DamageNumber[]
  pops: DebugPop[]
  debug(text: string, color?: number): void
  hurtHero(src: Actor, dmg: number): void
}
