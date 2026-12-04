// Materials for the legendary weapons, gear and shrines. Ids 64-97: above palette.ts's own
// table (0-58), below the enemy / prop tables (128+, enemyMats.ts on the enemy branch).
import { C, MATERIALS } from './palette'

export const GM = {
  // regalia shared by the three gear pieces
  gold: 64, gem: 65, antler: 66, feather: 67, featherTip: 68,
  // Rootbreaker
  heartwood: 69, amberCore: 70, leafGlow: 71, rootBark: 72,
  // Moonthorn
  moonSteel: 73, moonGlow: 74, moonShaft: 75,
  // Cinderwake
  cinderIron: 76, emberEdge: 77, emberHot: 78, emberCore: 79,
  // smear sheets (hot / mid / deep) per weapon
  smRootW: 80, smRootC: 81, smRootS: 82, smMoonW: 83, smMoonC: 84, smMoonS: 85, smFireW: 86, smFireC: 87, smFireS: 88,
  // shrine runes (one emissive per legendary) + a dead rune
  runeRoot: 89, runeMoon: 90, runeFire: 91, runeCrown: 92, runeOwl: 93, runeHare: 94, runeOff: 95,
  shrineStone: 96, shrineTrim: 97
} as const

const M = MATERIALS
const glow = (c: number) => ({ ramp: [c], emissive: true })
M[GM.gold] = { ramp: [C.amber, C.gold, C.yellow, C.white], bias: 0.22 }
M[GM.gem] = glow(C.greenL)
M[GM.antler] = { ramp: [C.brownL, C.tan, C.cream, C.white], bias: 0.16 }
M[GM.feather] = { ramp: [C.grey1, C.cream, C.white, C.white], bias: 0.18 }
M[GM.featherTip] = { ramp: [C.brownL, C.tan, C.tan, C.cream], bias: 0.12 }
M[GM.heartwood] = { ramp: [C.brown, C.brownL, C.tan, C.cream], bias: 0.16 }
M[GM.amberCore] = glow(C.yellow)
M[GM.leafGlow] = glow(C.greenL)
M[GM.rootBark] = { ramp: [C.brownD, C.brown, C.brownL, C.tan], bias: 0.12 }
M[GM.moonSteel] = { ramp: [C.grey2, C.grey1, C.white, C.white], bias: 0.22 }
M[GM.moonGlow] = { ramp: [C.plum, C.pink, C.pink, C.salmon], bias: 0.2 }
M[GM.moonShaft] = { ramp: [C.plum, C.plum, C.pink, C.salmon], bias: 0.14 }
M[GM.cinderIron] = { ramp: [C.ink, C.navy, C.grey4, C.grey3], bias: 0.1 }
M[GM.emberEdge] = glow(C.amber)
M[GM.emberHot] = glow(C.yellow)
M[GM.emberCore] = glow(C.red)
M[GM.smRootW] = glow(C.white)
M[GM.smRootC] = glow(C.yellow)
M[GM.smRootS] = glow(C.greenL)
M[GM.smMoonW] = glow(C.white)
M[GM.smMoonC] = glow(C.pink)
M[GM.smMoonS] = glow(C.plum)
M[GM.smFireW] = glow(C.yellow)
M[GM.smFireC] = glow(C.amber)
M[GM.smFireS] = glow(C.red)
M[GM.runeRoot] = glow(C.greenL)
M[GM.runeMoon] = glow(C.pink)
M[GM.runeFire] = glow(C.amber)
M[GM.runeCrown] = glow(C.yellow)
M[GM.runeOwl] = glow(C.cyan)
M[GM.runeHare] = glow(C.greenL)
M[GM.runeOff] = { ramp: [C.navy, C.grey4, C.grey4] }
M[GM.shrineStone] = { ramp: [C.navy, C.grey4, C.grey3, C.grey2, C.grey1], bias: 0.1 }
M[GM.shrineTrim] = { ramp: [C.grey4, C.grey3, C.grey2, C.grey1], bias: 0.08 }
