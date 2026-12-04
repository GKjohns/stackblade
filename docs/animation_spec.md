# Animation spec — SNES/Genesis-grade characters

User feedback (2026-12-03): zoom in, more character detail, animations "robust and higher quality", should look like what you'd see on a Super Nintendo / Genesis.

## What "SNES-grade" means in numbers
16-bit action RPGs ran at 60 Hz but **animated at 8–15 fps**: each drawn frame is *held* for 4–8 ticks. That stepped cadence plus strong key poses is most of the look. Smooth tweening reads as Flash, not SNES.

Typical per-character budgets on hardware of that era (per facing):

| Action | Frames | Hold (ticks @60) | Notes |
|---|---|---|---|
| Idle | 2–4 | 10–16 | breathing, cape/hair settle |
| Walk/run | 6–8 | 4–6 | contact → down → pass → up, ×2 legs; arms counter-swing |
| Attack (per swing) | 4–6 | 2–4 | 1–2 anticipation, 1 active + smear, 2–3 recovery/follow-through |
| Dodge/roll | 4–6 | 3–4 | tuck, roll, recover |
| Hop/jump | 3–5 | — | crouch, launch (stretch), apex, land (squash) |
| Hurt | 1–2 | — | recoil pose + white flash |
| Death | 4–8 | 6–10 | collapse, then dissolve/burst |

Sprites were roughly 16×24 to 32×48 px on a 256×224 screen, so the hero was **~10–20% of screen height**. Our hero is currently ~40 px on a ~216 px buffer — too small and too few voxels to carry detail.

## Our unit: a pose
Sprite stacking makes facing continuous (rotation is free), so the frame unit is a **pose** (a full voxel volume), cached per **(pose, angle bucket)**. Rotation never needs extra art; poses do.

- **Rig, not hand-built frames.** Body parts are small voxel volumes (head, torso, upper/lower arm ×2, upper/lower leg ×2, hands, cape segments, hair, sword). A pose = a joint transform per part. Pose → *rasterize all parts into one combined volume* → render as one stack (keeps the skill's "never interleave slices" rule; this is the skill's `articulate.py` idea).
- **Keyframes authored as data** (joint angles per key), sampled at the stepped animation rate, then voxelized. Optionally interpolate 1 in-between, but frames are quantized to the hold cadence — no per-tick tweening of limbs.
- **Secondary motion**: cape, hair, scarf tails lag the body by 1–2 frames (overlap / follow-through).
- **Smear frames**: the active attack frame bakes a voxel smear arc into the pose.
- Cache: lazily bake (pose, bucket) canvases with a size-capped LRU; ~50 hero poses × 32–48 buckets is fine.

## Targets
- **Zoom**: buffer ~288×162 (from 384×216). Hero ~56–64 px tall on the buffer, ~25–30% of screen height.
- **Hero voxel grid**: ~28×28 footprint × ~56–64 slices. Readable face (eyes, hair silhouette), distinct armor pieces, cape, a clearly shaped sword (guard, grip, pommel, blade ridge).
- **Hero animation set**: idle (4), run (8), attack ×3 combo (5–6 each, different arcs: horizontal slash, backhand, overhead/thrust finisher), roll (6), hop (crouch/launch/apex/fall/land), hurt (2), death (6), victory/wave-clear flourish (optional).
- **Enemies get the same rig treatment** with their own sets (slime is squash-and-stretch only; goblin and wolf get idle/move/telegraph/attack/hurt/death).
- Game feel (hit stop, impact frames, coyote, buffer) must keep working: hit stop freezes the animation clock too.
