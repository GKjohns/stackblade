// The prop catalogue: every static world model, at native scale, registered with the baker.
import type { Baker } from '../bake'
import * as M from '../models'
import { C } from '../palette'
import type { VoxelModel } from '../voxel'
import { logBridge, plankBridge, plankRail } from './bridges'
import { bedroll, column, firepit, hedge, lily, pillar, reed, rubble, whiteFlower } from './dressing'
import { bush, fern, log, mushrooms, rock, stump } from './ground'
import { birch, oak, pine } from './trees'

export function registerProps(b: Baker) {
  for (let v = 0; v < 3; v++) b.add(`oak${v}`, { model: oak(v + 1), swayAmp: 2.6, swayFrom: 0.5, shadow: true })
  for (let v = 0; v < 2; v++) b.add(`birch${v}`, { model: birch(v + 1), swayAmp: 3, swayFrom: 0.5, shadow: true })
  for (let v = 0; v < 2; v++) b.add(`pine${v}`, { model: pine(v + 3), swayAmp: 2, swayFrom: 0.3, shadow: true })
  for (let v = 0; v < 3; v++) b.add(`bush${v}`, { model: bush(v + 1, v), swayAmp: 1, swayFrom: 0.3, shadow: true })
  for (let v = 0; v < 3; v++) b.add(`rock${v}`, { model: rock(v + 1), swayAmp: 0, swayFrom: 0, shadow: true })
  for (let v = 0; v < 2; v++) b.add(`rockB${v}`, { model: rock(v + 5, true), swayAmp: 0, swayFrom: 0, shadow: true })
  for (let v = 0; v < 2; v++) b.add(`stone${v}`, { model: M.steppingStone(v + 1), swayAmp: 0, swayFrom: 0, shadow: true })
  for (let v = 0; v < 4; v++) b.add(`tuft${v}`, { model: M.grassTuft(v + 1), swayAmp: 1.2, swayFrom: 0, outlineColor: C.teal, shadow: false })
  for (let v = 0; v < 2; v++) b.add(`flower${v}`, { model: M.grassTuft(v + 7, v + 1), swayAmp: 1.2, swayFrom: 0, outlineColor: C.teal, shadow: false })
  for (let v = 0; v < 2; v++) b.add(`shroom${v}`, { model: mushrooms(v + 2), swayAmp: 0, swayFrom: 0, shadow: true })
  b.add('log0', { model: log(1), swayAmp: 0, swayFrom: 0, shadow: true })
  for (let v = 0; v < 2; v++) b.add(`stump${v}`, { model: stump(v + 1), swayAmp: 0, swayFrom: 0, shadow: true })
  for (let v = 0; v < 3; v++) b.add(`fern${v}`, { model: fern(v + 1), swayAmp: 1.4, swayFrom: 0.2, outlineColor: C.teal, shadow: false })
  b.add('plankBridge0', { model: plankBridge(), swayAmp: 0, swayFrom: 0, shadow: false })
  b.add('plankRail0', { model: plankRail(), swayAmp: 0, swayFrom: 0, shadow: true })
  b.add('logBridge0', { model: logBridge(), swayAmp: 0, swayFrom: 0, shadow: false })
  // dressing (props/dressing.ts)
  for (let v = 0; v < 3; v++) b.add(`reed${v}`, { model: reed(v + 1, v), swayAmp: 1.8, swayFrom: 0.15, outlineColor: C.teal, shadow: false })
  for (let v = 0; v < 3; v++) b.add(`lily${v}`, { model: lily(v + 1, v), swayAmp: 0, swayFrom: 0, outlineColor: C.greenD, shadow: false })
  for (let v = 0; v < 4; v++) b.add(`hedge${v}`, { model: hedge(v), swayAmp: 0, swayFrom: 0, shadow: true })
  for (let v = 0; v < 3; v++) b.add(`pillar${v}`, { model: pillar(v + 1, v), swayAmp: 0, swayFrom: 0, shadow: true })
  b.add('column0', { model: column(1), swayAmp: 0, swayFrom: 0, shadow: true })
  for (let v = 0; v < 2; v++) b.add(`rubble${v}`, { model: rubble(v + 1, v), swayAmp: 0, swayFrom: 0, shadow: true })
  b.add('firepit0', { model: firepit(), swayAmp: 0, swayFrom: 0, shadow: false })
  b.add('bedroll0', { model: bedroll(), swayAmp: 0, swayFrom: 0, shadow: false })
  for (let v = 0; v < 2; v++) b.add(`flowerW${v}`, { model: whiteFlower(v + 1, v), swayAmp: 1.2, swayFrom: 0, outlineColor: C.teal, shadow: false })
}

// one of each, for the /check sheet
export function propModels(): VoxelModel[] {
  return [oak(1), oak(2), birch(1), pine(3), bush(1, 0), bush(2, 1), rock(1), rock(5, true), mushrooms(2), mushrooms(3), log(1), stump(1), fern(1),
    M.steppingStone(1), M.grassTuft(1), M.grassTuft(7, 1), plankBridge(), plankRail(), logBridge(),
    reed(1, 0), reed(2, 1), lily(1, 0), lily(3, 2), hedge(0), hedge(1), pillar(1, 0), pillar(2, 1), pillar(3, 2), column(1), rubble(1, 0), rubble(2, 1),
    firepit(), bedroll(), whiteFlower(1, 0), whiteFlower(2, 1)]
}
