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
