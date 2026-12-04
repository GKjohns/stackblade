// Legendary weapons + gear: the data. Original designs in Stackblade's forest / old-magic theme.
// Weapons change the combo (arcs, reach, speed, hit stop, finisher) and own an L3 charge finisher;
// gear pieces are visible rig part swaps with one ability each.
import { GM } from './gearMats'
import { C, MAT } from './palette'

export interface Swing {
  dmg: number
  from: number // blade angle relative to facing (0 = straight ahead)
  to: number
  windup: number
  active: number
  recover: number
  reach: number
  lunge: number
  big: boolean
  hits?: number // the active window is split into this many separate hits (multi-jab)
  stopMs?: number // hit stop override for this swing
  sparks?: number[] // hit spark colours
  kb?: number // knockback override
}

const T = 1 / 60

export type L3Kind = 'skyfall' | 'rootquake' | 'comet' | 'firewave'

export interface WeaponDef {
  id: string
  name: string
  title: string // class line on the title card
  ability: string // one line
  l3: L3Kind
  l3Name: string
  colors: [number, number, number] // hot, mid, deep
  smear: [number, number, number] // smear sheet materials (hot, mid, deep)
  sparks: number[] // hit spark colours
  swings: Swing[]
  ticks: number[][] | null // per-clip frame holds for atk0..2 (null = the authored cadence)
  thrust: boolean // uses the spear clip set
  chargeDmg: number // added to the charged releases
  chargeReach: number
}

const sw = (dmg: number, from: number, to: number, w: number, a: number, r: number, reach: number, lunge: number, big: boolean, extra: Partial<Swing> = {}): Swing =>
  ({ dmg, from, to, windup: w * T, active: a * T, recover: r * T, reach, lunge, big, ...extra })

const ROOT_SPARKS = [C.yellow, C.greenL, C.white, C.gold]
const MOON_SPARKS = [C.white, C.pink, C.plum, C.salmon]
const FIRE_SPARKS = [C.yellow, C.amber, C.red, C.white]

export const WEAPONS: WeaponDef[] = [
  {
    id: 'wayfarer', name: 'WAYFARER\'S BLADE', title: 'TRAVELLER\'S SWORD', ability: 'AN HONEST BLADE. HOLD ATTACK TO CHARGE.',
    l3: 'skyfall', l3Name: 'SKYFALL', colors: [C.white, C.cyan, C.sky], smear: [MAT.smearW, MAT.smearC, MAT.smearS], sparks: [C.white, C.yellow, C.gold],
    // 1: horizontal slash right → left, 2: rising backhand left → right, 3: leaping overhead chop.
    swings: [
      sw(1, 1.7, -1.5, 3, 5.4, 9.6, 30, 70, false),
      sw(1, -1.6, 1.6, 3, 5.4, 9.6, 30, 70, false),
      sw(2, -1.2, 1.2, 6, 8.4, 15.6, 36, 120, true)
    ],
    ticks: null, thrust: false, chargeDmg: 0, chargeReach: 0
  },
  {
    id: 'rootbreaker', name: 'ROOTBREAKER', title: 'LEGENDARY GREATSWORD', ability: 'SLOW, CRUSHING ARCS. FINISHERS ERUPT ROOTS.',
    l3: 'rootquake', l3Name: 'ROOTQUAKE', colors: [C.white, C.yellow, C.greenL], smear: [GM.smRootW, GM.smRootC, GM.smRootS], sparks: ROOT_SPARKS,
    swings: [
      sw(2, 2.1, -1.9, 5, 7, 15, 42, 60, true, { stopMs: 95, sparks: ROOT_SPARKS, kb: 210 }),
      sw(2, -2.0, 2.0, 5, 7, 15, 42, 60, true, { stopMs: 95, sparks: ROOT_SPARKS, kb: 210 }),
      sw(4, -1.3, 1.3, 9, 11, 22, 48, 100, true, { stopMs: 150, sparks: ROOT_SPARKS, kb: 260 })
    ],
    ticks: [[5, 4, 3, 6, 9], [5, 4, 3, 6, 9], [4, 5, 4, 7, 7, 7, 8]], thrust: false, chargeDmg: 2, chargeReach: 10
  },
  {
    id: 'moonthorn', name: 'MOONTHORN', title: 'LEGENDARY SPIRIT SPEAR', ability: 'RAPID TWIN JABS AND A PIERCING LUNGE.',
    l3: 'comet', l3Name: 'COMET LUNGE', colors: [C.white, C.pink, C.plum], smear: [GM.smMoonW, GM.smMoonC, GM.smMoonS], sparks: MOON_SPARKS,
    swings: [
      sw(1, 0.3, -0.3, 2, 5, 5, 50, 46, false, { hits: 2, stopMs: 26, sparks: MOON_SPARKS, kb: 90 }),
      sw(1, -0.3, 0.3, 2, 5, 5, 50, 46, false, { hits: 2, stopMs: 26, sparks: MOON_SPARKS, kb: 90 }),
      sw(3, 0.25, -0.25, 4, 6, 12, 66, 210, true, { stopMs: 110, sparks: MOON_SPARKS })
    ],
    ticks: null, thrust: true, chargeDmg: 0, chargeReach: 14
  },
  {
    id: 'cinderwake', name: 'CINDERWAKE', title: 'LEGENDARY EMBER BLADE', ability: 'FINISHERS HURL A WAVE OF FLAME.',
    l3: 'firewave', l3Name: 'SUNDERING TIDE', colors: [C.yellow, C.amber, C.red], smear: [GM.smFireW, GM.smFireC, GM.smFireS], sparks: FIRE_SPARKS,
    swings: [
      sw(1, 2.0, -1.8, 3, 6, 11, 33, 80, false, { sparks: FIRE_SPARKS }),
      sw(2, -1.9, 1.9, 3, 6, 11, 33, 80, false, { sparks: FIRE_SPARKS }),
      sw(3, -1.2, 1.2, 7, 9, 17, 39, 120, true, { sparks: FIRE_SPARKS })
    ],
    ticks: [[3, 3, 3, 5, 6], [3, 3, 3, 5, 6], [3, 4, 3, 6, 5, 6, 6]], thrust: false, chargeDmg: 1, chargeReach: 3
  }
]

export const enum GearBit { Crown = 1, Mantle = 2, Greaves = 4 }

export interface GearDef {
  id: string
  bit: number
  name: string
  title: string
  ability: string
  colors: [number, number, number]
}

export const GEAR: GearDef[] = [
  { id: 'stagcrown', bit: GearBit.Crown, name: 'STAGCROWN', title: 'LEGENDARY CROWN', ability: 'CHARGE ATTACKS GATHER TWICE AS FAST.', colors: [C.white, C.yellow, C.gold] },
  { id: 'owlwing', bit: GearBit.Mantle, name: 'OWLWING MANTLE', title: 'LEGENDARY MANTLE', ability: 'ROLL BECOMES A GLIDE THAT CUTS THROUGH FOES.', colors: [C.white, C.cyan, C.sky] },
  { id: 'harefoot', bit: GearBit.Greaves, name: 'HAREFOOT GREAVES', title: 'LEGENDARY GREAVES', ability: 'HOP AGAIN IN MID-AIR.', colors: [C.white, C.greenL, C.green] }
]

// Everything a shrine can hold, in tour order.
export interface ItemDef {
  id: string
  kind: 'weapon' | 'gear'
  index: number // WEAPONS index or GEAR index
  name: string
  title: string
  ability: string
  colors: [number, number, number]
  rune: number
}

export const ITEMS: ItemDef[] = [
  { kind: 'weapon', index: 1, rune: GM.runeRoot },
  { kind: 'gear', index: 0, rune: GM.runeCrown },
  { kind: 'gear', index: 2, rune: GM.runeHare },
  { kind: 'weapon', index: 2, rune: GM.runeMoon },
  { kind: 'gear', index: 1, rune: GM.runeOwl },
  { kind: 'weapon', index: 3, rune: GM.runeFire }
].map((it) => {
  const d = it.kind === 'weapon' ? WEAPONS[it.index]! : GEAR[it.index]!
  return { ...it, kind: it.kind as 'weapon' | 'gear', id: d.id, name: d.name, title: d.title, ability: d.ability, colors: d.colors }
})

export function itemById(id: string) {
  return ITEMS.find(i => i.id === id)
}

// loadout key: weapon (2 bits) | worn gear mask << 2
export function loadoutKey(weapon: number, worn: number) {
  return (weapon & 3) | ((worn & 7) << 2)
}

// Charge tiers (seconds of hold at charge scale 1).
export const TIER_AT = [0.6, 1.4, 2.5]
export const CHARGE_ENTER = 0.28 // real seconds held before the wind-up pose (taps never see it)

export interface GearSnapshot {
  weapon: number
  worn: number
  claimed: string[]
  items: { id: string, kind: string, name: string, title: string, ability: string, claimed: boolean, equipped: boolean, key: string }[]
}
