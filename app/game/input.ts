// Keyboard + optional gamepad. Edge presses are stamped in GAME time so the buffer window
// (and presses made during a hit-stop freeze) resolve against the simulation clock.

export type Action = 'attack' | 'dodge' | 'hop' | 'rotL' | 'rotR' | 'restart'
  | 'w1' | 'w2' | 'w3' | 'w4' | 'g1' | 'g2' | 'g3' | 'grant' | 'map'

const KEYMAP: Record<string, Action | 'up' | 'down' | 'left' | 'right'> = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyJ: 'attack', Space: 'attack', KeyK: 'dodge', ShiftLeft: 'dodge', ShiftRight: 'dodge',
  KeyL: 'hop', KeyQ: 'rotL', KeyE: 'rotR', KeyR: 'restart', Enter: 'restart',
  // legendary loadout: 1-4 weapons, 5-7 toggle gear, G grants everything (demo key)
  Digit1: 'w1', Digit2: 'w2', Digit3: 'w3', Digit4: 'w4', Digit5: 'g1', Digit6: 'g2', Digit7: 'g3', KeyG: 'grant',
  KeyM: 'map' // show / hide the minimap
}

export class Input {
  held = new Set<string>()
  // press stamp per action (game seconds); -Infinity = consumed / never
  stamp: Record<Action, number> = {
    attack: -Infinity, dodge: -Infinity, hop: -Infinity, rotL: -Infinity, rotR: -Infinity, restart: -Infinity,
    w1: -Infinity, w2: -Infinity, w3: -Infinity, w4: -Infinity, g1: -Infinity, g2: -Infinity, g3: -Infinity, grant: -Infinity, map: -Infinity
  }

  // real-time edge queue for UI-ish actions (camera rotation)
  pending: Action[] = []
  gameTime = 0
  private padPrev: boolean[] = []
  private onDown = (e: KeyboardEvent) => {
    const a = KEYMAP[e.code]
    if (!a) return
    const t = e.target as HTMLElement | null
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
    // UI controls keep the keys they need (arrows/space/enter); letter keys still reach the game
    if (t && t.closest?.('[data-feel-panel]') && /^(Arrow|Space|Enter|Shift)/.test(e.code)) return
    e.preventDefault()
    if (e.repeat) return
    this.press(a)
  }

  private onUp = (e: KeyboardEvent) => {
    const a = KEYMAP[e.code]
    if (!a) return
    this.release(a)
  }

  private onBlur = () => this.held.clear()

  attach(el: Window) {
    el.addEventListener('keydown', this.onDown)
    el.addEventListener('keyup', this.onUp)
    el.addEventListener('blur', this.onBlur)
  }

  detach(el: Window) {
    el.removeEventListener('keydown', this.onDown)
    el.removeEventListener('keyup', this.onUp)
    el.removeEventListener('blur', this.onBlur)
  }

  press(a: string) {
    this.held.add(a)
    if (a in this.stamp) {
      this.stamp[a as Action] = this.gameTime
      this.pending.push(a as Action)
    }
  }

  release(a: string) { this.held.delete(a) }

  // true if pressed within `windowS` game-seconds; consumes the press
  buffered(a: Action, windowS: number): { ok: boolean, age: number } {
    const age = this.gameTime - this.stamp[a]
    if (age <= windowS + 1e-6) {
      this.stamp[a] = -Infinity
      return { ok: true, age }
    }
    return { ok: false, age }
  }

  takePending(a: Action) {
    const i = this.pending.indexOf(a)
    if (i < 0) return false
    this.pending.splice(i, 1)
    return true
  }

  clearPending() { this.pending.length = 0 }

  axis(): { x: number, y: number } {
    let x = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0)
    let y = (this.held.has('down') ? 1 : 0) - (this.held.has('up') ? 1 : 0)
    const pad = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads()[0] : null
    if (pad) {
      const ax = pad.axes[0] ?? 0, ay = pad.axes[1] ?? 0
      if (Math.hypot(ax, ay) > 0.25) {
        x = ax
        y = ay
      }
    }
    const l = Math.hypot(x, y)
    return l > 1 ? { x: x / l, y: y / l } : { x, y }
  }

  pollPad() {
    const pad = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads()[0] : null
    if (!pad) return
    const map: [number, Action][] = [[0, 'hop'], [2, 'attack'], [1, 'dodge'], [4, 'rotL'], [5, 'rotR'], [9, 'restart']]
    for (const [bi, a] of map) {
      const p = !!pad.buttons[bi]?.pressed
      if (p && !this.padPrev[bi]) this.press(a)
      if (!p && this.padPrev[bi]) this.release(a)
      this.padPrev[bi] = p
    }
  }
}
