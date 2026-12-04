// The world layout (docs/world_layout.json) typed for the engine. The JSON is the source of
// truth for geometry: world size, region shapes, the river, crossings, paths, shrines.
import raw from '../../docs/world_layout.json'

export interface Ellipse { cx: number, cy: number, rx: number, ry: number }
export interface LayoutRegion { id: string, name: string, hidden?: boolean, priority?: number, edgeNoise: number, shape: Ellipse & { type: string } }
export interface RiverPoint { y: number, x: number, half: number, deepHalf: number }
export interface LayoutStone { id?: string, x: number, y: number, r: number }
export interface Crossing {
  id: string
  name: string
  type: 'stepping_stones' | 'ford' | 'log_bridge' | 'plank_bridge'
  x: number
  y: number
  width: number
  length?: number
  stones?: LayoutStone[]
}
export interface LayoutPath { id: string, name: string, width: number, corridor: number, points: [number, number][] }
export interface Connector { id: string, name: string, width: number, to: string, from: string, points: [number, number][] }
export interface LayoutShrine {
  legendary: string
  name: string
  x: number
  y: number
  region: string
  hidden: boolean
  guarded: boolean
  encounter?: string
  hint: string
  hintPoints?: [number, number][]
}
export interface Encounter {
  id: string
  shrine: string
  trigger: { x: number, y: number, r: number }
  spawns: { type: 'slime' | 'goblin' | 'wolf', count: number }[]
  spawnRing: [number, number]
}
export interface Landmark { id: string, name: string, x: number, y: number, build: string }
export interface Layout {
  world: { width: number, height: number, borderThicket: number }
  player: { start: [number, number] }
  regions: LayoutRegion[]
  river: {
    points: RiverPoint[]
    islands: (Ellipse & { id: string, name: string })[]
    bankStrip: { width: number }
    bankBreaks: { yFrom: number, yTo: number }[]
  }
  crossings: Crossing[]
  stones: LayoutStone[]
  paths: LayoutPath[]
  connectors: Connector[]
  shrines: LayoutShrine[]
  encounters: Encounter[]
  landmarks: Landmark[]
}

export const LAYOUT = raw as unknown as Layout
export const WORLD_W = LAYOUT.world.width
export const WORLD_H = LAYOUT.world.height
export const START = { x: LAYOUT.player.start[0], y: LAYOUT.player.start[1] }

export function landmark(id: string) {
  const l = LAYOUT.landmarks.find(m => m.id === id)
  if (!l) throw new Error(`no landmark ${id}`)
  return l
}
export function layoutShrine(legendary: string) {
  const s = LAYOUT.shrines.find(m => m.legendary === legendary)
  if (!s) throw new Error(`no shrine ${legendary}`)
  return s
}
export function layoutRegion(id: string) {
  const r = LAYOUT.regions.find(m => m.id === id)
  if (!r) throw new Error(`no region ${id} in world_layout.json`)
  return r
}
