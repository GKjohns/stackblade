// All juice routes through feedback(tier, pos). Juice never changes the simulation:
// hit stop scales game time, shake moves only the camera. Two clocks: gameDt and realDt.

export interface FeelSettings {
  hitStop: boolean
  hitStopMedMs: number
  hitStopLargeMs: number
  impactFrames: boolean
  reduceFlashing: boolean
  flash: boolean
  shake: number // 0..1 strength
  knockback: boolean
  particles: boolean
  damageNumbers: boolean
  squash: boolean
  smear: boolean
  zoomPunch: boolean
  coyoteMs: number
  bufferMs: number
  comboGraceMs: number
  slowMo: boolean
  feelDebug: boolean
}

export const DEFAULT_FEEL: FeelSettings = {
  hitStop: true,
  hitStopMedMs: 50,
  hitStopLargeMs: 120,
  impactFrames: true,
  reduceFlashing: false,
  flash: true,
  shake: 0.75,
  knockback: true,
  particles: true,
  damageNumbers: true,
  squash: true,
  smear: true,
  zoomPunch: true,
  coyoteMs: 100,
  bufferMs: 150,
  comboGraceMs: 130,
  slowMo: false,
  feelDebug: true
}

export type Tier = 'small' | 'medium' | 'large'

export interface Vec3 { x: number, y: number, z: number }

export interface Flashable { flashT: number, tintT: number }

export interface FeedbackOpts {
  target?: Flashable
  dir?: { x: number, y: number }
  colors?: number[]
  trauma?: number
}

export interface FeelHooks {
  particles(tier: Tier, pos: Vec3, opts: FeedbackOpts, count: number): void
}

const TIERS = {
  small: { trauma: 0.15, particles: 3 },
  medium: { trauma: 0.4, particles: 9 },
  large: { trauma: 0.85, particles: 30 }
}

export class Feel {
  s: FeelSettings
  trauma = 0
  shakeT = 0
  stopLeft = 0 // real seconds of hit stop remaining
  stopId = 0
  impactLeft = 0 // real seconds of two-tone impact frame remaining
  impactTint = false
  impactLog: number[] = [] // real timestamps of impact frames (cap 3/s)
  zoom = 0 // zoom punch amount (decays in real time)
  realTime = 0
  stopsFired = 0
  impactsFired = 0
  hooks: FeelHooks

  constructor(s: FeelSettings, hooks: FeelHooks) {
    this.s = s
    this.hooks = hooks
  }

  get stopped() { return this.stopLeft > 0 }

  timeScale() {
    if (this.stopLeft > 0) return 0
    return this.s.slowMo ? 0.25 : 1
  }

  addTrauma(t: number) {
    this.trauma = Math.min(1, this.trauma + t)
  }

  hitStop(ms: number) {
    if (!this.s.hitStop || ms <= 0) return false
    // skip hits that land during an active stop; newest stop wins otherwise
    if (this.stopLeft > 0) return false
    this.stopId++
    this.stopLeft = Math.min(0.15, ms / 1000)
    this.stopsFired++
    return true
  }

  feedback(tier: Tier, pos: Vec3, opts: FeedbackOpts = {}) {
    const t = TIERS[tier]
    this.addTrauma(opts.trauma ?? t.trauma)
    if (this.s.particles) this.hooks.particles(tier, pos, opts, t.particles)
    if (tier === 'small') return
    const stopped = this.hitStop(tier === 'large' ? this.s.hitStopLargeMs : this.s.hitStopMedMs)
    if (opts.target && this.s.flash) {
      // flash covers the freeze plus a couple of frames after it (real time)
      const dur = (stopped ? this.stopLeft : 0) + 0.07
      if (this.s.reduceFlashing) opts.target.tintT = Math.max(opts.target.tintT, dur)
      else opts.target.flashT = Math.max(opts.target.flashT, dur)
    }
    if (tier === 'large') {
      if (this.s.zoomPunch) this.zoom = 1
      if (this.s.impactFrames && stopped) {
        this.impactLog = this.impactLog.filter(x => this.realTime - x < 1)
        if (this.impactLog.length < 3) {
          this.impactLog.push(this.realTime)
          this.impactLeft = 0.034 // ~2 frames at 60 fps
          this.impactTint = this.s.reduceFlashing
          this.impactsFired++
        }
      }
    }
  }

  update(realDt: number) {
    this.realTime += realDt
    if (this.stopLeft > 0) this.stopLeft = Math.max(0, this.stopLeft - realDt)
    if (this.impactLeft > 0) this.impactLeft = Math.max(0, this.impactLeft - realDt)
    this.trauma = Math.max(0, this.trauma - 1.25 * realDt)
    this.zoom = Math.max(0, this.zoom - realDt / 0.16)
    this.shakeT += realDt
  }

  // Eiserloh trauma shake: shake = trauma², summed sines (never per-frame random).
  shake(): { x: number, y: number, roll: number } {
    const k = this.trauma * this.trauma * this.s.shake
    if (k <= 0) return { x: 0, y: 0, roll: 0 }
    const t = this.shakeT * 30
    return {
      x: 8 * k * (0.6 * Math.sin(t * 1.7) + 0.4 * Math.sin(t * 3.1 + 1.3)),
      y: 6 * k * (0.6 * Math.sin(t * 2.3 + 0.7) + 0.4 * Math.sin(t * 2.9 + 2.1)),
      roll: 0.06 * k * Math.sin(t * 1.1 + 0.4)
    }
  }
}
