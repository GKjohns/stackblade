<script setup lang="ts">
// Dev-only animation bench: contact sheets (every held frame of every clip of one character at
// several angles) and a live looping preview on the real stepped cadence.
// /anim?who=hero|slime|goblin|wolf&clip=run&angles=0,45,135&scale=3&load=29 (load: hero only)
import type { RigBank } from '~/game/rig'

definePageMeta({ layout: false })
const route = useRoute()
const WHO = ['hero', 'slime', 'goblin', 'wolf']
const who = computed(() => WHO.includes(String(route.query.who)) ? String(route.query.who) : 'hero')
const only = computed(() => String(route.query.clip || '').split(',').filter(Boolean))
const angles = computed(() => String(route.query.angles || '0,45,135').split(',').map(Number))
const scale = computed(() => Number(route.query.scale || 3))

const names = ref<string[]>([])
const info = ref<Record<string, string>>({})
const clip = ref('run')
const angle = ref(30)
const speed = ref(1)
const spin = ref(false)
const frameLabel = ref('')
const preview = ref<HTMLCanvasElement | null>(null)
const sheets = ref<Record<string, HTMLCanvasElement>>({})
let bank: RigBank | null = null
let raf = 0

function setSheet(name: string, el: unknown) {
  if (el) sheets.value[name] = el as HTMLCanvasElement
}

onMounted(async () => {
  const [{ heroBank }, { enemyBank }, { drawClipSheet, drawPreview }] = await Promise.all([import('~/game/heroAnim'), import('~/game/enemyAnim'), import('~/game/animsheet')])
  // ?load=<weapon | wornGearMask << 2> picks a legendary loadout for the hero (e.g. 29 = Rootbreaker + all gear)
  bank = who.value === 'hero' ? heroBank(Number(route.query.load || 0)) : enemyBank(who.value as 'slime')
  const all = [...bank.clips.keys()]
  names.value = only.value.length ? all.filter(n => only.value.includes(n)) : all
  if (!names.value.includes(clip.value)) clip.value = names.value[0] ?? 'idle'
  await nextTick()
  for (const n of names.value) {
    const c = bank.clips.get(n)!
    const el = sheets.value[n]
    if (el) drawClipSheet(el, bank, n, angles.value, scale.value)
    info.value[n] = `${c.frames.length} frames · holds ${c.frames.map(f => f.ticks).join('/')} ticks · ${c.loop ? 'loop' : 'one-shot'} · ${(c.total / 60).toFixed(2)} s`
  }
  let t0 = performance.now(), tick = 0
  const loop = (ts: number) => {
    const dt = Math.min(0.05, (ts - t0) / 1000)
    t0 = ts
    tick += dt * 60 * speed.value
    if (spin.value) angle.value = (angle.value + dt * 40) % 360
    const c = bank!.clips.get(clip.value)
    if (c && preview.value) {
      // one-shots pause on their last frame for a beat, then replay
      const span = c.loop ? c.total : c.total + 40
      const f = bank!.at(clip.value, c.loop ? tick : Math.min(tick % span, c.total - 0.01))
      frameLabel.value = `frame ${f.index + 1}/${c.frames.length}`
      drawPreview(preview.value, bank!, f, angle.value, 4)
    }
    raf = requestAnimationFrame(loop)
  }
  raf = requestAnimationFrame(loop)
  ;(window as unknown as { __animReady: boolean }).__animReady = true
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <div class="min-h-screen bg-default p-4 text-sm">
    <ClientOnly>
      <div class="mb-6 flex flex-wrap items-start gap-6">
        <canvas
          ref="preview"
          data-preview
          class="block rounded-md [image-rendering:pixelated]"
        />
        <div class="w-72 space-y-4">
          <h1 class="text-lg font-semibold capitalize">
            {{ who }} animation bench
          </h1>
          <div class="flex flex-wrap gap-1">
            <UButton
              v-for="w in WHO"
              :key="w"
              :to="`/anim?who=${w}`"
              external
              size="xs"
              :variant="w === who ? 'solid' : 'outline'"
              color="neutral"
              class="capitalize"
            >
              {{ w }}
            </UButton>
          </div>
          <UFormField label="Clip">
            <USelect
              v-model="clip"
              :items="names"
              class="w-full"
            />
          </UFormField>
          <UFormField :label="`Angle ${Math.round(angle)}°`">
            <USlider
              v-model="angle"
              :min="0"
              :max="359"
            />
          </UFormField>
          <UFormField :label="`Speed ${speed}x`">
            <USlider
              v-model="speed"
              :min="0.1"
              :max="1"
              :step="0.1"
            />
          </UFormField>
          <USwitch
            v-model="spin"
            label="Turntable"
          />
          <p class="text-muted">
            {{ frameLabel }}
          </p>
        </div>
      </div>
      <section
        v-for="n in names"
        :key="n"
        class="mb-6"
      >
        <h2 class="mb-1 font-mono">
          <span class="font-semibold">{{ n }}</span>
          <span class="ml-3 text-muted">{{ info[n] }}</span>
        </h2>
        <canvas
          :ref="el => setSheet(n, el)"
          :data-clip="n"
          class="block [image-rendering:pixelated]"
        />
      </section>
    </ClientOnly>
  </div>
</template>
