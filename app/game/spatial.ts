// Uniform spatial hash (128 px cells) for props and solids: the renderer culls with it, collide
// and prop placement query it, so nothing loops over the whole world per frame.
export const CELL = 128

export class Grid<T extends { x: number, y: number }> {
  cols: number
  rows: number
  cells: T[][]
  count = 0

  constructor(public w: number, public h: number, public cell = CELL) {
    this.cols = Math.ceil(w / cell)
    this.rows = Math.ceil(h / cell)
    this.cells = Array.from({ length: this.cols * this.rows }, () => [])
  }

  private idx(x: number, y: number) {
    const cx = Math.max(0, Math.min(this.cols - 1, Math.floor(x / this.cell)))
    const cy = Math.max(0, Math.min(this.rows - 1, Math.floor(y / this.cell)))
    return cy * this.cols + cx
  }

  add(o: T) {
    this.cells[this.idx(o.x, o.y)]!.push(o)
    this.count++
  }

  // Visit everything in the cells touching the box (x±r, y±r). Not an exact circle test.
  each(x: number, y: number, r: number, fn: (o: T) => void) {
    const c = this.cell
    const x0 = Math.max(0, Math.floor((x - r) / c)), x1 = Math.min(this.cols - 1, Math.floor((x + r) / c))
    const y0 = Math.max(0, Math.floor((y - r) / c)), y1 = Math.min(this.rows - 1, Math.floor((y + r) / c))
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const list = this.cells[cy * this.cols + cx]!
        for (let i = 0; i < list.length; i++) fn(list[i]!)
      }
    }
  }

  // True if fn returns true for anything near (early exit).
  some(x: number, y: number, r: number, fn: (o: T) => boolean) {
    const c = this.cell
    const x0 = Math.max(0, Math.floor((x - r) / c)), x1 = Math.min(this.cols - 1, Math.floor((x + r) / c))
    const y0 = Math.max(0, Math.floor((y - r) / c)), y1 = Math.min(this.rows - 1, Math.floor((y + r) / c))
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const list = this.cells[cy * this.cols + cx]!
        for (let i = 0; i < list.length; i++) if (fn(list[i]!)) return true
      }
    }
    return false
  }

  removeIf(fn: (o: T) => boolean) {
    for (let i = 0; i < this.cells.length; i++) {
      const before = this.cells[i]!.length
      this.cells[i] = this.cells[i]!.filter(o => !fn(o))
      this.count -= before - this.cells[i]!.length
    }
  }
}
