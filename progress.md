# Stackblade progress

## Done
- Palette-indexed software renderer (Endesga 32), adaptive ~384x216 buffer with integer upscale.
- Voxel builder + generators (oak, pine, bush, rocks, stepping stones, tufts, flowers, mushrooms, log, hero, sword, slime, goblin, club, wolf).
- Stack rasterizer: inverse-mapped slices, symmetric centres, z-buffered sub-stacks, single outline, fake AO, normal-lit hue-shifted ramps.
- Props baked into 48 angle buckets x 4 sway frames with projected, dither-edged shadows; lazy + background bake queue.
- Ground pass: dithered grass, dirt path, stream with animated ripples, canopy shadows with sunflecks.
- Hero: run, 3-hit combo + grace window, dodge roll with i-frames, hop with coyote time, input buffer on all actions.
- Enemies: slime (hop), goblin (telegraphed club), wolf (circle + lunge). Waves, game over, restart.
- Feel: one feedback(tier,pos) with hit stop (real-time), impact frames (cap 3/s, reduce-flash tint), trauma shake, zoom punch, flash, knockback, numbers, particles.
- Feel Lab panel (Nuxt UI) with live toggles; window.advanceTime / window.render_game_to_text.
- Verification scripts: scripts/shot.mjs + scenarios (basic, combat, hop, perf), scripts/checksheet.mjs (/check page).

## Art-direction log
- R1: ground too noisy, water too bright, canopy too yellow, trunks black -> calmed grass bands, darker water, material bias.
- R2: impact frame noisy with every prop white -> actors/effects only as white silhouettes. Stones too close (coyote walked gaps) -> widened fords, 2 stones.
- R3: mushrooms read as red enemies -> brown caps; goblin too dark -> brighter cloth/skin; sword rest pose sticking out -> held low behind; world-space dither on water aliased under rotation -> screen-space Bayer.

## Verified (scripts/scenarios)
- combat/showcase: hits fire hit stop (50/120 ms), impact frames (capped 3/s), kills, no console errors.
- hop: 2 coyote hops across the ford, no splash; camera Q/E rotation eased, props re-bucketed.
- feel: coyote 100 ms late hop succeeds, coyote 0 falls; hit stop off fires 0 stops; game over + R restart.
- perf: ~1 ms/frame sim+render in headless Chromium after bakes.

## Next
- Hero reads small at 3x; consider a brighter rim or larger model.
- Deep-water dither band shimmers; grass light patches still slightly blotchy.
- Enemies only cross the stream at the fords (crude nav).

## Visual gauntlet (scores: readability / palette / shading / environment / animation / screenshot)
Captures in `verification/gauntlet/rNN_*` (scene, telegraph, combat, rot45, rot135, check; `*_native.png` are 1:1 buffer dumps) via `ROUND=rNN node scripts/shot.mjs verification/gauntlet gauntlet`.
- R0 baseline: 5 / 6 / 6 / 5 / 6 / 5. Hero ~28px blob; camo grass; striped water; turnip slimes; goblin unreadable.
- R1: 6 / 6 / 6 / 5 / 6 / 6. Grass rebuilt as calm flat tones with narrow dither seams + 16-bit blade glyphs + soft sun pools; sunflecks only in core canopy shadow; water depth bands with 1px world-anchored seams, west-bank shade, flow glints; hero rebuilt chibi 18x18x29 (pauldrons, headband tails, fringe) + 3px sword with white ridge.
- R2: 7 / 7 / 6 / 5 / 6 / 6. Enemies rebuilt: blue jelly slime (squat dome, specular, big eyes, faces the hero), goblin (big head, swept ears, glowing eyes, plum hood, fanged grin, studded club gripped in the right hand that turns with the body), wolf (dark slate, cream ruff/muzzle, amber eyes, tall ears). "!" glyphs replaced by ground telegraphs (goblin swing wedge, wolf lunge lane, slime landing ring) that fill with windup progress + gold silhouette pulse late in the windup.
- R3: 7 / 7 / 7 / 7 / 6 / 7. Forest variety: layered drooping-skirt pines with lighter rims, new birch (pale lenticel trunk, airy yellow-green crown), 9 mixed groves (2-3 trees + bush/fern understory) in the clearing, tufts in clumps instead of confetti, flower beds in the sun pools; quantised warm light shafts from the NW in post (3 dithered levels, world-locked drift). ~1.3 ms/frame (was ~1.0).
- R4: 8 / 7 / 7 / 7 / 7 / 7. Roll no longer spins: tucked body hops low with two dithered cool afterimages trailing the dash; resting sword grip pinned to the right glove (arm-extended orbit only while attacking); deep water is moving dark troughs that widen toward the channel centre + rim foam flicker instead of a static navy band; drifting pollen/firefly motes (render-side, no sim RNG).
- R5: 8 / 8 / 8 / 8 / 7 / 8. Deep forest sinks into shade with distance past the clearing edge (in-family SHADE ramp, greens never go orange) so the wall has depth instead of a uniform broccoli field; palette regraded (8-14% desaturation on acid greens/yellow/cyan, cool shadows, warm lights); light shafts now multiplicative (no muddy wash on dark canopy); fewer yellow canopy tops; actors get a sky rim light on their top silhouette edge.
- R6: 8 / 8 / 8 / 8 / 8 / 8. Render-only life: slime idle jiggle, hero idle breath, 1px footfall bob on hero/goblin/wolf runs. feel.mjs coyote trials now start from a fixed dry bank spot with waves paused (the walk back off a mid-stream stone with coyote=0 was drowning the hero before the trial began).
- Regression after R6: feel (coyote 100 -> hop, coyote 0 -> fall, hit stop off -> 0 stops, game over + R restart), hop (2 coyote hops, rotation), combat (14 stops, 4 impact frames, 4 kills) all pass, no console errors; perf ~1.37 ms/frame headless (was ~0.96 before the gauntlet).
- Still weak: deep-water troughs read a little like dark dashes; wolves seen end-on look like upright columns; hero roll tuck is subtle (afterimages carry it); grass field between groves is plain.

## Hero rig + SNES-grade animation pass (2026-12-03)
Spec: `docs/animation_spec.md`. Bench: `/anim` (contact sheets + live stepped preview, angle slider, turntable). Sheets: `node scripts/anim.mjs verification/anim/sheets all 0,45,135 3`; in-game: `node scripts/shot.mjs verification/anim anim`.

Decisions
- **Unit = pose.** `rig.ts`: parts are voxel volumes authored in one rest space with pivots; a pose is per-joint `[rx,ry,rz,tx,ty,tz,sx,sy,sz]`; all parts are inverse-mapped into ONE combined volume (never interleaved slices), ground-snapped to the lowest grounded voxel, cropped, lit, stacked. Cloth/weapon parts are `float` (they clip at the ground instead of defining it).
- **Stepped cadence.** Clips are lists of held frames in 60 Hz ticks (idle 14, run 5 = 12 fps, attacks 2-6, roll 4). No per-tick tweening. Frame choice is a pure function of sim state on the game clock (`heroAnim`), so hit stop freezes it (verified: stateT advances 0 during a stop).
- **Secondary motion** is baked per clip: cape1/tailA trail 1 frame, cape2/tailB 2 frames (`lag` in the rig def), so poses stay cacheable.
- **Smear is voxels**: flagged frames sweep the blade between two frames' poses and fill a white/cyan/sky sheet into the pose (dithered tail, `fade` afterglow). The old screen-space smear arc is gone; the Feel Lab smear toggle picks the no-smear variant of the same frame.
- **Caches**: sprites keyed (frame, smear variant, 48 angle buckets, 8 light octants), LRU 2400; models LRU 24 (rebuilt in ~ms on a miss); pose-accurate projected shadows cached the same way. Idle-time prewarm of every frame for the current (bucket, octant), 2.5 ms/frame budget.
- **Hero**: 18 parts, ~28x28 footprint, 57 slices to the hair tips (~62 px on the buffer). New hue-shifted `h*` ramps whose darkest step is a readable shadow colour, because everything facing the camera is in shade (sun is NW).
- **Zoom**: buffer target 288x162 (was 384x216); ground anchor moved to 62% of the height so the taller hero clears the HUD/banner.
- **WORLD_SCALE = 1.5 (stopgap, renderer.ts)**: at native size the new hero stood taller than the oaks. Trees, bushes, rocks, logs, mushrooms and the three enemies are nearest-resampled 1.5x (`scaleModel`); stones and ground cover stay native. Positions, collision radii and telegraphs are untouched, so the forest is denser and enemies overlap their hit radii a little. Replace with real higher-res models in the enemy/environment pass (set to 1 to see native).
- X-ray through tall props is now per-pixel (only where an actor is behind), not a box around the hero.
- Gameplay touched: timings unchanged. Swing arcs re-pointed to match the clips (1: right→left, 2: left→right, 3: overhead chop, arc narrowed from ±2.7 to ±1.2 rad), reach 26/26/30 → 30/30/36 to match the longer blade. `h.walk` now counts run frames (12/s), footfall dust on contact frames. New `hc.landT` drives the land squash; `hc.smear` removed.
- Squash toggle: hero squash/stretch now lives in poses (hop crouch, launch stretch, land squash); with the toggle off the crouch and land frames are skipped.

Frame budget: idle 4, run 8, slash 5, backhand 5, overhead 7, roll 6, hop 4 (+land 2), hurt 2, death 6, sink 2 = 51 gameplay poses; charge set (clips only, not wired): charge 4 (loop), chargeTier 3, chargeL1 6, chargeL2 7, chargeL3 8.

Critique rounds
- R1: model too dark (camera-facing surfaces are all in shade) → ramps rebuilt; face lost under the fringe → band raised, jaw widened; baldric read as noise → removed; band tails were white tentacles → shorter, salmon.
- R2: cape flipped up as a stiff board in fall/land/chop/roll → angle caps + counter-curl on cape2; recoil showed a bald face from above → less head-back; roll was a handstand → tighter tuck, cloth pinned; cape striping → single material, flat ramp.
- R3: run cape was a rigid flag → hem and tails whip on the down/up beats; blob shadow → projected pose shadow; in-game x-ray box → per-pixel.

Regression: feel (coyote 100 → hop, 0 → fall, hit stop off → 0 stops, game over + R), hop (2 coyote hops, rotation), combat (17 stops, 6 impact frames, 6 kills), no console errors, typecheck clean. Perf ~1.2 ms/frame headless (was ~1.37).

Still weak
- World scale is a resample, not art: props/enemies are blockier than the hero; forest is crowded at this zoom.
- Run→idle and attack→idle snap (no settle frame); facing changes snap.
- Roll frame 2 (inverted) still reads a little tall because of the big head; cape is two rigid boards, so extreme poses look stiff.
- Two-handed grips are approximate (left hand floats near the hilt). No blink / look-around idle variants.
- Light on the hero is quantised to 8 camera octants, so it pops once mid camera turn.

## Charge move + legendary weapons, gear, shrines (2026-12-03)
Spec: `docs/legendary_gear_spec.md`. Captures: `verification/gear/` (regenerate with `scripts/gear_captures.sh`).

Built
- **Charge**: hold attack past the swing (a press always swings first, so taps and mashing are unchanged; the wind-up pose starts after 0.28 s held). Tiers L1 0.6 s / L2 1.4 s / L3 2.5 s (Feel Lab "Charge time" scales it, "Charge attack" toggles it). Movement at 34% while winding up, a hit or a roll cancels. Releases: L1 heavy cut (3 dmg), L2 spin (4) + shockwave ring (2), L3 per-weapon finisher (8-10) with a 230 ms hit stop, scripted impact frame, pillar, three rings, crater, debris. Aura: ground meter ring that fills toward the next tier, spiralling motes, rising streaks drawn behind and in front of the hero, blade glow + halo, cracks, tier-up snap (`chargeTier`) + flash, at L3 a rune circle, light column, world dim, 0.8x time and a trauma floor.
- **Weapons** (keys 1-4): Wayfarer's Blade (starter, L3 Skyfall), **Rootbreaker** greatsword (slow wide arcs, 2/2/4 dmg, 95-150 ms stops, finisher erupts roots, L3 Rootquake: a spine of root stacks tears forward), **Moonthorn** spirit spear (twin jabs x2, piercing lunge, L3 Comet Lunge: dash through a line then moonfall beams along the path; stops at the water's edge), **Cinderwake** ember blade (finisher throws a flame wave, L3 Sundering Tide: a wall of flame rolls out). Own smear sheets, spark colours, clip cadence (spear has its own clips).
- **Gear** (keys 5-7 toggle): **Stagcrown** (antlers + gold circlet; charge 2x faster), **Owlwing Mantle** (white feather cape + shoulders; roll is a glide: 1.35x distance, i-frames throughout, 2 dmg to what it passes), **Harefoot Greaves** (gold greaves with fins; one air hop, composes with coyote hops).
- **Shrines**: six pedestals (`legend.ts` SHRINE_SPOTS, nudged at runtime to clear grass away from solids), light shaft, spinning item stack, ground sigil, screen-edge chevrons + HUD pips. Walk in to claim. `G` grants everything (demo key); panel has Grant all / Reset.
- **Claim sequence** (2.3 s, real time; attack/dodge skips after the first): time to 3%, push-in, world dims, item flies to the raised hand, impact frame, cut to the wide shot with the title card, sigil + light column, bottom-to-top assemble (new loadout below a rising scan line), blade to the sky.
- **Architecture**: one RigBank per loadout (weapon | gear mask << 2), max 5 warm; gear wraps the base part builders (`heroGear.ts`); materials 64-97 (`gearMats.ts`); system in `legend.ts`; all drawing in `fx/gearFx.ts` through a small FxApi the renderer hands out.

Critique rounds
- R1: aura was 1 px dotted rings and unreadable; dim invisible -> 2 px meter ring, ground glow, streaks split behind/in front, stronger dim. Ding recoloured the ink eyes -> glow only silhouette edges. HUD zoomed with the push-in -> HUD composited separately at 1:1. Hold beat was empty -> sigil, column and rolling rings on real time.
- R2: Rootbreaker read as a breadstick -> dark bark flats, resin edge, wider leaf swell; Cinderwake's checkered edge was noise -> clean edge + red seam; fire wave lost among its own rings -> two ranks of taller flame with a white heart; comet lunge could dive into the stream -> stops at the bank; glide afterimages now pale.
- R3: shrines sat under canopies -> clearance 36 px from solids; captures regenerated in the forest and on a cleared stage.

Verified: typecheck clean; feel / hop / combat scenarios pass, no console errors; `gearplay` scenario (no air hop without greaves, L3 at 2.4 s / 1.18 s with the crown, glide damage, charge toggle, mash never releases, keys 1-4). Perf at the new 352x197 buffer: ~2.5 ms/frame plain, ~2.6 with all gear (headless, includes a live wave); the old ~1.2 figure was at 264x148.

Still weak
- Weapons reuse the sword poses (two-handed grips approximate; the spear rests like a sword). Thrust smears read as short arcs.
- Greave fins and the gold circlet are small at gameplay scale; weapon icons in the panel are thin.
- Scripted scenarios can wander into a shrine (a 2.3 s claim mid-test).
- Not reviewed frame by frame: reduce-flashing variants, claim skip, dying mid-claim. No audio.

## Enemy rigs + native-scale environment pass (2026-12-03)
Bench: `/anim?who=slime|goblin|wolf` (same contact sheets + live preview as the hero). Sheets: `PORT=3191 scripts/review.sh goblin idle,attack 0,45,180 3 out.png`; in-game: `ROUND=rN PORT=3191 node scripts/shot.mjs verification/enemies enemies`. All scripts take `PORT` / `BASE_URL` now (default 3190).

Decisions
- **Enemies are rigs** (`slimeRig.ts`, `goblinRig.ts`, `wolfRig.ts`), one `RigBank` each in `enemyAnim.ts` (model LRU 8, sprite LRU 1400). `enemyAnim(actor)` is a pure function of sim state on the game clock, like `heroAnim`; idle phase is offset per actor id so packs never move in unison. `rig.ts` is untouched: the club's dust-coloured smear is a material remap in an `EnemyBank` subclass.
- **Materials** for enemies and props live in `enemyMats.ts` at ids 128+ (written straight into `MATERIALS`), so `palette.ts` is untouched and ids cannot collide with the gear pass.
- **Slime** has no skeleton: every clip is scale on the body joint (wide = short), a two-segment cowlick that lags 1-2 frames, face swaps (five face parts, unused ones scaled to zero) and five droplets that only exist in splat/burst frames.
- **Goblin** attack is ONE clip indexed by state (windup 0-27, swing 27-38, recover 38-71 ticks) so the smear can sweep from the windup peak into the swing. AI timings unchanged.
- **Wolf** end-on fix is design, not tech: wide face mask with flared cream cheek ruffs, tall ears, shoulders wider than the waist, legs set outside the barrel, tail carried to one side. Ground point sits at the shoulders (not mid-body) so the snout is where the lunge hit lands.
- **Deaths**: the sim still drops a killed enemy after 0.06 s (waves, separation and kill counts unchanged); `game.corpses` keeps the body for the death clip (render + knockback slide only), then it flickers out.
- Enemy shadows are pose-accurate projections like the hero's (blob shadows removed). Spawn is a clip (pop / well up / howl) instead of the slice bloom.
- **Props at native scale** (`props/trees.ts`, `props/ground.ts`, registered in `props/index.ts`): oak 60x60x90, birch 46x46x84, pine 46x46x98 with grooved trunks, limbs and clumped crowns that start above head height; faceted mossy boulders; ringed hollow log; new `stump` and `fern` props. `WORLD_SCALE` is 1 and `big()` is gone.
- **Clearing thinned**: forest wall spacing 17 → 24, inner oaks 6 → 4, groves 9 → 6 and spread wider, inner bushes 14 → 8, 60 px kept clear round the spawn. Collision radii follow the art (tree 6, bush 8, rock 8, boulder 14, stump 7).
- **X-ray**: every tall prop now lets any actor behind it show through (3 of 4 pixels, was the hero only at 1 of 2), and a prop standing over the hero also dithers away in a window around him.

Frame budget
- Slime: idle 8, crouch 3, leap 4 (picked by vz), land 4, hurt 2, death 6, spawn 5 = 32.
- Goblin: idle 4, walk 8, attack 11 (windup 4 / swing 3 / recover 4), hurt 2, death 6, spawn 4 = 35.
- Wolf: idle 4, run 6, crouch 3, lunge 3, rest 3, hurt 2, death 5, spawn 4 = 30.

Critique rounds (sheets in `verification/enemies/r1..r3`)
- R1: slime cowlick stretched into a needle in puddle frames (inverse scale unclamped) → clamped + hidden under 0.3; highlight/bubble speckle read as noise → one fat highlight. Goblin's hood covered the whole face from the game camera and he read tall and thin → hood pushed back to the crown, head/torso widened, head tilted up, club recoloured pale so it separates from the body. Wolf end-on was a column with the tail as a horn → widened, bigger ears and cheeks, tail lowered and swung aside.
- R2: slime eyes too small → 4x6 with a catch-light; dark rim speckle → base ramp lifted. Goblin face was a flat orange blob → ink brow, socket shadow, toothed grin with two fangs. Club smear a third of the screen → swept from the club head only. Wolf crouch barely differed from standing → deep play-bow, tail straight up.
- R3: in-game fight, forest edge, ford, 45° rotation; x-ray window verified with the hero under the north and south-west rim.

Regression: feel (coyote 100 → hop, 0 → fall, hit stop off → 0 stops, game over + R), hop (2 coyote hops, rotation), combat (18 stops, 8 impact frames, 6 kills), no console errors, `nuxt typecheck` and `eslint .` clean (the two telegraph lint errors are fixed). Perf ~1.0 ms/frame headless (was ~1.2).

Still weak
- Fur and jelly shading is the stock normal-quantised ramp, so mid-tones are blotchy on the wolf.
- Goblin and wolf are as big as the hero at this zoom; six enemies crowd the 288x162 view.
- No mini-boss. Enemy facing snaps (no turn frames). The wolf's death reads a little like a pelt from above.
- The south-west rim is a solid wall of canopy when the hero stands right at the arena edge.
- (Merge) The old generators in `models.ts` (oak/pine/birch/bush/rock/log/mushrooms/slime/goblin/club/wolf) were deleted; only `steppingStone` and `grassTuft` remain.

## Open world: the Runnel Wood (2026-12-03)
Spec: `docs/world_layout.md` + `docs/world_layout.json`. Per-region work: `app/game/regions/README.md`. Teleport: the "Teleport to…" menu or `window.teleport(id)` (region id, legendary id, crossing id, `'start'`, `'x,y'`).

Decisions
- **World is 2048x1792 from the JSON** (`layout.ts`). `WORLD` / `CX` / `CY` / `ARENA_R` are gone; `WORLD_W` / `WORLD_H` / `START` replace them.
- **Generation is cheap because most of it is skipped**: region noise, path distance and river distance live on an 8 px grid; a cell with no region, path or river near it is filled as Deepwood with one hash per pixel. Path distance is taken per pixel only in cells near a path (a thin line is lost between grid nodes). 0.36 s total (ground 0.34, props 0.02), 3.9k props, 1.8k solids.
- **Walk mask = ground kind.** Deepwood is `Kind.Floor` (blocked); `collide` projects to the nearest open point, so walls slide. Hidden connectors are walkable but painted as Deepwood floor, and the cell grid treats them as wood so trees close over them.
- **River** (`river.ts`): Hermite centre line, cosine widths, the old wobble faded out within about 60 px of every crossing, stone and the pool so authored gaps hold. `Kind.Water` is the deep channel only; `Kind.Shallow` is wadeable (70 %, splash rings). `isWater` means deep everywhere.
- **Dunk**: hp is stored in half hearts (10); a hit costs 2, a dunk 1 and never the last. 0.36 s sink, back on the last dry footing (ground, bank, deck, stone) facing the water, 0.3 s dithered fade-in, 0.85 s i-frames.
- **Hop changes (for the stone puzzle)**: with no input the hop bleeds its drift, so letting go drops you short; a landing within 5 px of a stone catches it. All stones are 1 px wider than drawn. Thorn Eyot is two standing hops and one running hop.
- **Bridges are sprite stacks** (`props/bridges.ts`): flat props drawn under every actor; standing on `Kind.Bridge` lifts the actor by the deck height. The plank bridge has rail strips (`Kind.Rail`, blocked) so you cannot walk off its sides; the log has none.
- **Deepwood trunks stand 18 px back** from walkable ground (`minDepth`), or trails and banks are roofed by canopy. Small hidden places also `reserve()` the ground south of them: a 98 px pine south of an 84 px lawn covers all of it from the default camera. Owl's Hush is pines round the north, a hedge across the south.
- **Regions** are one file each behind `RegionDef`; the engine iterates `regions/index.ts`. Geometry stays in the JSON.
- **Enemies**: `spawner.ts` keeps a per-region population for the region the hero is in (cap, respawn timer, one kind per group, spawn 215-340 px away, drop at 500 px). Residents notice at 170 px and give up 320 px from home. Enemies never enter the deep channel; they detour to a crossing within 230 px, else hold the bank. `game.spawnPack(types)` replaces `spawnWave` for tests.
- **Cold Hearth**: four goblins stand in the ring from 430 px out; stepping inside 95 px (or hitting one) wakes them, a wolf joins at 2 s, the shrine is sealed until they are dead; walking 640 px away resets it.
- **HUD** (`hud.ts`): compass rose, region toast (cyan with "A HIDDEN PLACE" the first time for hidden regions), 64x56 minimap (unvisited regions hatched, hidden ones invisible until found), kill counter. Chevrons only for discovered shrines within 520 px.

Critique rounds (captures in `verification/world/r2_*`)
- R0: paths drew as dashes (bilinear distance) -> per-pixel near paths. Canopy roofed every trail and both bridges -> 18 px setback. Owl's Hush lawn invisible under its own ring -> hedge on the south arc, no Deepwood trunks south of it. Larksward was a yellow/green checker -> yellow stipple at 10 / 25 %. Shallows were a uniform cyan screen-door -> cyan only at the rim.
- R1: Gloamhollow's shade-2 pines were black cut-outs -> clumps at shade 1. Mooncove's bank was under canopy -> trunks kept off its south side, floor a step lighter.

Verified: `nuxt typecheck` and `eslint .` clean. `feel`, `hop`, `combat`, `enemies`, `gearplay`, `charge` pass on the new map. New `world` scenario: 42 checks (every region and shrine teleport, all five crossings walked without a hop, dunk = half a heart and never lethal, Deepwood blocks, both hidden shrines reached through their gaps on foot, guard encounter, residents, no enemy in deep water). Perf headless at 352x197: 1.5 ms/frame in the glade, 2.3-2.7 on Deepwood trails and at the bridge, 3.6 in Gloamhollow with six enemies.

Still weak
- Waking Glade: fine but plain; nothing says "home" beyond the Wakestone.
- Palewood: stands are dense enough to hide the hero; no petals in the air, Crown Knoll's flower ring is hard to see.
- Gloamhollow: still the hardest place to read a fight; the Lantern Pine opening is not visibly moonlit; firefly trail is faint.
- Elderstone: flagstone patches are rectangles of brick; wall lines do not read as walls yet; the Hearth ring looks like more boulders.
- Larksward: flat and empty; the Hare Oak needs a rise or a ring of bare ground to be a landmark.
- Capring: the Grand Ring is crowded by scattered mushrooms; loam patches read as dirt spills; hedge is not distinct from Deepwood bushes.
- Reedmere: reeds are grass tufts, not reeds; mud and puddle edges are blobby; the water dominates.
- Owl's Hush: the south hedge is a compromise; no moonlight; tiny.
- Mooncove: mushrooms do not glow; the stones are small and dark on dark water.
- Deepwood / river: west banks sit under canopy; shallows vs deep reads by colour only; no sound.
- Engine: the minimap takes a sixth of the view; enemies do not path around the mask (they slide); the hop-length change alters hop feel everywhere; older scenarios (`anim`, `weapons`, `claim`, `showcase`, `gauntlet`, `edge`, `roll`, `basic`) were only mechanically patched, not rerun.

## Engine pass for the region polish (2026-12-03)
Hooks and props the six region polishers asked for, then wired into their files. Reference for all of it: `app/game/regions/README.md`. Captures: `verification/world/engine/e08_*` (full tour, close-ups, `enginecheck` outputs).

Built
- **Light pools** `c.light(x, y, { color, radius, intensity, ry, pulse, hz, flicker })`: additive RGB in the post pass, quantised to three world-anchored Bayer steps (so it stays pixel-crisp and does not swim when the camera moves). Actors and effects (layer 2) are never tinted and the two-tone impact frame drops the pools, so fights keep their colours. Pulse is a slow sine (hz capped at 1), flicker is smooth value noise at about 1.6 turns a second; reduce-flashing switches flicker off and halves the pulse. Placed: Gloamhollow moon pool (sky), Owl's Hush (sky + a pale heart), Mooncove caps (five small cyan pools), Cold Hearth (amber, wavering), Grand Ring (faint yellow), the Waking Glade fire pit (amber).
- **Fireflies** take `colors` (per firefly), `size`, `height`, `spread`. Gloamhollow strings ground-hugging size-2 drifts every 16 px between the Owl's Hush hint points.
- **Props** (`props/dressing.ts`, materials at `EM` 214+): `reed` (3), `lily` (3, flat), `hedge` (4 run directions, `hedgeVariant`), `pillar` (2 standing stones + a broken squared pillar), `column`, `rubble` (2), `firepit`, `bedroll` (flat), `flowerW` (2). `PROP_INFO` now carries `tall` (x-ray) and `flat`; the renderer's hard-coded tall list is gone.
- **Stepping stones**: same 14x14 footprint and positions; dark flanks, pale flat top, one moss pad, plus a ring of broken water painted into the depth map round every stone (looks only: `kind` untouched, so hop distances and the Thorn Eyot route are identical).
- **Water**: shallows are sky with cyan streaks that ride the ripple tile, thick at the bank and thinning toward the drop-off (no Bayer screen-door); a foam lip on the shallow side of the drop-off and a navy shelf on the deep side (`DEPTH_LIP` / `DEPTH_SHELF` codes in the depth map, only where a real channel exists); the core goes navy sooner. Canopy shadow on water is a half-tone single step and is skipped where the west-bank lip already shades it, so shaded shallows no longer read as deep. Puddle rims: some wadeable pixels still show wet ground (`DEPTH_WET`) and the ground beside them is damp, both through a clumpy grain. The walk mask is unchanged.
- **Ambient air** `RegionDef.ambient`: petals (Palewood), moths (Owl's Hush), pollen (Larksward). Stateless like the motes, capped at 48 per kind, drawn only over the region's own ground.
- **`c.paintSoft` / `c.noise` / `c.grain`**: noise-warped ellipse with a grain-dithered rim. Larksward's grass blotches use it.
- **Minimap** 64x56 -> 48x42 and **M** hides it (compass and kill count stay). **Capring hedge**: Deepwood trunks reserved 70 px off its far side so no crown roofs it.

Region wiring notes
- Capring's hedge keeps the same posts (14 px apart, r 8) and the same one-post gap; only the prop changed.
- The Cold Hearth ring is `pillar` (r 6, was `rockB` r 14); wall posts are broken pillars, wall gaps spill `rubble`, five fallen columns sit in the courts.
- Reedmere beds are one reed to two tufts with no stacking. First try (every member a reed) turned the marsh into a brown wall that hid the pools; reeds also x-ray now.
- Where a region was only added to, the new props pass `variant` + `phase` so they take no dice and the tuned layout stays put (Waking Glade burns the six dice its old stone ring threw). Elderstone's and Reedmere's scatter did reshuffle.

Critique rounds
- R1 (e01-e04): shallows at a 50 % Bayer checker were the old screen-door again -> ripple streaks. The foam lip drew a line down the middle of the Reedmere ford where there is no channel -> only where the deep is over 4 px wide. Stone tops at pure white read as eggs on the banks -> grey1/cream. Reed beds a solid orange-brown carpet -> darker heads, fewer of them, 1:2 with tufts. Fire pit buried under a flower clump and hidden by its own tall stones -> reserve, lower stones, paler ash. Bedroll under a stump -> moved south of the fire.
- R2 (e05-e08): hedge half under two Deepwood oaks 55 px behind it -> wider reserve. Hedge top a flat lime slab -> leaf-toned top. Ember flicker stepped 10 % per 50 ms -> slowed (6 %). Columns placed (none were), firefly trail thickened.

Verified
- `world`: all checks passed (five crossings without a hop, Thorn Eyot route, Owl's Hush gap, Cold Hearth), console empty. `feel`, `hop`, `combat`, `gearplay`, `charge` run clean. New `enginecheck` scenario: lights present, embers waver but never step more than 8 % in 50 ms, reduce-flashing steadies them, M toggles the map.
- `nuxt typecheck` and `eslint .` clean.
- Perf headless, same machine, before -> after: busy Gloamhollow + 6 enemies 3.61 -> 3.71 ms/frame (run-to-run noise is about 0.1), Gloamhollow idle 2.21 -> 2.35, glade 1.59 -> 1.63. World gen 453 -> 431 ms (7.9k -> 7.3k props).

Still weak
- Light pools tint props but not actors, so a hero standing in the moon pool is a touch cut-out; a one-step rim tint on actors would fix it.
- Petals and pollen are single pixels: fine in motion, invisible in a still. Moths have no home (they wander the whole lawn).
- The foam lip and shelf are constant-width lines; on the long straight reaches they read a little drawn-on.
- Hedge segments are baked for four directions only; a curved hedge (Owl's Hush south arc is still bushes) would need eight.
- `column` only lies east-west and its collision is one r 7 circle, so its ends can be walked through.
- Larksward's base turf still has the Bayer yellow stipple (ground painter, not the blotches).
- The clearing behind the Capring hedge makes the Mooncove gap easier to spot than before.
