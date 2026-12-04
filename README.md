# Stackblade

A top-down forest action RPG for the browser, drawn entirely by sprite stacking, built as a lab for game feel: hit stop, impact frames, coyote time, input buffering and screen shake.

![The hero at the Old Plank bridge over the Runnel](docs/screenshots/hero_old_plank_bridge.png)

## What's in it

- **No image assets.** Every tree, rock, bridge, enemy and the hero is a voxel volume generated in code, sliced and stacked into a low-res palette-indexed buffer (about 384×216, Endesga 32), then upscaled by an integer factor. Q/E rotates the camera 45° and the whole world re-stacks.
- **A rigged hero with SNES-style animation.** 18 voxel parts posed per joint, held frames at 8 to 15 fps instead of tweening, cape and hair that lag a frame or two behind, and blade smears built from voxels. The `/anim` bench shows every clip as a contact sheet and a live stepped preview.
- **Three enemy rigs**: a jelly slime (all squash and stretch), a goblin with a telegraphed club swing, and a wolf that circles and lunges. Each has idle, move, attack, hurt, death and spawn clips.
- **Combat tuned for feel.** A 3-hit combo with a grace window, a dodge roll with i-frames, and a hop with coyote time. Hold attack to charge: L1 heavy cut, L2 spin with a shockwave, L3 a finisher unique to each weapon.
- **Four weapons and three pieces of gear**, each claimed at a shrine with a 2.3 s claim sequence (slow-mo, push-in, impact frame, title card). Wayfarer's Blade, Rootbreaker, Moonthorn and Cinderwake change the combo and the finisher; Stagcrown, Owlwing Mantle and Harefoot Greaves change how charging, rolling and hopping work.
- **An open world.** The Runnel Wood is 2048×1792 px: seven regions either side of one river, two hidden places, dirt paths through impassable Deepwood, a compass and a minimap that fill in as you explore.
- **A forgiving river.** Wade the shallows, hop the deep channel, or take a ford, a bridge or the stepping stones. Falling in costs half a heart and puts you back on the bank.
- **Light pools** for moonlit pools, glowing shrines and campfire embers, quantised to the pixel grid so they don't swim when the camera moves.
- **The Feel Lab panel.** Every feel feature is a live toggle or slider: hit stop length, impact frames, hit flash, knockback, squash and stretch, smears, particles, zoom punch, shake, coyote time, input buffer, combo grace, charge time.

## Screenshots

| | |
|---|---|
| ![Sword smear and hit flash in Capring Dell](docs/screenshots/fight_smear_capring_dell.png) | ![Two-tone impact frame on the third combo hit](docs/screenshots/fight_impact_frame.png) |
| First combo hit in Capring Dell: the voxel smear and the white hit flash on a goblin, slime and wolf. | On the third combo hit the screen cuts to a two-tone impact frame for a few frames (capped at 3 per second; Reduce flashing swaps it for a tint). |
| ![L3 Skyfall finisher with light pillar and shockwave rings](docs/screenshots/charge_l3_skyfall.png) | ![Moonthorn claim title card in Mooncove](docs/screenshots/claim_moonthorn_mooncove.png) |
| Skyfall, the starter blade's L3 charge finisher, in the Waking Glade. | Claiming Moonthorn at the island shrine in Mooncove, one of the two hidden places. |
| ![Owl's Hush shrine glowing in the dark pines](docs/screenshots/night_owls_hush.png) | ![Contact sheet of the overhead chop at three camera angles](docs/screenshots/anim_overhead_chop_sheet.png) |
| Owl's Hush, the other hidden place: moonlight, moths and the Owlwing Mantle shrine. | The overhead chop from `/anim` at 0°, 45° and 135°, with the voxel smear frames. |

## Controls

| Keys | Action |
|---|---|
| W A S D | Move |
| J / Space | Attack (3-hit combo). Hold to charge: L1, L2, L3 |
| K / Shift | Dodge roll |
| L | Hop (clears the deep channel; wade the shallows) |
| 1 2 3 4 | Swap weapon |
| 5 6 7 | Toggle gear |
| G | Grant all legendaries (demo) |
| Q / E | Rotate camera 45° |
| M | Show or hide the map |
| R | Rise again after a game over |

The side panel also has a "Teleport to…" menu for every region, shrine and crossing.

## Run locally

Needs Node 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. The Playwright scripts expect the dev server on port 3190, so if you plan to run them, start it with `npx nuxt dev --port 3190` (or set `PORT` / `BASE_URL` for the scripts).

Other scripts: `npm run typecheck`, `npm run lint`, `npm run build`.

## Project layout

- `app/game/` is the engine, plain TypeScript with no framework code: `renderer.ts` (buffer, post pass, light pools), `stack.ts` and `voxel.ts` (stack rasterizer and voxel builder), `rig.ts` plus `heroRig.ts` / `slimeRig.ts` / `goblinRig.ts` / `wolfRig.ts`, `feel.ts` (hit stop, impact frames, shake), `legend.ts` (shrines, charge, claim sequence), `river.ts`, `spawner.ts`, `hud.ts`, and `props/` for trees, ground cover, bridges and dressing.
- `app/game/regions/` has one file per region behind a shared `RegionDef`. Geometry comes from `docs/world_layout.json`; see `app/game/regions/README.md`.
- `app/pages/index.vue` is the game with the Feel Lab, gear and world panels. `/anim` is the animation bench (`/anim?who=slime|goblin|wolf` for enemies). `/check` is an 8-angle sweep of every voxel model.
- `scripts/` holds the Playwright harness: `shot.mjs <outdir> <scenario>` loads the game, drives it through `window.advanceTime`, and saves captures. Scenarios in `scripts/scenarios/` cover feel, combat, hop, charge, gear, world and perf checks. Playwright is not a dependency; set `PLAYWRIGHT_PATH` to an install.
- `verification/` keeps the captures from each review round.

## How it was built

Most of the code, art direction critique and verification was done by Claude Code agents, working from written specs and checking their own output with screenshot scenarios. The specs are in `docs/`: the [design brief](docs/design_brief.md), the [animation spec](docs/animation_spec.md), the [legendary gear spec](docs/legendary_gear_spec.md), the [world layout](docs/world_layout.md) and the [reference skills](docs/reference/) the agents read first. [`progress.md`](progress.md) logs each pass, the critique rounds, and what still looks weak.

## Credits and licenses

- Code: MIT, see [LICENSE](LICENSE). Started from the [Nuxt UI starter template](https://github.com/nuxt-ui-templates/starter).
- Palette: [Endesga 32](https://lospec.com/palette-list/endesga-32) by Endesga.
- Reference skills in `docs/reference/` belong to their authors and keep their original licenses:
  - `skills_sprite-stacking_SKILL.md` from [danielwh2/sprite-stacking](https://github.com/danielwh2/sprite-stacking), MIT.
  - `skills_disciplines_game-feel_SKILL.md`, `skills_disciplines_game-feel_references_feedback-recipes.md` and `skills_genres_platformer_references_feel-tuning.md` from [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills), Apache-2.0.
- Built with [Nuxt 4](https://nuxt.com), [Nuxt UI](https://ui.nuxt.com) and Canvas 2D.
