// Stack check sheet: every model at an 8-angle sweep, 1:1 tiles upscaled with nearest filtering.
import * as M from './models'
import { heroBank } from './heroAnim'
import { camLight } from './bake'
import { cropSprite, makeScratch, outline, renderPart, SQUASH } from './stack'
import { PAL_RGB, TRANSPARENT } from './palette'
import type { VoxelModel } from './voxel'

export function allModels(): VoxelModel[] {
  return [
    M.oakTree(0), M.oakTree(1), M.birchTree(1), M.pineTree(0), M.bush(0), M.rock(0), M.rock(1, true), M.steppingStone(0),
    M.grassTuft(0), M.grassTuft(1, 1), M.mushrooms(0), M.log(0),
    heroBank().model(heroBank().at('rest', 0)), heroBank().model(heroBank().at('idle', 0)), M.slime(0), M.goblin(0), M.club(), M.wolf(0), M.wolf(1, 2)
  ]
}

export function drawCheckSheet(canvas: HTMLCanvasElement, scale = 3) {
  const models = allModels()
  const cell = 96
  const cols = 8
  canvas.width = cols * cell * scale + 140
  canvas.height = models.length * cell * scale
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#5a6988'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  models.forEach((m, row) => {
    ctx.fillStyle = '#fff'
    ctx.font = '14px monospace'
    ctx.fillText(m.name, 6, row * cell * scale + 20)
    for (let a = 0; a < cols; a++) {
      const cam = a / cols * Math.PI * 2
      const sc = makeScratch(cell, cell)
      const oy = Math.min(cell - 6, Math.ceil(Math.hypot(m.w, m.h) * 0.5 * SQUASH + m.n) + 2)
      renderPart(sc, m, { angle: -cam, ox: cell / 2, oy, light: camLight(cam) })
      outline(sc)
      const sp = cropSprite(sc, cell / 2, oy)
      const img = new ImageData(cell, cell)
      for (let y = 0; y < sp.h; y++) {
        for (let x = 0; x < sp.w; x++) {
          const v = sp.px[y * sp.w + x]!
          if (v === TRANSPARENT) continue
          const tx = x - sp.ax + cell / 2, ty = y - sp.ay + oy
          if (tx < 0 || ty < 0 || tx >= cell || ty >= cell) continue
          const o = (ty * cell + tx) * 4
          const [r, g, b] = PAL_RGB[v]!
          img.data[o] = r
          img.data[o + 1] = g
          img.data[o + 2] = b
          img.data[o + 3] = 255
        }
      }
      const tmp = document.createElement('canvas')
      tmp.width = cell
      tmp.height = cell
      tmp.getContext('2d')!.putImageData(img, 0, 0)
      ctx.fillStyle = (a + row) % 2 ? '#3e8948' : '#63c74d'
      ctx.fillRect(140 + a * cell * scale, row * cell * scale, cell * scale, cell * scale)
      ctx.drawImage(tmp, 140 + a * cell * scale, row * cell * scale, cell * scale, cell * scale)
    }
  })
}
