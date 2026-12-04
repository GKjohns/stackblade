// Generic prop placement modes. A region's recipe is a list of rules; each rule names a mode
// and the engine runs it through here. Modes only talk to the PlaceCtx, never to the world.
import type { Rng } from '../rng'
import { PROP_INFO, type ClumpRule, type EdgeRule, type Mix, type PlaceCtx, type PoissonRule, type PropRule, type PropType, type RimRingRule, type RingRule, type ScatterRule, type SunPoolBedsRule, type WallLinesRule } from './types'

function pick(mix: Mix, rng: Rng): PropType {
  let total = 0
  for (const k in mix) total += mix[k as PropType]!
  let r = rng() * total
  for (const k in mix) {
    r -= mix[k as PropType]!
    if (r <= 0) return k as PropType
  }
  return Object.keys(mix)[0] as PropType
}
const span = (r: [number, number], rng: Rng) => r[0] + rng() * (r[1] - r[0])
const count = (r: [number, number], rng: Rng) => r[0] + Math.floor(rng() * (r[1] - r[0] + 1))
// clearance a prop wants from solids when the rule gives none
const sepOf = (t: PropType, minSep: number) => PROP_INFO[t].r > 0 ? Math.max(minSep * 0.35, PROP_INFO[t].r + 4) : 0

// N props of one type sprinkled over the region, minSep apart from each other.
function scatter(rule: ScatterRule, c: PlaceCtx) {
  const n = Math.round(rule.per10k * c.area / 10000)
  const own: [number, number][] = []
  const solid = PROP_INFO[rule.prop].r > 0
  let placed = 0
  for (let t = 0; placed < n && t < n * 30 + 60; t++) {
    const [x, y] = c.samplePoint()
    if (rule.near && c.countNear(rule.near, x, y, 34) === 0) continue
    let ok = true
    for (const [ox, oy] of own) {
      if (Math.abs(ox - x) < rule.minSep && Math.abs(oy - y) < rule.minSep && Math.hypot(ox - x, oy - y) < rule.minSep) {
        ok = false
        break
      }
    }
    if (!ok) continue
    if (c.place(rule.prop, x, y, solid ? Math.min(rule.minSep, 30) : 0, rule)) {
      own.push([x, y])
      placed++
    }
  }
}

// Clusters: a centre, a handful of members within `radius`, an understory tucked around it.
function clump(rule: ClumpRule, c: PlaceCtx) {
  const n = Math.round(rule.clumpsPer100k * c.area / 100000)
  const centres: [number, number][] = []
  let made = 0
  for (let t = 0; made < n && t < n * 40 + 80; t++) {
    const [gx, gy] = c.samplePoint()
    if (rule.rimOnly !== undefined && c.dNorm(gx, gy) < rule.rimOnly) continue
    if (rule.minSep > 0) {
      if (centres.some(([ox, oy]) => Math.hypot(ox - gx, oy - gy) < rule.minSep)) continue
      // a grove wants its whole footprint on its own ground
      let ok = c.inside(gx, gy)
      for (let j = 0; j < 8 && ok; j++) ok = c.inside(gx + Math.cos(j * 0.785) * rule.radius, gy + Math.sin(j * 0.785) * rule.radius)
      if (!ok || c.reserved(gx, gy, true)) continue
    }
    const members = count(rule.perClump, c.rng)
    const a0 = c.rng() * Math.PI * 2
    let got = 0
    for (let m = 0; m < members; m++) {
      const type = pick(rule.mix, c.rng)
      const solid = PROP_INFO[type].r > 0
      for (let tries = 0; tries < 8; tries++) {
        // solids ring the centre (so trunks read apart); small props fill the disc
        const a = solid ? a0 + m * (Math.PI * 2 / members) + c.rng() * 0.7 : c.rng() * Math.PI * 2
        const r = solid ? rule.radius * (members === 1 ? 0 : 0.45 + c.rng() * 0.55) : Math.sqrt(c.rng()) * rule.radius
        const x = gx + Math.cos(a) * r, y = gy + Math.sin(a) * r * 0.85
        if (c.place(type, x, y, solid ? rule.treeSep ?? sepOf(type, 0) : 0, rule)) {
          got++
          break
        }
      }
    }
    if (!got) continue
    centres.push([gx, gy])
    made++
    for (const k in rule.understory) {
      const type = k as PropType
      for (let u = 0; u < rule.understory[type]!; u++) {
        const a = c.rng() * Math.PI * 2, r = 8 + c.rng() * (rule.radius + 10)
        c.place(type, gx + Math.cos(a) * r, gy + Math.sin(a) * r, PROP_INFO[type].r > 0 ? 12 : 0, rule)
      }
    }
  }
}

// Fairy rings: `count` props evenly on a circle, open in the middle.
function ring(rule: RingRule, c: PlaceCtx) {
  let made = 0
  for (let t = 0; made < rule.rings && t < rule.rings * 40; t++) {
    const [gx, gy] = c.samplePoint()
    const rad = span(rule.radius, c.rng)
    if (!c.free(gx, gy, rad + 6) || c.reserved(gx, gy, true) || c.pathDist(gx, gy) < rad + 4) continue
    let ok = true
    for (let j = 0; j < 8 && ok; j++) ok = c.inside(gx + Math.cos(j * 0.785) * rad, gy + Math.sin(j * 0.785) * rad)
    if (!ok) continue
    const n = count(rule.count, c.rng), a0 = c.rng() * 6.28
    for (let k = 0; k < n; k++) {
      const a = a0 + k / n * Math.PI * 2
      c.place(rule.prop, gx + Math.cos(a) * rad, gy + Math.sin(a) * rad, 0, rule)
    }
    c.reserve(gx, gy, rad + 4, true)
    made++
  }
}

// Along the region's rim, `inset` px inward (negative = outward, under the Deepwood's eaves).
function edge(rule: EdgeRule, c: PlaceCtx) {
  const n = Math.round(rule.per100pxEdge * c.edgeLength / 100)
  const solid = PROP_INFO[rule.prop].r > 0
  for (let k = 0; k < n; k++) {
    for (let t = 0; t < 6; t++) {
      const [x, y] = c.edgePoint(rule.inset[0], rule.inset[1])
      if (c.place(rule.prop, x, y, solid ? 14 : 0, rule)) break
    }
  }
}

// Rows of solids that read as fallen walls, with a gap every few so nothing is sealed.
function wallLines(rule: WallLinesRule, c: PlaceCtx) {
  let made = 0
  for (let t = 0; made < rule.lines && t < rule.lines * 30; t++) {
    const [x0, y0] = c.samplePoint()
    const a = c.rng() * Math.PI, len = span(rule.length, c.rng)
    const dx = Math.cos(a), dy = Math.sin(a)
    if (!c.inside(x0 + dx * len, y0 + dy * len) || c.dNorm(x0, y0) > 0.85) continue
    const steps = Math.floor(len / rule.spacing)
    let put = 0
    const skip = Math.floor(c.rng() * rule.gapEvery)
    for (let k = 0; k <= steps; k++) {
      if ((k + skip) % (rule.gapEvery + 1) === rule.gapEvery) continue
      const j = (c.rng() - 0.5) * 6
      if (c.place(rule.prop, x0 + dx * k * rule.spacing - dy * j, y0 + dy * k * rule.spacing + dx * j, PROP_INFO[rule.prop].r + 2, rule)) put++
    }
    if (put >= 2) made++
  }
}

// An unbroken ring of props on the region's rim (a wall of trunks), open only at gapAt.
function rimRing(rule: RimRingRule, c: PlaceCtx) {
  const s = c.shape
  if (!s) return
  const [a0, a1] = rule.arc ?? [0, Math.PI * 2]
  const n = Math.max(1, Math.round(c.edgeLength * (a1 - a0) / (Math.PI * 2) / rule.spacing))
  for (let k = 0; k < n; k++) {
    const a = a0 + k / n * (a1 - a0)
    const off = rule.offset ?? 3
    const x = s.cx + Math.cos(a) * (s.rx + off), y = s.cy + Math.sin(a) * (s.ry + off)
    if (rule.gapAt?.some(([gx, gy, gr]) => Math.hypot(gx - x, gy - y) < gr)) continue
    c.add(rule.prop, x, y, { shade: rule.shade })
  }
}

// Dart-thrown fill at a minimum spacing (the Deepwood wall), darker with depth.
function poisson(rule: PoissonRule, c: PlaceCtx) {
  const tries = Math.round(c.area / (rule.minSep * rule.minSep) * 9)
  for (let t = 0; t < tries; t++) {
    const [x, y] = c.samplePoint()
    const depth = c.walkDepth(x, y)
    if (depth > rule.onlyWithinPxOfWalkable || depth < (rule.minDepth ?? 0)) continue
    let shade = rule.shade
    if (rule.shadeByDepth) {
      const d = depth + (c.rng() - 0.5) * 30
      shade = d > rule.shadeByDepth[1] ? 2 : d > rule.shadeByDepth[0] ? 1 : 0
    }
    c.place(pick(rule.mix, c.rng), x, y, rule.minSep, rule, { shade })
  }
}

// Flower beds in the sun pools.
function sunPoolBeds(rule: SunPoolBedsRule, c: PlaceCtx) {
  for (const [px, py, rx, ry] of c.pools) {
    for (let bed = 0; bed < rule.bedsPerPool; bed++) {
      const bx = px + (c.rng() - 0.5) * rx, by = py + (c.rng() - 0.5) * ry
      const variant = Math.floor(c.rng() * PROP_INFO[rule.prop].variants)
      for (let t = 0; t < rule.perBed; t++) c.place(rule.prop, bx + (c.rng() - 0.5) * 14, by + (c.rng() - 0.5) * 10, 0, rule, { variant })
    }
  }
}

export function runRule(rule: PropRule, c: PlaceCtx) {
  switch (rule.mode) {
    case 'scatter': return scatter(rule, c)
    case 'clump': return clump(rule, c)
    case 'ring': return ring(rule, c)
    case 'edge': return edge(rule, c)
    case 'wallLines': return wallLines(rule, c)
    case 'rimRing': return rimRing(rule, c)
    case 'poisson': return poisson(rule, c)
    case 'sunPoolBeds': return sunPoolBeds(rule, c)
  }
}
