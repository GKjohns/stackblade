# Regions

One file per region. The engine (`../world.ts`) never names a region: it iterates the registry in
`index.ts`, joins each file to its shape in `docs/world_layout.json` by `id`, paints its ground,
runs its `decorate()` hook, then its prop recipe. The spawner (`../spawner.ts`) reads its enemy
table. So a region can be reworked by editing one file, and nine people can do that at once.

| File | Region |
|---|---|
| `wakeglade.ts` | Waking Glade (start) |
| `palewood.ts` | Palewood (birch glade, Crown Knoll, Three Sisters) |
| `gloamhollow.ts` | Gloamhollow (dark pines, Lantern Pine, firefly trail) |
| `elderstone.ts` | Elderstone Rise (boulders, flagstone, the Cold Hearth) |
| `larksward.ts` | Larksward (meadow, the Hare Oak) |
| `capring.ts` | Capring Dell (mushrooms, Grand Ring, mushroom trail, hedge) |
| `reedmere.ts` | Reedmere (marsh on the river, Heron Log) |
| `owlshush.ts` | Owl's Hush (hidden lawn in a pine ring) |
| `mooncove.ts` | Mooncove (hidden bank) and Thorn Eyot's dressing |
| `deepwood.ts` | The Deepwood (background wall; a `FeatureDef`, no shape) |
| `runnel.ts` | The river's dressing: stones, bridges, cairns, reeds (a `FeatureDef`) |

## The interface (`types.ts`)

```ts
export const myregion: RegionDef = {
  id: 'myregion',          // must match a region id in docs/world_layout.json
  name: 'My Region',       // the toast and the teleport menu
  hidden: false,           // true: no map colour until found, toast reads "A HIDDEN PLACE"
  mapColor: C.green,       // minimap colour once visited
  ground: { ... },         // GroundSpec, below
  propShade: 0,            // default shade for props: 0 lit, 1-2 darker
  props: [ ... ],          // PropRule[], run in order
  enemies: { ... },        // EnemyTable
  ambient: [ ... ],        // optional: petals / moths / pollen in the air
  decorate(c) { ... }      // optional: landmarks; runs BEFORE props
}
```

**GroundSpec**: `tones` (four palette indices dark to light), `bias` (lighter/darker, about -0.3
to 0.3), `sunPools` (count) and `sunPoolAt` (explicit `[x, y, rx, ry]` ellipses, counted in
`sunPools`), `glyphDensity` (0..1 grass-blade glyphs), `flecks` (`[colour, chance]` single pixels),
optional `patches` (`flagstone` / `loam` / `mud`: noise-thresholded bare ground, still walkable) and
`puddles` (wadeable `Kind.Shallow`; their rims break up through a noise dither and the ground
beside them is damp). The painter quantises a value (calm noise, darker toward the
rim, lifted in sun pools) into the four tones; yellow is always stippled, never flat; the last 12%
before the rim dithers into the Deepwood floor.

**Prop rules** (`modes.ts`). Every rule may add `shade`, `keepClearOf: [x, y, r][]` and
`on: ('grass' | 'floor' | 'shallow' | 'dirt')[]` (default: grass).

| mode | what it does | fields |
|---|---|---|
| `scatter` | N of one prop, `minSep` apart | `prop, per10k, minSep, near?` |
| `clump` | clusters with an understory | `clumpsPer100k, perClump, radius, mix, minSep, treeSep?, understory?, rimOnly?` |
| `ring` | fairy rings, open in the middle | `prop, rings, radius, count` |
| `edge` | along the rim, `inset` px inward (negative = outward) | `prop, per100pxEdge, inset` |
| `wallLines` | rows of solids with gaps (ruined walls) | `prop, lines, length, spacing, gapEvery` |
| `rimRing` | an unbroken ring on the rim | `prop, spacing, gapAt?, offset?, arc?` |
| `poisson` | dart-thrown fill (the Deepwood) | `mix, minSep, onlyWithinPxOfWalkable, minDepth?, shadeByDepth?` |
| `sunPoolBeds` | flower beds in the sun pools | `prop, bedsPerPool, perBed` |

Densities scale with the region's area, so the same recipe works if the shape changes.

**`decorate(c: PlaceCtx)`** is for anything a mode cannot say. Useful calls:
`c.add(type, x, y, { variant, shade })` (unconditional), `c.place(type, x, y, sep, rule?)`
(checked: ground kind, solids, paths, keep-clear zones), `c.reserve(x, y, r, solidsOnly?)` (keep
later props out, including the Deepwood's), `c.firefly(...)`, `c.light(...)`, `c.paint(cx, cy, rx,
ry, fn)` (repaint walkable ground inside an ellipse), `c.paintSoft(...)`, and the queries `c.inside`, `c.dNorm`,
`c.ground`, `c.free`, `c.pathDist`, `c.pools`, `c.shape`, `c.rng`. Landmark positions come from
the JSON: `landmark('grand_ring')`, `layoutShrine('moonthorn').hintPoints`, `layoutRegion(id)`.

**Light pools**: `c.light(x, y, { color, radius, intensity?, ry?, pulse?, hz?, flicker? })`. A soft
additive pool on the ground plane, quantised to three world-anchored dither steps. `intensity` 1
adds about half the colour at the centre (0.25 is faint, 0.5 a moon pool, 0.7 embers). `pulse` is a
slow breathing depth (0..1, at `hz` up to 1), `flicker` a smooth ember waver; neither can strobe,
and reduce-flashing holds the pool steady. Actors and effects are never tinted, so a fight inside
a pool keeps its colours. Lights cost nothing off screen; keep a region to a handful.

**Fireflies**: `c.firefly(x, y, n?, colour?, { colors?, size?, height?, spread? })`. `colors` gives
each firefly its own colour (cycled), `size: 2` always shows the halo, `height: [2, 8]` hugs the
ground (default `[10, 40]`), `spread` is the drift's half-width and half-depth in px (default
`[22, 18]`). To make a trail read, string small low drifts every 16 px along the line
(`gloamhollow.ts`).

**Ambient air**: `ambient: [{ kind: 'petal' | 'moth' | 'pollen', count, colors }]` on the RegionDef.
`count` is how many live in a 260 px window round the camera (capped at 48); they only draw over
the region's own ground. Render-side and stateless: no sim cost, no RNG.

**Organic paint**: `c.paintSoft(cx, cy, rx, ry, fn, { wobble?, feather?, seed? })` is `c.paint` with
the ellipse warped by world noise and its rim broken up by a clumpy grain instead of a Bayer screen;
`fn` gets the warped `d`. For your own edges, `c.noise(x, y, scale?, seed?)` is smooth world noise
(0..1) and `c.grain(x, y, seed?)` a per-pixel dither threshold (0..1): `if (c.grain(x, y) < fade)
return -1` instead of `BAYER4[...] < fade * 16` (`larksward.ts` blotches).

**Props** (`PROP_INFO` in `types.ts` has radius, variants, `tall`, `flat`):

| prop | variants | notes |
|---|---|---|
| `reed` | 0 tall cattails, 1 medium, 2 leaves only | sways; stands on grass or shallows. Mix one reed to two tufts or a bed turns into a wall |
| `lily` | 0 one pad, 1 two small, 2 pad with a blossom | flat decal for `on: ['shallow']` |
| `hedge` | 0 E-W, 1 NE-SW, 2 N-S, 3 NW-SE | clipped box hedge, r 8, 20 px long: plant every 14 px along the run with `variant: hedgeVariant(dx, dy)` |
| `pillar` | 0 tall standing stone, 1 squat one, 2 broken squared pillar | r 6, x-rays like a tree |
| `column` | 0 | fallen fluted column lying east-west, r 7 |
| `rubble` | 0 blocks, 1 blocks and a column drum | low, no collision |
| `firepit`, `bedroll` | 0 | flat ground decals (drawn under every actor): `reserve(x, y, r)` so nothing grows through them |
| `flowerW` | 0 daisy, 1 snowdrops | white; `flower` stays 0 yellow, 1 pink |
| `stone` | 0, 1 | stepping stone / flat slab: pale top, moss pad. The river's own stones also get a ring of broken water |

Passing `phase` (and `variant`) in `AddOpts` means `add` / `place` take no dice from `c.rng`, so a
prop added to a finished region does not reshuffle everything placed after it.

**EnemyTable**: `maxAlive`, `respawnS`, `groupSize: [min, max]`, `table` (weights per `slime` /
`goblin` / `wolf`; one kind per group), optional `safeZone`, `avoid`, `afterFirstShrine`.

## Previewing a region

Dev server: `npx nuxt dev --port 3190`, then in the page use the "Teleport to…" menu, or in the
console `window.teleport('gloamhollow')` (also a legendary id for its shrine, a crossing id,
`'start'`, or `'x,y'`). World generation runs once at load: save the file and reload.

Captures (native 384x216 buffer, one per stop):

```sh
ROUND=r1 ONLY=gloamhollow node scripts/shot.mjs verification/world tour      # one region
ROUND=r1 ONLY=none EXTRA="edge=1795,548;pond=1560,390" node scripts/shot.mjs verification/world tour
node scripts/shot.mjs verification/world worldprobe   # overview.png of the whole map + prop counts
node scripts/shot.mjs verification/world world        # the full regression (must stay green)
```

`window.__game.spawner.paused = true` stops enemies while you look; `tour` does that for you.

## What a region file may and may not touch

May:
- everything in its own `RegionDef`: tones, flecks, patches, the prop recipe, the enemy table;
- its own landmarks in `decorate()`, at positions read from the layout JSON;
- `../palette` (`C`), `../rng`, `../layout` (read only), `./types`.

May not:
- import another region file, `../world`, the renderer or the spawner;
- place props or paint ground outside its own shape (a landmark on its approach path is the one
  exception: Palewood's Three Sisters);
- change geometry: shapes, paths, the river, crossings, shrine positions and connectors live in
  `docs/world_layout.json` and are the engine's business;
- block a path or a hidden connector with solids (`place()` already refuses; `add()` does not check);
- edit `modes.ts` / `types.ts` for a one-off. If a region needs a new mode, add it as a new
  mode (do not change an existing one's behaviour) and say so in the hand-off, since every
  region shares that file.

New prop models go in `../props/` and are registered in `../props/index.ts` with their collision
radius and variant count in `PROP_INFO` (`types.ts`). That is shared ground: coordinate before
adding one.
