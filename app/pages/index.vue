<script setup lang="ts">
import { DEFAULT_FEEL, type FeelSettings } from '~/game/feel'

const settings = ref<FeelSettings>({ ...DEFAULT_FEEL })

const controls = [
  { keys: ['W', 'A', 'S', 'D'], label: 'Move' },
  { keys: ['J', 'Space'], label: 'Attack · 3-hit combo' },
  { keys: ['K', 'Shift'], label: 'Dodge roll' },
  { keys: ['L'], label: 'Hop (cross the stream)' },
  { keys: ['Q', 'E'], label: 'Rotate camera 45°' },
  { keys: ['R'], label: 'Rise again' }
]
</script>

<template>
  <div class="mx-auto flex w-full max-w-[1500px] flex-col gap-5 px-4 py-5 lg:flex-row lg:items-start">
    <div class="min-w-0 flex-1 space-y-4">
      <div class="rpg-frame aspect-video w-full">
        <ClientOnly>
          <GameCanvas :settings="settings" />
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
        Everything you see is sprite-stacked from voxel volumes generated in code and drawn into a
        288×162 palette-indexed buffer (Endesga 32). Toggle the feel features on the right and swing at
        a slime with each one on and off. Walk off a stream bank and press hop late to feel coyote time;
        mash attack during a swing to feel the input buffer.
      </p>
    </div>

    <aside class="w-full shrink-0 lg:sticky lg:top-5 lg:w-80">
      <FeelPanel v-model="settings" />
    </aside>
  </div>
</template>
