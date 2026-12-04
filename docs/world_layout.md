# Stackblade world layout: the Runnel Wood

Design for growing the single clearing into a small open world. Data for the engine pass is in
`docs/world_layout.json` (same coordinates as here: world px, origin top-left, +y south). This file is
the reasoning; the JSON is the source of truth for numbers.

## 1. Concept

One river, the **Runnel**, runs north to south down the middle of a forest. Seven clearings sit on
either side of it, each with its own look, joined by dirt paths that cut through impassable deep
forest. You wake in the western clearing with one shrine in sight; the other five are spread over the
map, two of them tucked away.

- **World size: 2048 x 1792 px** (today: 768 x 768 with a 262 px walkable radius).
- **Walkable ground is about 1.6M px², 7.4x the current clearing.** The seven regions alone are about
  6x; path corridors and the riverbank strip add the rest. The remainder is the Deepwood, which works
  like today's forest wall.
- **Against the view (384 x 216):** the map is 5.3 screens wide and 8.3 tall. A region is 1.5 to 2
  screens across, so you never see a whole one at once but you are never more than a screen from an
  edge, a path or a landmark.
- **Against walk speed (82 px/s):** measured on an 8 px walk grid, running without stopping:
  start to the nearest far shrine 8 s, to the farthest 19 s, corner to corner 25 to 27 s, the full
  six-shrine tour 4,780 px = 58 s. That is shorter than the 45-75 s single crossing asked for. The two
  targets conflict: a 45 s crossing needs a map about 3,700 px wide, roughly 20x the current
  clearing, where the ask was 4-6x and "doesn't have to be huge". I sized for area. With fights,
  wading and looking around a full tour will run several minutes. If it feels small in play,
  multiply every coordinate in the JSON by 1.3 (2662 x 2330); nothing in the design depends on the
  absolute size.

## 2. Map

One character is 32 x 64 px. North is up.

```
:::::::::::::::::::::::::::::: ~ :::::::::::::::::::::::::::::::
:::::::::::::::::::::::::::::: ~~ ::::::::::::::::::::::::::::::
::::::::::::::::::::::::::::::: = :::::::::::GGGGGGGG:::::::::::
::::::::PPPPPPPPPP::::::....::  ~ :::....GGGGGGGGGGGGGGG::::::::
:::::PPPPPPPPPPPPPPPP..:::::: ~~ ::::::GG..GGGGGGGGGGGGGGG::::::
::::PPPPPP2PPPPPPPP.PP::::::: ~~ ::::::GGGG..GGGGGGGGGGGGGG:::::
:::PPPPPPP..PPPPPPP.PPP::::::: ~~ ::::GGG.....GGG.GGGGGGGGG:::::
::::PPPPPPPP.PPPPP.............~=..... GGGGGGGGGG.GGGGGGGG::::::
::::PPPPPPPPP....PPPPP::::::::  ~~ ::::::GGGGGGGG..GGGGGG:::::::
::::::PPPPPPP.PPPPPP:::::::::::: ~ :::::::::GGGGGG.GGG::hhhh::::
::::::::::PPP..PP::::::::::::::: ~~ ::::::::::::::.:::::h5hh::::
::::::::::::::.::::::::::::::....=...:::::::::EEEE.EEE::::::::::
::::::::::::WW.WWWWWW: ...::::: ~ :::: ..:EEEEEEEE.EEEEEE:::::::
:::::::::WWWWWW.WW...WW::::::: ~ ::::::::EE..EEEEE.EEEEEEEE:::::
::::::::WWWWWWW.WWWWWWWW::::: ~~ :::::: ...........E4EEEEEE:::::
::::::::WWWWW1W.@.............=~....:::::EEEEEEEEE.EEEEEEEE:::::
:::::::::WWWWWW.WWWWWWWW:::::: ~~ ::::::::EEEEEEE.EEEEEEE:::::::
::::::::::WWWWW.WWWWWWW::::::: ~~ :::::::::::EEEE.EEEE::::::::::
:::::::::::::W..WWW::::::::::: ~~ ::::::::::::::. ::::::::::::::
::::::::::::::. :::::::::::::R~~~RR:::::::::::::.:::::::::::::::
:::::::::::::::.:::::::::::RR~~=~~RRR:::LLLLLLLL.LLLL:::::::::::
:::::::::::::CCC.CCCCCCCC:RR..~~~~..RRLLLLLLLLL.LLLLLLLL::::::::
:::::::::::CCCCCC.CCCCCCC..RRRR~~~RRR....LLLLLL.LLLLLLLLL:::::::
:::::::::::CCCCCCCC..CCCCCCRRRRR~~RRLLLLLLLLLLLLL.3LLLLLL:::::::
:::::::::::CCCCCCCCCCCCCCC:::::: ~~ ::LLLLLLLLLLLLLLLLLL::::::::
:::::::::::::CCCCCCCCCCC:::ccccc~~o6:::::LLLLLLLLLLLL:::::::::::
::::::::::::::::::::::::::::::::~~~~::::::::::::::::::::::::::::
:::::::::::::::::::::::::::::::::~~:::::::::::::::::::::::::::::
```

Legend: `P` Palewood, `W` Waking Glade, `C` Capring Dell, `R` Reedmere, `G` Gloamhollow,
`E` Elderstone Rise, `L` Larksward, `h` Owl's Hush (hidden), `c` Mooncove (hidden), `o` Thorn Eyot,
`~` the Runnel, `=` crossing, `.` path, `:` Deepwood (impassable), blank = walkable corridor or bank,
`@` start, `1` Rootbreaker, `2` Stagcrown, `3` Harefoot Greaves, `4` Cinderwake, `5` Owlwing Mantle,
`6` Moonthorn.

## 3. Regions

Every region uses the existing prop kit. What changes is the ground tone set, the tree mix, how the
trees are grouped, and the prop shade step (0 lit, 1-2 darker; the `shade` field already exists).
Full recipes with densities are in the JSON.

| Region | Where | Look | Ground | Trees and props |
|---|---|---|---|---|
| **Waking Glade** | west centre (520, 980), 520 x 440 | The clearing as it is today: open, sunlit, a few oaks for cover | greenD to yellow, 5 sun pools | mixed groves of 2-3, lone oaks, rocks, stumps, flower beds in the pools |
| **Palewood** | north-west (420, 440), 620 x 500 | Bright birch glade with long sightlines | one step lighter, cream and white petal flecks, 7 sun pools | birch stands of 4-7 with wide grass aisles, flower drifts, almost no bushes |
| **Gloamhollow** | north-east (1560, 390), 660 x 500 | Dark pine hollow, narrow winding aisles | teal and greenD, brown and rust needle litter, one moonlit opening | pine bands of 5-9 at shade 2, ferns and mushrooms everywhere, logs |
| **Elderstone Rise** | east centre (1590, 930), 600 x 430 | Mossy boulder field and ruins | green with grey flagstone patches (22%) | boulders in rows that read as fallen walls, rubble clumps, a few oaks, the stone ring |
| **Larksward** | south-east (1500, 1470), 680 x 400 | Wide sunlit meadow, nearly treeless | brightest: greenL and yellow, densest grass glyphs, flower flecks | tall-grass and flower drifts, 3-4 small copses at the rim, the lone Hare Oak |
| **Capring Dell** | south-west (600, 1500), 520 x 370 | Damp mushroom dell under old oaks | dim teal to green, loam patches, plum and pink spore flecks | oak clumps at shade 1, fairy rings of mushrooms, rotting logs and stumps, ferns |
| **Reedmere** | on the river, south (1020, 1390), 380 x 340 | Marsh where the river spreads out and goes shallow | mud flats, wadeable pools | no trees: dense reeds (tufts), drowned logs, a few rocks |
| *Owl's Hush* (hidden) | east edge (1850, 640), 132 x 112 | Moonlit lawn inside an unbroken ring of pines | pale grass, white and cyan flecks | pine ring wall, white flowers, fireflies |
| *Mooncove* (hidden) | south bank of the dell (955, 1640), 156 x 88 | Shaded strip of bank on a still pool | dark, cyan flecks | glowing mushrooms, ferns, the stepping stones |
| **The Deepwood** | everything else | Dark floor, trees shoulder to shoulder, impassable | teal and greenD as today's forest floor | today's wall recipe (oak 55 / pine 30 / birch 15, spacing 24), bushes and ferns at the edges |

Region borders are soft: assign each pixel to the region whose normalised ellipse distance is
smallest, add noise to the edge, and stipple the tone change across the last 12% so borders dither
instead of cutting.

## 4. The Runnel and its crossings

The river stays a function of y (`x = f(y)`, 25 control points in the JSON, each with a total
half-width and a deep half-width). That keeps `streamX(y)` / `streamHalf(y)`, `sideOf` and the enemy
crossing logic working with the same shape of code as today.

**Rules that stop the drowning**

1. **Shallows.** Every stretch has a wadeable margin on both sides (new ground kind `Shallow`:
   supported, 70% speed, splash rings). Only the middle is deep.
2. **Narrow channel.** Outside one pool the deep channel is never wider than 24 px. A standing hop
   covers about 38 px, so you can wade in and hop the river anywhere, with 14 px to spare.
3. **A dunk is not a death.** Falling in costs half a heart, can never kill, and puts you back on the
   last dry ground, stone or bridge you stood on, facing the water, with the usual 0.85 s of i-frames.
4. **Five crossings that need no hop at all**, plus the bank strip so you can walk the river to find
   them:

| Crossing | At | Type | Notes |
|---|---|---|---|
| Otter Stones | (1045, 190) | stepping stone | one stone in a 24 px channel: 5 px gaps, inside coyote time, run straight over |
| Broadford | (1031, 500) | wide ford | no deep water for 60 px of river; cairn on each bank |
| Fallen Pine | (1070, 740) | log bridge | 16 px deck |
| Oldplank Bridge | (990, 980) | plank bridge | main road, 24 px deck, soft rails so you cannot walk off the side |
| Reedmere Shallows | (1012, 1342) | marsh ford | no deep water for 115 px of river |

The one exception is **Moonmere**, a pool at the south end (y 1600-1700) that is deep bank to bank.
It exists for the hidden shrine and you cannot stumble into it: the banks there are Deepwood.

## 5. Paths

Nine dirt paths (polylines in the JSON) with a walkable corridor of 20-24 px either side through the
Deepwood. They form two loops, north and south, that share the Glade Road.

- **Glade Road**: spawn, east over Oldplank Bridge, to the Cold Hearth.
- **Palewood Trail**: spawn north to Crown Knoll. **Dell Track**: spawn south to the Grand Ring.
- **Ford Road**: Palewood, Broadford, the Lantern Pine. **Otter Trail**: the northern way round over Otter Stones.
- **Pine Log Path**: Waking Glade north-east over the Fallen Pine into Elderstone.
- **Ridge Path**: Lantern Pine south to the Cold Hearth. **Meadow Lane**: Cold Hearth south to Larksward.
- **Marsh Causeway**: Grand Ring, Reedmere Shallows, the Hare Oak.

## 6. Landmarks

The Wakestone (boulder by the spawn), Three Sisters (three birches on the trail, "Palewood ahead"),
Crown Knoll, Broadford Cairns, the Lantern Pine (lone pine in a moonlit opening, hub of Gloamhollow),
the Cold Hearth (ring of eight boulders with one missing on the west), the Hare Oak (the only tree
in the middle of the meadow), the Grand Ring (24 mushrooms, r = 40), Oldplank Bridge, Heron Log.
All are built from existing props; positions and builds are in the JSON.

## 7. Shrines

| # | Legendary | Where | Finding it |
|---|---|---|---|
| 1 | Rootbreaker | Waking Glade (440, 965) | 80 px west of the spawn, on the first screen |
| 2 | Stagcrown | Palewood, Crown Knoll (330, 380) | end of the Palewood Trail, ringed with flowers |
| 3 | Harefoot Greaves | Larksward (1620, 1500) | under the Hare Oak, visible from far off |
| 4 | Cinderwake | Elderstone, the Cold Hearth (1680, 900) | **guarded**: 4 goblins camp in the ring, a wolf joins; the shrine is sealed until they are dead |
| 5 | Owlwing Mantle | **hidden**: Owl's Hush (1850, 640) | fireflies drift off the Ridge Path to a gap in the pine ring at Gloamhollow's south-east rim |
| 6 | Moonthorn | **hidden**: Thorn Eyot (1122, 1650) | a mushroom trail leads from the Grand Ring to a one-bush gap in a hedge, then two stones out to the island |

**Owl's Hush.** The ring is Deepwood (impassable) with pines planted along it. The gap is a 14 px
connector where two pines stand a little further apart with a bush half across it. Five firefly
spots lead there from the path. No enemies inside.

**Thorn Eyot.** The hop puzzle: shore to stone 10 px, stone to stone 15 px, stone to island 26 px.
All three are inside one plain hop (38 px), and the first is nearly inside coyote time. A miss costs
half a heart and puts you back on the last stone. With Harefoot Greaves the air hop also lets you
skip the cove and jump in from the shallows north of the pool (about 55 px). The shrine's light shaft
is visible across the water from the south end of Reedmere, which is the tease that it exists.

Hidden shrines must not get the screen-edge chevron until you have been within 110 px of them.

## 8. Enemies

Waves go away. Each region keeps a small standing population from its own table: spawn off screen
(150 px or more from the hero), cap alive per region, respawn on a timer, leash 260 px from the spawn
point, despawn past 500 px.

| Region | Types | Max alive | Notes |
|---|---|---|---|
| Waking Glade | slime | 2 | nothing until the first shrine is claimed; never within 170 px of the spawn |
| Palewood | slime 70 / goblin 30 | 3 | |
| Capring Dell | slime | 4 | groups of 2-4 |
| Reedmere | slime 80 / wolf 20 | 3 | |
| Gloamhollow | wolf 70 / goblin 30 | 4 | wolves in packs of 2-3 |
| Elderstone Rise | goblin 80 / wolf 20 | 4 | ambient spawns stay out of the Cold Hearth |
| Larksward | wolf 40 / slime 30 / goblin 30 | 3 | sparse, big open fights |
| Owl's Hush, Mooncove | none | 0 | quiet |

Difficulty rises with distance from the spawn: slimes west, goblins and wolves east.

## 9. Finding your way

- **Compass**: a small rose in the top-right that counter-rotates with the 45° camera steps. Needed,
  because the camera turns and the map is now big enough to get turned around in.
- **Region toast**: the region name in the existing banner font when you cross a border.
- **Shrine chevrons**: keep them, for non-hidden shrines within 520 px only.
- **Optional minimap**: 64 x 56 px, one pixel per 32 world px, baked from region ids, river in sky
  blue, regions coloured once visited.

## 10. Implementation notes

Checked against the current code.

- **Ground pass is fine.** `groundPass` loops over screen pixels and samples the world arrays, so its
  cost does not grow with the map.
- **World generation is the cost.** `genGround` runs fbm, several noise calls and a path-distance
  loop per world pixel: 3.67M pixels, 6.2x today, with 9 paths instead of 1. Compute region id and
  path distance on a coarse grid (8 px) and interpolate, and skip the grass work for Deepwood pixels.
  Memory is fine: four `Uint8Array`s, 14.7 MB.
- **`WORLD` is used as both width and height** in `world.ts` and `renderer.ts` (`yi * WORLD + xi`).
  Split into width and height.
- **The arena clamp goes.** `collide` clamps to `ARENA_R`; replace with a walk mask (region, path
  corridor, connector, bank strip) and slide along it. Trees alone do not block: at spacing 24 with
  r = 6 trunks the hero (r = 4) walks between them, so the pine ring and the hedge only work if the
  mask does the blocking.
- **Per-frame loops over all props and solids.** The renderer distance-culls by looping every prop;
  `collide` loops every solid for every actor; `game.ts:213` filters all props for leaf fx. Expect
  about 2,000 region props plus up to 4,800 Deepwood trees. Bucket props and solids into a 128 px
  grid. Only plant Deepwood trees within 230 px of walkable ground; the rest can never be on screen.
- **Prop baking is unaffected**: sprites are cached per type, variant, angle bucket and sway frame,
  not per instance, and no new models are needed.
- **`genProps` `free()` is O(n²)**; use the same grid.
- **Shrines**: `legend.ts` `SHRINE_SPOTS` plus the spiral nudge assume `ARENA_R`. Take positions from
  the JSON and keep the nudge to a few px, or the island shrine (22 px island) will be moved off it.
  The JSON order differs from `ITEMS`; match by `legendary` id.
- **Half-heart dunk**: hp is whole hearts (5) and `hero.ts` takes 1 per fall and can kill. Either
  store hp in half hearts or allow 0.5 and draw a half-heart; clamp so a dunk never reaches 0.
- **Water checks**: `isWater` is used by `supported`, the safe-spot bookkeeping, Comet Lunge's stop,
  `enemies.ts blockedFor` and `enemyAnim.ts`. All of these should mean deep water. The safe spot
  should be dry ground, stone or bridge only.
- **Enemies**: `CROSSINGS` in `enemies.ts` is a list of y values and still fits; fill it from the
  JSON. `spawnWave` uses `ARENA_R` and the hero's start is `CX - 30, CY + 34`.
- **Bridges**: draw decks into the ground map as a supported ground kind; no new model. A `log` prop
  at each end of the Fallen Pine is enough.
