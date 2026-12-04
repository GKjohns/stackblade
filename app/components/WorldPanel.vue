<script setup lang="ts">
// Dev teleport: jump to any region, shrine or river crossing (also window.teleport(id)).
interface Target { id: string, name: string }
const props = defineProps<{ targets: { regions: Target[], shrines: Target[], crossings: Target[] } | null }>()
const emit = defineEmits<{ go: [id: string] }>()

const title = (s: string) => s.toLowerCase().replace(/(^|[ '])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase())
const items = computed(() => {
  const t = props.targets
  if (!t) return []
  const group = (label: string, list: Target[]) => [{ type: 'label' as const, label }, ...list.map(x => ({ label: title(x.name), value: x.id }))]
  return [
    [{ type: 'label' as const, label: 'Start' }, { label: 'Where you wake', value: 'start' }],
    group('Regions', t.regions),
    group('Shrines', t.shrines),
    group('Crossings', t.crossings)
  ]
})
const picked = ref<string | undefined>(undefined)
function go(v: unknown) {
  if (typeof v !== 'string') return
  emit('go', v)
  // leave the menu ready for the same pick again, and hand the keys back to the game
  nextTick(() => {
    picked.value = undefined
    ;(document.activeElement as HTMLElement | null)?.blur?.()
  })
}
</script>

<template>
  <UCard
    data-feel-panel
    class="rpg-window"
    :ui="{ header: 'px-4 py-3 sm:px-4', body: 'px-4 py-3 sm:px-4 sm:py-3 space-y-2' }"
  >
    <template #header>
      <div class="flex items-center justify-between gap-2">
        <h2 class="font-pixel text-[11px] tracking-wider text-gold">
          THE RUNNEL WOOD
        </h2>
        <UBadge
          color="neutral"
          variant="subtle"
          size="sm"
          label="dev"
        />
      </div>
    </template>
    <USelect
      v-model="picked"
      :items="items"
      placeholder="Teleport to…"
      size="sm"
      class="w-full"
      aria-label="Teleport to a region, shrine or crossing"
      @update:model-value="go"
    />
    <p class="text-[11px] leading-snug text-muted">
      Seven regions, five river crossings, six shrines (two hidden). Also
      <code class="font-mono">window.teleport('gloamhollow')</code>.
    </p>
  </UCard>
</template>
