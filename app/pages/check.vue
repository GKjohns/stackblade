<script setup lang="ts">
// Dev-only stack check sheet: 8-angle sweep of every voxel model.
definePageMeta({ layout: false })
const el = ref<HTMLCanvasElement | null>(null)
onMounted(async () => {
  const { drawCheckSheet } = await import('~/game/checksheet')
  const scale = Number(new URLSearchParams(location.search).get('scale') || 3)
  if (el.value) drawCheckSheet(el.value, scale)
  ;(window as unknown as { __checkReady: boolean }).__checkReady = true
})
</script>

<template>
  <ClientOnly>
    <canvas
      ref="el"
      class="block [image-rendering:pixelated]"
    />
  </ClientOnly>
</template>
