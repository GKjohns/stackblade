// The two bridges over the Runnel, at native scale. Both lie along x (west to east) and are
// placed flat: the deck draws under every actor, and whoever stands on it is lifted by the
// deck height (World.deckLift). The plank bridge's rails are a separate, y-sorted prop.
import { EM } from '../enemyMats'
import { hash3 } from '../rng'
import { VoxelBuilder, type VoxelModel } from '../voxel'

export const PLANK_LEN = 74, PLANK_W = 26

// Oldplank Bridge: two stringers, sills on the banks, weathered planks with gaps between them.
export function plankBridge(seed = 1): VoxelModel {
  const W = PLANK_LEN, H = PLANK_W + 2, N = 6
  const b = new VoxelBuilder(W, H, N)
  for (const y of [6, 20]) b.box(1, y, 0, W - 2, y + 2, 2, EM.barkD) // stringers
  for (const x of [0, W - 4]) b.box(x, 2, 0, x + 3, H - 3, 3, EM.bark) // sills
  for (let p = 0, x = 1; x < W - 2; p++, x += 4) {
    const h = hash3(p, seed, 1)
    // every plank its own length and tone; a few sit a notch low or are split
    const y0 = 1 + Math.floor(hash3(p, seed, 2) * 2), y1 = H - 2 - Math.floor(hash3(p, seed, 3) * 2)
    const z = h < 0.12 ? 3 : 4
    const m = h > 0.72 ? EM.woodD : EM.wood
    for (let y = y0; y <= y1; y++) {
      for (let dx = 0; dx < 3; dx++) {
        if (h > 0.9 && y > H / 2 + 2 && dx === 2) continue // a split end
        b.set(x + dx, y, 3, m)
        b.set(x + dx, y, z, m, hash3(x + dx, y, p, seed) < 0.16 ? -1 : 0)
      }
    }
    // nail heads over the stringers
    if (h > 0.3) for (const y of [7, 21]) b.set(x + 1, y, z, EM.barkD)
  }
  // moss creeping in from the banks
  for (let i = 0; i < 26; i++) {
    const x = hash3(i, seed, 5) < 0.5 ? Math.floor(hash3(i, seed, 6) * 9) : W - 1 - Math.floor(hash3(i, seed, 6) * 9)
    const y = 1 + Math.floor(hash3(i, seed, 7) * (H - 2))
    for (let z = N - 1; z >= 0; z--) {
      if (b.get(x, y, z)) {
        b.set(x, y, z, EM.moss)
        break
      }
    }
  }
  return b.build('plankBridge')
}

// One side's railing: four posts, a top rail and a sagging rope under it.
export function plankRail(seed = 1): VoxelModel {
  const W = PLANK_LEN, H = 5, N = 16
  const b = new VoxelBuilder(W, H, N)
  const posts = [2, 25, 48, 71]
  for (const x of posts) {
    b.box(x - 1, 1, 0, x, 3, 13, EM.bark)
    b.box(x - 1, 1, 14, x, 3, 14, EM.woodD) // weathered cap
    b.set(x, 2, 15, EM.wood)
  }
  for (let x = 1; x < W - 1; x++) {
    b.set(x, 2, 12, EM.woodD)
    b.set(x, 2, 11, hash3(x, seed, 1) < 0.5 ? EM.woodD : EM.barkD)
  }
  for (let k = 0; k < posts.length - 1; k++) {
    const x0 = posts[k]!, x1 = posts[k + 1]!
    for (let x = x0 + 1; x < x1 - 1; x++) {
      const t = (x - x0) / (x1 - x0)
      b.set(x, 2, 8 - Math.sin(t * Math.PI) * 2.2, EM.stem) // rope
    }
  }
  return b.build('plankRail')
}

// The Fallen Pine: a big trunk bank to bank, its top worn flat by feet. Root plate at the west
// end, snapped limbs with a last few needles toward the crown.
export function logBridge(seed = 1): VoxelModel {
  const W = 72, H = 30, N = 15
  const b = new VoxelBuilder(W, H, N)
  const cy = (H - 1) / 2, cz = 2, TOP = 7
  const rad = (x: number) => 9.6 - (x / W) * 1.2 // tapers toward the crown
  for (let x = 3; x <= W - 3; x++) {
    const R = rad(x), end = x <= 4 || x >= W - 4
    for (let y = 0; y < H; y++) {
      for (let z = 0; z <= TOP; z++) {
        const dy = y - cy, dz = z - cz
        const d = Math.hypot(dy, dz)
        if (d > R) continue
        if (end) {
          b.set(x, y, z, d > R - 1.4 ? EM.bark : Math.round(d) % 2 ? EM.wood : EM.woodD)
        } else if (z === TOP && d < R - 1.2) {
          // the trodden top: pale heartwood with the grain running along the trunk
          const grain = Math.round(dy * 0.8 + Math.sin(x * 0.21 + seed) * 0.9)
          b.set(x, y, z, grain % 2 ? EM.wood : EM.woodD, Math.abs(dy) < 2.5 ? 1 : 0)
        } else {
          const a = Math.atan2(dz, dy)
          b.set(x, y, z, Math.sin(a * 7 + Math.sin(x * 0.3) * 1.2) > 0.4 ? EM.barkD : EM.bark)
        }
      }
    }
  }
  // root plate: a flared disc of torn roots at the west end
  for (let k = 0; k < 9; k++) {
    const a = k / 9 * Math.PI * 2 + seed
    const reach = 9 + hash3(k, seed, 1) * 4
    b.capsule(3, cy, cz + 1, 1 + hash3(k, seed, 2) * 3, cy + Math.cos(a) * reach, Math.max(0, cz + 1 + Math.sin(a) * reach * 0.8), 2.6, 1, EM.barkD)
  }
  // snapped limbs, the eastern ones still carrying needles
  const limbs: [number, number, number, boolean][] = [[26, 1, 9, false], [39, -1, 11, false], [52, 1, 12, true], [61, -1, 10, true]]
  for (const [x, side, len, green] of limbs) {
    const y1 = cy + side * (rad(x) + len * 0.55)
    b.capsule(x, cy + side * (rad(x) - 2), cz + 3, x + 4, y1, cz + 5 + len * 0.35, 1.9, 1, EM.bark)
    if (green) {
      b.ellipsoid(x + 5, y1 + side * 1.5, cz + 6 + len * 0.35, 4.2, 3.6, 3, (vx, vy, vz) => hash3(vx, vy, vz, seed) < 0.3 ? 0 : hash3(vx >> 1, vy >> 1, vz, seed + 2) < 0.4 ? EM.pineD : EM.pine)
    } else b.set(x + 4, y1, cz + 6 + len * 0.35, EM.wood)
  }
  // moss along the shoulders
  for (let x = 6; x <= W - 6; x++) {
    for (const side of [-1, 1]) {
      if (hash3(Math.floor(x / 4), side, 0, seed) > 0.5) continue
      for (let o = 0; o < 3; o++) {
        const y = Math.round(cy + side * (rad(x) - 1.5 - o))
        for (let z = TOP; z > cz; z--) {
          if (b.get(x, y, z)) {
            if (z < TOP || o === 0) b.set(x, y, z, EM.moss, hash3(x, y, 1, seed) < 0.3 ? 1 : 0)
            break
          }
        }
      }
    }
  }
  return b.build('logBridge')
}
