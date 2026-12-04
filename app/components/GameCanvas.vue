<script setup lang="ts">
import type { FeelSettings } from '~/game/feel'
import type { Game } from '~/game/game'
import type { GearSnapshot } from '~/game/gear'

const props = defineProps<{ settings: FeelSettings }>()
type Targets = ReturnType<Game['teleportTargets']>
const emit = defineEmits<{ gear: [snapshot: GearSnapshot], targets: [targets: Targets] }>()
const wrap = ref<HTMLDivElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const ready = ref(false)
let game: Game | null = null
let ro: ResizeObserver | null = null

function fit() {
  const el = wrap.value, cv = canvas.value
  if (!el || !cv) return
  const dpr = window.devicePixelRatio || 1
  const r = el.getBoundingClientRect()
  cv.width = Math.max(1, Math.round(r.width * dpr))
  cv.height = Math.max(1, Math.round(r.height * dpr))
}

onMounted(async () => {
  const { Game } = await import('~/game/game')
  if (!canvas.value) return
  fit()
  game = new Game(canvas.value, { ...toRaw(props.settings) })
  const w = window as unknown as Record<string, unknown>
  w.advanceTime = (ms: number) => game?.advanceTime(ms)
  w.render_game_to_text = () => game?.textState()
  w.resumeRealtime = () => {
    if (game) game.manual = false
  }
  w.__game = game
  // dev teleport: a region id, a legendary id (its shrine), a crossing id, 'start' or 'x,y'
  w.teleport = (id: string) => game?.teleport(id)
  emit('targets', game.teleportTargets())
  game.legend.onChange = s => emit('gear', s)
  emit('gear', game.legend.snapshot())
  game.start()
  ready.value = true
  ro = new ResizeObserver(fit)
  if (wrap.value) ro.observe(wrap.value)
})

watch(() => props.settings, (s) => {
  if (game) Object.assign(game.s, toRaw(s))
}, { deep: true })

onBeforeUnmount(() => {
  game?.stop()
  ro?.disconnect()
  game = null
})

defineExpose({
  equipWeapon: (i: number) => game?.legend.equipWeapon(i),
  toggleGear: (i: number) => game?.legend.toggleGear(i),
  grantAll: () => game?.legend.grantAll(),
  resetGear: () => game?.legend.resetAll(),
  teleport: (id: string) => game?.teleport(id)
})

function focusGame() {
  (document.activeElement as HTMLElement | null)?.blur?.()
}
</script>

<template>
  <div
    ref="wrap"
    class="relative size-full"
    @pointerdown="focusGame"
  >
    <canvas
      ref="canvas"
      class="block size-full [image-rendering:pixelated]"
      aria-label="Stackblade game canvas"
    />
    <div
      v-if="!ready"
      class="absolute inset-0 grid place-items-center font-pixel text-xs text-gold"
    >
      GROWING THE RUNNEL WOOD…
    </div>
  </div>
</template>
