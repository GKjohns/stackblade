<script setup lang="ts">
// The legendary loadout: what has been claimed, what is equipped, with voxel thumbnails
// rendered from the same models the game stacks.
import type { GearSnapshot } from '~/game/gear'

const props = defineProps<{ gear: GearSnapshot | null }>()
const emit = defineEmits<{ weapon: [index: number], gear: [index: number], grant: [], reset: [] }>()

const icons = ref<Record<string, string>>({})
onMounted(async () => {
  const { itemIcon } = await import('~/game/heroGear')
  const out: Record<string, string> = {}
  for (const id of ['wayfarer', 'rootbreaker', 'moonthorn', 'cinderwake', 'stagcrown', 'owlwing', 'harefoot']) out[id] = itemIcon(id)
  icons.value = out
})

const weapons = computed(() => props.gear?.items.filter(i => i.kind === 'weapon') ?? [])
const pieces = computed(() => props.gear?.items.filter(i => i.kind === 'gear') ?? [])
const found = computed(() => props.gear?.claimed.length ?? 0)
// the game's pixel font is all caps; the panel reads better in sentence case
const title = (s: string) => s.toLowerCase().replace(/(^|\. )([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase())

function pick(it: GearSnapshot['items'][number]) {
  if (!it.claimed) return
  const n = Number(it.key)
  if (it.kind === 'weapon') emit('weapon', n - 1)
  else emit('gear', n - 5)
}
</script>

<template>
  <UCard
    data-feel-panel
    class="rpg-window"
    :ui="{ header: 'px-4 py-3 sm:px-4', body: 'px-4 py-3 sm:px-4 sm:py-3 space-y-3' }"
  >
    <template #header>
      <div class="flex items-center justify-between gap-2">
        <h2 class="font-pixel text-[11px] tracking-wider text-gold">
          LEGENDARIES
        </h2>
        <div class="flex items-center gap-1">
          <UBadge
            color="neutral"
            variant="subtle"
            size="sm"
            :label="`${found} / 6`"
          />
          <UButton
            size="xs"
            color="primary"
            variant="soft"
            label="Grant all"
            @click="emit('grant')"
          />
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            label="Reset"
            @click="emit('reset')"
          />
        </div>
      </div>
    </template>

    <section
      v-for="group in [{ label: 'Weapons', items: weapons }, { label: 'Gear', items: pieces }]"
      :key="group.label"
      class="space-y-1.5"
    >
      <p class="panel-label">
        {{ group.label }}
      </p>
      <button
        v-for="it in group.items"
        :key="it.id"
        type="button"
        class="flex w-full items-center gap-3 rounded-md border px-2 py-1.5 text-left transition-colors"
        :class="[
          it.equipped ? 'border-gold bg-elevated' : 'border-default',
          it.claimed ? 'hover:bg-elevated' : 'cursor-default opacity-60'
        ]"
        :aria-pressed="it.equipped"
        :aria-label="`${title(it.name)}${it.claimed ? '' : ' (unclaimed)'}`"
        @click="pick(it)"
      >
        <span class="grid size-12 shrink-0 place-items-center rounded-sm bg-default">
          <img
            v-if="icons[it.id]"
            :src="icons[it.id]"
            :alt="title(it.name)"
            class="size-12 object-contain [image-rendering:pixelated]"
            :class="it.claimed ? '' : 'brightness-0 opacity-50'"
          >
        </span>
        <span class="min-w-0 flex-1">
          <span class="flex items-center gap-2">
            <span class="truncate text-sm font-medium leading-tight">{{ it.claimed ? title(it.name) : '???' }}</span>
            <UBadge
              v-if="it.equipped"
              color="primary"
              variant="subtle"
              size="sm"
              :label="it.kind === 'weapon' ? 'Wielded' : 'Worn'"
            />
          </span>
          <span class="block text-[11px] leading-tight text-muted">
            {{ it.claimed ? title(it.ability) : 'Waiting at a shrine somewhere in the wood' }}
          </span>
        </span>
        <UKbd
          :value="it.key"
          size="sm"
        />
      </button>
    </section>
    <p class="text-[11px] leading-tight text-muted">
      Walk into a glowing shrine to claim what it holds. Markers at the screen edge point to the ones left.
    </p>
  </UCard>
</template>
