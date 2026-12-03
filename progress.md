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
