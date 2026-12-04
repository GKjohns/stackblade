<script setup lang="ts">
import { DEFAULT_FEEL, type FeelSettings } from '~/game/feel'
import type { GearSnapshot } from '~/game/gear'

const settings = ref<FeelSettings>({ ...DEFAULT_FEEL })
const gear = ref<GearSnapshot | null>(null)
const canvas = ref<{ equipWeapon: (i: number) => void, toggleGear: (i: number) => void, grantAll: () => void, resetGear: () => void, teleport: (id: string) => void } | null>(null)
type Target = { id: string, name: string }
const targets = ref<{ regions: Target[], shrines: Target[], crossings: Target[] } | null>(null)

const controls = [
  { keys: ['W', 'A', 'S', 'D'], label: 'Move' },
  { keys: ['J', 'Space'], label: 'Attack · 3-hit combo · hold to charge (L1 / L2 / L3)' },
  { keys: ['K', 'Shift'], label: 'Dodge roll' },
  { keys: ['L'], label: 'Hop (clears the deep channel; wade the shallows)' },
  { keys: ['1', '2', '3', '4'], label: 'Swap weapon' },
  { keys: ['5', '6', '7'], label: 'Toggle gear' },
  { keys: ['G'], label: 'Grant all legendaries (demo)' },
  { keys: ['Q', 'E'], label: 'Rotate camera 45°' },
  { keys: ['M'], label: 'Show / hide the map' },
  { keys: ['R'], label: 'Rise again' }
]
</script>

<template>
  <div class="mx-auto flex w-full max-w-[1500px] flex-col gap-5 px-4 py-5 lg:flex-row lg:items-start">
    <div class="min-w-0 flex-1 space-y-4">
      <div class="rpg-frame aspect-video w-full">
        <ClientOnly>
          <GameCanvas
            ref="canvas"
            :settings="settings"
            @gear="gear = $event"
            @targets="targets = $event"
          />
        </ClientOnly>
      </div>

      <div class="rpg-window flex flex-wrap items-center gap-x-6 gap-y-2 rounded-md px-4 py-3">
        <div
          v-for="c in controls"
          :key="c.label"
          class="flex items-center gap-2 text-sm"
        >
          <span class="flex gap-1">
            <UKbd
              v-for="k in c.keys"
              :key="k"
              :value="k"
              size="md"
            />
          </span>
          <span class="text-muted">{{ c.label }}</span>
        </div>
      </div>

      <p class="max-w-3xl text-sm leading-relaxed text-muted">
        You wake in the Runnel Wood: seven regions either side of one river, joined by dirt paths
        through the Deepwood. Six shrines hold the legendary gear. One is in sight, one is guarded,
        and two are tucked away where you have to look (follow the fireflies, follow the
        mushrooms). The compass turns with the camera and the map fills in as you explore. The
        river is forgiving: wade the pale shallows, hop the dark channel anywhere, or take a ford,
        a bridge or the stepping stones. Falling in costs half a heart and puts you back on the bank.
      </p>
      <p class="max-w-3xl text-sm leading-relaxed text-muted">
        Everything is sprite-stacked from voxel volumes generated in code and drawn into a 384×216
        palette-indexed buffer (Endesga 32). Toggle the feel features on the right and swing at a
        slime with each one on and off.
      </p>
    </div>

    <aside class="w-full shrink-0 space-y-4 lg:sticky lg:top-5 lg:max-h-[calc(100vh-2.5rem)] lg:w-80 lg:overflow-y-auto">
      <WorldPanel
        :targets="targets"
        @go="canvas?.teleport($event)"
      />
      <LegendPanel
        :gear="gear"
        @weapon="canvas?.equipWeapon($event)"
        @gear="canvas?.toggleGear($event)"
        @grant="canvas?.grantAll()"
        @reset="canvas?.resetGear()"
      />
      <FeelPanel v-model="settings" />
    </aside>
  </div>
</template>
