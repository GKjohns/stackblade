# Legendary gear spec

User ask (2026-12-03): after the rig + animation pass is locked, add 2–3 cooler weapons and 2–3 pieces of gear, in the spirit of an armor-part / boss-weapon upgrade system from 16-bit/32-bit-era action games — but in Stackblade's forest-RPG theme, original designs. **It should feel epic to get it and to wear it.** Each piece is legendary. Easy to get, like a demo: walk to a spot and pick it up.

## Content (designer picks final names; original, forest/old-magic theme)
- **Weapons (pick 3)** — each changes the combo, not just damage. Examples:
  - a greatsword of living wood/amber (slower, wide arcs, big hit stop, root-burst finisher)
  - twin moon-sickles or a spirit spear (fast multi-hit, longer reach thrust finisher)
  - a storm/ember blade (charged swing releases a projectile wave)
- **Gear (pick 3)** — visible on the hero model (rig part swaps), each with one clear ability:
  - helm/crown → e.g. crit window or vision of telegraphs
  - armor/mantle/cape → e.g. extra hearts, or dash leaves a damaging trail / longer i-frames
  - boots/greaves → e.g. air dash or double hop over the stream (plays nicely with coyote time)

## Placement (demo-easy)
- Shrines/altars around the clearing and across the stream: stone pedestal sprite-stack, glowing light shaft, floating rotating item, particle motes, a little hum. Walk into it to claim. No puzzles, maybe one guarded by a short wave.
- A small legend on the map/HUD hints where unclaimed shrines are.

## The "epic" moment (this is the point — spend the polish here)
- Claim sequence (~1.5–2.5 s, skippable after first view): time slows, camera eases in on hero, vignette deepens, item rises and spins, light pillar, hero raises it overhead (rig pose), screen flash/impact frame, banner title card ("ROOTBREAKER — Legendary Greatsword") in pixel font with a short subtitle of what it does, then a power-up "equip" beat: gear assembles onto the hero piece by piece (voxel parts slice in bottom-to-top, per the sprite-stacking skill's entrance rule).
- Wearing it: gear is visible in gameplay at all angles; weapons get their own smear colors, hit sparks and finisher effects; legendary items get a subtle shimmer/glint cycle.
- Inventory: quick swap (number keys 1–3 for weapons), a Nuxt UI panel showing collected legendaries with their voxel icon.
## Charge-up move (user ask, works with every weapon incl. the starter sword)
- Hold attack to charge; release to unleash. Tiered: **L1 ~0.6 s**, **L2 ~1.4 s**, **L3 ~2.5 s+** (max). Tap still does the normal combo.
- Charging look escalates per tier and *really* pays off for a long hold: hero settles into a low wind-up pose (rig clip), weapon glow + growing aura ring, sparks/motes spiraling in, ground cracks/dust, hum pitch rising (if audio exists), slight time-dilation/shake creep at L3, a distinct "ding" flash + pose snap on each tier reached. Colors per weapon.
- Release: L1 heavy swing; L2 spin/arc slash with shockwave ring; L3 screen-filling finisher (big smear, impact frame, longest hit stop, shockwave + light pillar, debris), damage scaling with tier. Each legendary weapon gets its own L3 variant.
- Movement slowed while charging; getting hit cancels. Feel Lab: toggle + charge-time scale.

- Feel Lab toggles remain functional; the claim sequence respects "reduce flashing".
