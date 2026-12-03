// Pooled world-space particles: sparks, dust, leaves, voxel chunks, splash, rings.
import { C } from './palette'
import type { Rng } from './rng'

export const enum PK { Spark, Dust, Leaf, Chunk, Splash, Ring, Ember }

export interface Particle {
  kind: PK
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  max: number
  color: number
  size: number
  g: number // gravity
  drag: number
  phase: number
}

export class Particles {
  list: Particle[] = []
  rng: Rng
  constructor(rng: Rng) { this.rng = rng }

  add(p: Partial<Particle> & { kind: PK, x: number, y: number }) {
    if (this.list.length > 900) this.list.shift()
    this.list.push({ z: 0, vx: 0, vy: 0, vz: 0, life: 0.5, color: C.white, size: 1, g: 0, drag: 0, phase: 0, ...p, max: p.life ?? 0.5 })
  }

  sparks(x: number, y: number, z: number, dir: { x: number, y: number }, n: number, colors = [C.white, C.yellow, C.gold]) {
    const r = this.rng
    const base = Math.atan2(dir.y, dir.x)
    for (let i = 0; i < n; i++) {
      const a = base + (r() - 0.5) * 1.8
      const s = 90 + r() * 150
      this.add({
        kind: PK.Spark, x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 20 + r() * 90,
        life: 0.12 + r() * 0.18, color: colors[i % colors.length]!, g: 260, drag: 5
      })
    }
  }

  dust(x: number, y: number, n: number, spread = 1) {
    const r = this.rng
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, s = (14 + r() * 26) * spread
      this.add({
        kind: PK.Dust, x: x + Math.cos(a) * 2, y: y + Math.sin(a) * 2, z: 1, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 8 + r() * 14,
        life: 0.3 + r() * 0.3, color: r() < 0.5 ? C.cream : C.tan, size: r() < 0.4 ? 2 : 1, g: 0, drag: 4
      })
    }
  }

  chunks(x: number, y: number, z: number, colors: number[], n: number) {
    const r = this.rng
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, s = 40 + r() * 110
      this.add({
        kind: PK.Chunk, x, y, z: z + r() * 8, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 60 + r() * 140,
        life: 0.5 + r() * 0.5, color: colors[Math.floor(r() * colors.length)]!, size: r() < 0.5 ? 2 : 1, g: 420, drag: 1.5
      })
    }
  }

  ring(x: number, y: number, color = C.white, life = 0.25, size = 18) {
    this.add({ kind: PK.Ring, x, y, z: 0, life, color, size })
  }

  splash(x: number, y: number, n: number) {
    const r = this.rng
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, s = 20 + r() * 50
      this.add({
        kind: PK.Splash, x, y, z: 0, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 70 + r() * 90,
        life: 0.4 + r() * 0.3, color: r() < 0.5 ? C.white : C.cyan, size: 1, g: 380, drag: 1
      })
    }
    this.ring(x, y, C.cyan, 0.4, 14)
  }

  leaf(x: number, y: number, z: number) {
    const r = this.rng
    this.add({
      kind: PK.Leaf, x, y, z, vx: 6 + r() * 8, vy: 3 + r() * 6, vz: -6 - r() * 5,
      life: 3 + r() * 3, color: r() < 0.5 ? C.greenL : r() < 0.5 ? C.green : C.amber, size: 1, g: 0, drag: 0, phase: r() * 6.28
    })
  }

  ember(x: number, y: number, z: number, color: number) {
    const r = this.rng
    this.add({ kind: PK.Ember, x: x + (r() - 0.5) * 8, y: y + (r() - 0.5) * 6, z, vz: 15 + r() * 20, life: 0.5 + r() * 0.4, color, g: 0, drag: 0 })
  }

  update(dt: number) {
    const L = this.list
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]!
      p.life -= dt
      if (p.life <= 0) {
        L.splice(i, 1)
        continue
      }
      if (p.kind === PK.Leaf) {
        p.phase += dt * 3
        p.x += (p.vx + Math.sin(p.phase) * 14) * dt
        p.y += p.vy * dt
        p.z = Math.max(0, p.z + p.vz * dt)
        if (p.z === 0) {
          p.vx *= 0.9
          p.vy *= 0.9
        }
        continue
      }
      const d = Math.exp(-p.drag * dt)
      p.vx *= d
      p.vy *= d
      p.vz -= p.g * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      if (p.z < 0) {
        p.z = 0
        if (p.kind === PK.Chunk) {
          p.vz = -p.vz * 0.35
          p.vx *= 0.6
          p.vy *= 0.6
        } else p.vz = 0
      }
    }
  }
}
