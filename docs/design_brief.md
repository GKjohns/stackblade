# Stackblade — design brief

A sprite-stacked, top-down forest action RPG (16-bit JRPG mood, original art) for exploring game feel: **coyote time, hit stop, impact frames**.

References vendored in `docs/reference/` (read before building):
- `skills_sprite-stacking_SKILL.md` — danielwh2/sprite-stacking (MIT). Primary technique source.
- `skills_disciplines_game-feel_SKILL.md` + `..._feedback-recipes.md` — gamedev-skills game-feel.
- `skills_genres_platformer_references_feel-tuning.md` — coyote time / buffer numbers.

## Renderer
Canvas 2D. Draw to a low-res buffer (~384x216), upscale by integer with `imageSmoothingEnabled=false` + `image-rendering: pixelated`. Respect devicePixelRatio.

## Sprite stacking rules
- Models are voxel volumes (`Uint8Array[w*h*n]` palette indices) generated in code — no art files.
- spacing 1.0 px/slice, squash 0.75. Rotate around `(w-1)*0.5`, `Math.round` sampling.
- Outline the finished stack once (1 px dark), never per slice. Y-sort whole stacks by ground point; never interleave slices.
- Bake static props into 32–64 angle buckets at load (already outlined). Actors render live. Cull off-screen.
- Motion in floats, snap once at the final blit. Facing from a stored heading.
- Darken lower slices ~20% (fake AO). 3–4 tone hue-shifted ramps. One locked 16–32 color palette (e.g. Endesga 32).
- Sway: per-slice offset `sin(t*f - z*wave + phase) * amp * (z/(n-1))^2` for grass/canopy.
- Thin parts ≥ 2 px wide. Sword = sub-stack hinged at the hand, swung through an arc.
- Squash/stretch: scale slice spacing 0.7–1.3, footprint by inverse.
- Camera rotation (signature): Q/E rotate 45° eased ~250 ms (ease-in-out sine); re-sort every frame.
- Props: trees (trunk + noisy canopy), rocks, bushes, grass tufts, stream/water. Actors: hero w/ sword, slime, goblin, wolf.

## Game feel (60 fps; route everything through one `feedback(tier, pos)`)
Juice never changes the simulation. Two clocks: `gameDt` (scaled) and `realDt`.

| Tier | Hit stop | Trauma | Particles | Extra |
|---|---|---|---|---|
| small | 0 | 0.1–0.2 | 0–4 | — |
| medium (hit) | 40–60 ms | 0.3–0.5 | 6–12 | white flash |
| large (crit/kill) | 100–150 ms | 0.7–1.0 | 20–40 | flash + zoom punch + **impact frame** |

- Hit stop < 150 ms; newest stop wins; skip on hits during an active stop.
- **Impact frame**: 1–3 frames during hit stop drawing the world as two-tone silhouette (black bg, white stacks, or inverted), then target flashed white. Cap 3/sec; "reduce flashing" toggle swaps to a tint.
- Shake: Eiserloh trauma, shake = trauma², decay 1.0–1.5/s, max offset ~8x6 px, roll ≤ 0.08 rad, noise/summed sines, camera only. Slider.
- Input buffer 150 ms (game time). Coyote time 100 ms: hop over streams/gaps after leaving the bank; combo grace window 100–150 ms.
- Knockback 120–200 px/s along hit normal, ×0.85/frame decay; enemy stun 150–250 ms.
- Player i-frames 600–1000 ms (opacity blink ~10 Hz). Dodge roll ~400 ms, i-frames first 200–250 ms.
- Sword smear 2–3 frames. Squash pop (1.3,0.7)→1 over 180 ms ease-out-back.
- Debug panel toggles each feel feature on/off live, so the difference can be felt side by side.

## Agent workflow (develop-web-game)
- Expose `window.advanceTime(ms)` and `window.render_game_to_text()` (JSON state).
- Smallest change → Playwright with scripted input → screenshot + text state → inspect → fix. Screenshots are truth; fix the first console error first.
- Before integrating a new stack, render a check sheet (8-angle sweep, 1:1 tiles). Keep `progress.md`.
