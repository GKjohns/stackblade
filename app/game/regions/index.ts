// The region registry. The engine iterates this; nothing else lists regions by hand.
import { capring } from './capring'
import { deepwood } from './deepwood'
import { elderstone } from './elderstone'
import { gloamhollow } from './gloamhollow'
import { larksward } from './larksward'
import { mooncove } from './mooncove'
import { owlshush } from './owlshush'
import { palewood } from './palewood'
import { reedmere } from './reedmere'
import { runnel } from './runnel'
import type { FeatureDef, RegionDef } from './types'
import { wakeglade } from './wakeglade'

export const REGIONS: RegionDef[] = [wakeglade, palewood, gloamhollow, elderstone, larksward, capring, reedmere, owlshush, mooncove]
export const DEEPWOOD: FeatureDef = deepwood
export const RUNNEL: FeatureDef = runnel
export type { RegionDef, FeatureDef } from './types'
