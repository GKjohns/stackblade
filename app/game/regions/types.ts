// The region interface. One file per region exports a RegionDef; the engine (world.ts) joins
// it to the region's shape in docs/world_layout.json by id and iterates the registry.
import type { Ellipse } from '../layout'
import type { Rng } from '../rng'

export type PropType = 'oak' | 'birch' | 'pine' | 'bush' | 'rock' | 'rockB' | 'stone' | 'tuft' | 'flower' | 'shroom' | 'log' | 'stump' | 'fern'
  | 'plankBridge' | 'plankRail' | 'logBridge'
  | 'reed' | 'lily' | 'hedge' | 'pillar' | 'column' | 'rubble' | 'firepit' | 'bedroll' | 'flowerW'

export interface Prop {
  type: PropType
  variant: number
  x: number
  y: number
  r: number // collision radius (0 = none)
  phase: number // sway phase offset
  shade?: number // 0 lit, 1-2 steps darker (deep forest)
  flat?: boolean // lies on the ground: drawn under every actor instead of y-sorted
}

// collision radius + variant count per prop type (variants must match props/index.ts)
// tall: lets actors behind it show through (x-ray). flat: a ground decal, drawn under every actor.
export const PROP_INFO: Record<PropType, { r: number, variants: number, tall?: boolean, flat?: boolean }> = {
  oak: { r: 6, variants: 3, tall: true },
  birch: { r: 6, variants: 2, tall: true },
  pine: { r: 6, variants: 2, tall: true },
  bush: { r: 8, variants: 3, tall: true },
  rock: { r: 8, variants: 3 },
  rockB: { r: 14, variants: 2, tall: true },
  stone: { r: 0, variants: 2 },
  tuft: { r: 0, variants: 4 },
  flower: { r: 0, variants: 2 },
  shroom: { r: 0, variants: 2 },
  log: { r: 0, variants: 1 },
  stump: { r: 7, variants: 2 },
  fern: { r: 0, variants: 3 },
  plankBridge: { r: 0, variants: 1 },
  plankRail: { r: 0, variants: 1 },
  logBridge: { r: 0, variants: 1 },
  reed: { r: 0, variants: 3, tall: true }, // cattails: 0 tall, 1 medium, 2 leaves only
  lily: { r: 0, variants: 3, flat: true }, // pads for shallow water: 0 one pad, 1 two small, 2 pad with a blossom
  hedge: { r: 8, variants: 4, tall: true }, // clipped box hedge; the variant is its run: 0 E-W, 1 NE-SW, 2 N-S, 3 NW-SE (hedgeVariant)
  pillar: { r: 6, variants: 3, tall: true }, // 0 tall standing stone, 1 squat standing stone, 2 broken squared pillar
  column: { r: 7, variants: 1 }, // a fallen fluted column, lying east-west
  rubble: { r: 0, variants: 2 }, // low broken blocks; 1 has a column drum
  firepit: { r: 0, variants: 1, flat: true }, // ash ring in a circle of stones
  bedroll: { r: 0, variants: 1, flat: true },
  flowerW: { r: 0, variants: 2 } // white: 0 daisy, 1 a pair of snowdrops
}

// which hedge variant runs along (dx, dy)
export function hedgeVariant(dx: number, dy: number) {
  const a = Math.atan2(dy, dx)
  return ((Math.round(-a / (Math.PI / 4)) % 4) + 4) % 4
}

export type Zone = [x: number, y: number, r: number]
export type Pool = [x: number, y: number, rx: number, ry: number]
export type Mix = Partial<Record<PropType, number>>
export type GroundKind = 'grass' | 'floor' | 'shallow' | 'dirt'

// ---------------------------------------------------------------- ground
export interface GroundSpec {
  // four palette indices, dark to light. The painter quantises a value (calm noise, darker at
  // the rim, lifted in sun pools) into these. Yellow is always stippled over the tone below it.
  tones: [number, number, number, number]
  bias: number // shifts the whole region lighter (+) or darker (-); about -0.3 .. 0.3
  sunPools: number // how many soft pools of light (placed for you unless listed in sunPoolAt)
  sunPoolAt?: Pool[] // explicit pools; they count toward sunPools
  glyphDensity: number // 0..1 share of grass-blade glyph cells
  flecks: [color: number, chance: number][] // single-pixel litter / petals
  // noise-thresholded patches of bare ground (still walkable)
  patches?: { kind: 'flagstone' | 'loam' | 'mud', colors: number[], coverage: number, scale: number }
  // wadeable puddles off the river (Kind.Shallow)
  puddles?: { coverage: number, scale: number }
}

// ---------------------------------------------------------------- prop rules (modes.ts)
interface RuleBase {
  shade?: number // overrides the region's propShade
  keepClearOf?: Zone[]
  on?: GroundKind[] // ground kinds this rule may plant on (default: the region's own ground)
}
export interface ScatterRule extends RuleBase { mode: 'scatter', prop: PropType, per10k: number, minSep: number, near?: PropType }
export interface ClumpRule extends RuleBase {
  mode: 'clump'
  clumpsPer100k: number
  perClump: [number, number]
  radius: number
  mix: Mix
  minSep: number // between clump centres (0 = anywhere)
  treeSep?: number // between solid members of one clump
  understory?: Mix // counts of small props tucked around each clump
  rimOnly?: number // only where the normalised distance from the centre is above this (0..1)
}
export interface RingRule extends RuleBase { mode: 'ring', prop: PropType, rings: number, radius: [number, number], count: [number, number] }
export interface EdgeRule extends RuleBase { mode: 'edge', prop: PropType, per100pxEdge: number, inset: [number, number] }
export interface WallLinesRule extends RuleBase { mode: 'wallLines', prop: PropType, lines: number, length: [number, number], spacing: number, gapEvery: number }
export interface RimRingRule extends RuleBase { mode: 'rimRing', prop: PropType, spacing: number, gapAt?: Zone[], offset?: number, arc?: [number, number] } // offset: px outside the rim (default 3); arc: radians (0 = east, PI/2 = south), default the whole rim
export interface PoissonRule extends RuleBase { mode: 'poisson', mix: Mix, minSep: number, onlyWithinPxOfWalkable: number, minDepth?: number, shadeByDepth?: [number, number] } // minDepth: trunks stand this far back from walkable ground
export interface SunPoolBedsRule extends RuleBase { mode: 'sunPoolBeds', prop: PropType, bedsPerPool: number, perBed: number }
export type PropRule = ScatterRule | ClumpRule | RingRule | EdgeRule | WallLinesRule | RimRingRule | PoissonRule | SunPoolBedsRule

// ---------------------------------------------------------------- enemies
export type EnemyKind = 'slime' | 'goblin' | 'wolf'
export interface EnemyTable {
  maxAlive: number
  respawnS: number
  groupSize: [number, number]
  table: Partial<Record<EnemyKind, number>> // weights
  safeZone?: Zone // nothing spawns inside
  avoid?: Zone[]
  afterFirstShrine?: boolean // stays empty until the first legendary is claimed
}

// ---------------------------------------------------------------- placement context
// A pool of light on the ground (render only): additive, quantised to three dithered steps.
export interface LightOpts {
  color: number // palette index
  radius: number // world px
  intensity?: number // 0..1 (default 0.5); 1 adds about half the colour at the centre
  ry?: number // squash the pool north-south (default = radius)
  pulse?: number // 0..1 slow breathing depth (halved with reduce-flashing on)
  hz?: number // pulse rate (default 0.25, capped at 1)
  flicker?: number // 0..1 smooth ember flicker depth (off with reduce-flashing on); never a strobe
}
export interface FireflyOpts {
  colors?: number[] // one per firefly, cycled (overrides the single colour)
  size?: 1 | 2 // 2: always shows its halo (reads from further off)
  height?: [number, number] // px above the ground (default [10, 40]); [2, 7] hugs the ground
  spread?: [number, number] // half-width, half-depth of the drift in px (default [22, 18])
}
// Drifting things in a region's air (render only, capped at 48 per kind).
export interface AmbientSpec {
  kind: 'petal' | 'moth' | 'pollen'
  count: number // how many in a 260 px window round the camera
  colors: number[]
}

export interface AddOpts { variant?: number, shade?: number, r?: number, flat?: boolean, phase?: number }

// What a region's rules and decorate() hook can see and do. Everything is scoped to the region:
// there is no handle on other regions, the river or the engine.
export interface PlaceCtx {
  rng: Rng
  shape: Ellipse | null // null for the Deepwood (no single shape)
  area: number // px² the density rules scale by
  pools: Pool[] // this region's sun pools
  shade: number // default prop shade
  // --- queries
  inside(x: number, y: number): boolean // is this point this region's ground
  dNorm(x: number, y: number): number // 0 at the centre, 1 at the rim (0 for the Deepwood)
  ground(x: number, y: number): GroundKind | 'water' | 'bank' | 'bridge'
  free(x: number, y: number, sep: number): boolean // no solid within sep (+ its radius)
  reserved(x: number, y: number, solid: boolean): boolean // inside a keep-clear zone (shrines, spawn, landmarks)
  pathDist(x: number, y: number): number // px to the edge of the nearest dirt path (negative on it)
  walkDepth(x: number, y: number): number // px into the Deepwood from the nearest walkable ground
  countNear(type: PropType, x: number, y: number, r: number): number
  // --- sampling
  samplePoint(): [number, number] // uniform over the region
  edgePoint(insetMin: number, insetMax: number): [number, number] // on the rim, inset px inward (negative = outward)
  edgeLength: number
  // --- placing
  add(type: PropType, x: number, y: number, o?: AddOpts): Prop // unconditional
  // checked: right ground kind, clear of solids / zones / paths. sep = clearance from solids.
  place(type: PropType, x: number, y: number, sep: number, rule?: { shade?: number, keepClearOf?: Zone[], on?: GroundKind[] }, o?: AddOpts): Prop | null
  reserve(x: number, y: number, r: number, solidsOnly?: boolean): void // keep later props out
  // --- landmark helpers
  firefly(x: number, y: number, n?: number, color?: number, o?: FireflyOpts): void // a drift of fireflies (render only)
  light(x: number, y: number, o: LightOpts): void // a soft pool of light on the ground (render only)
  // repaint walkable ground inside an ellipse; fn returns a palette index or -1 to leave the pixel
  paint(cx: number, cy: number, rx: number, ry: number, fn: (x: number, y: number, d: number, cur: number) => number): void
  // paint with an organic rim: the ellipse is warped by world noise (`wobble`, default 0.3 of the
  // radius) and its last `feather` (default 0.35) breaks up through grain() instead of a Bayer
  // screen. fn gets the warped d (0 centre, 1 rim) and is only called for pixels that survive.
  paintSoft(cx: number, cy: number, rx: number, ry: number, fn: (x: number, y: number, d: number, cur: number) => number, o?: { wobble?: number, feather?: number, seed?: number }): void
  noise(x: number, y: number, scale?: number, seed?: number): number // smooth world noise 0..1 (scale = feature size in px, default 12)
  grain(x: number, y: number, seed?: number): number // per-pixel dither threshold 0..1, clumpy rather than a grid
}

// ---------------------------------------------------------------- the region
export interface RegionDef {
  id: string // must match a region id in docs/world_layout.json
  name: string
  hidden?: boolean // no map colour until found; toast reads as a discovery
  mapColor: number // minimap colour once visited
  ground: GroundSpec
  propShade: number // 0 lit, 1-2 darker
  props: PropRule[]
  enemies: EnemyTable
  ambient?: AmbientSpec[] // petals, moths, pollen in the air
  // landmarks and anything the generic modes cannot say; runs before `props`
  decorate?(ctx: PlaceCtx): void
}

// The Deepwood (background) and the river are not ellipses but use the same hooks.
export interface FeatureDef {
  id: string
  name: string
  props: PropRule[]
  decorate?(ctx: PlaceCtx): void
}
