<script setup lang="ts">
import { DEFAULT_FEEL, type FeelSettings } from '~/game/feel'

const s = defineModel<FeelSettings>({ required: true })

type BoolKey = { [K in keyof FeelSettings]: FeelSettings[K] extends boolean ? K : never }[keyof FeelSettings]
type NumKey = { [K in keyof FeelSettings]: FeelSettings[K] extends number ? K : never }[keyof FeelSettings]

const impact: { key: BoolKey, label: string, hint: string }[] = [
  { key: 'hitStop', label: 'Hit stop', hint: 'Freeze game time on impact' },
  { key: 'impactFrames', label: 'Impact frames', hint: 'Two-tone silhouette frame on big hits' },
  { key: 'flash', label: 'Hit flash', hint: 'Target flashes white' },
  { key: 'knockback', label: 'Knockback', hint: 'Shove along the hit normal' },
  { key: 'squash', label: 'Squash & stretch', hint: 'Slice spacing pops 0.7 → 1.3' },
  { key: 'smear', label: 'Sword smear', hint: '2–3 frame arc' },
  { key: 'particles', label: 'Particles', hint: 'Sparks, chunks, dust, leaves' },
  { key: 'damageNumbers', label: 'Damage numbers', hint: '' },
  { key: 'zoomPunch', label: 'Zoom punch', hint: 'On kills and finishers' },
  { key: 'charge', label: 'Charge attack', hint: 'Hold attack: L1 / L2 / L3 release' }
]

const sliders: { key: NumKey, label: string, min: number, max: number, step: number, unit: string, scale?: number }[] = [
  { key: 'hitStopMedMs', label: 'Hit stop · hit', min: 0, max: 100, step: 5, unit: 'ms' },
  { key: 'hitStopLargeMs', label: 'Hit stop · kill', min: 0, max: 150, step: 5, unit: 'ms' },
  { key: 'shake', label: 'Screen shake', min: 0, max: 1, step: 0.05, unit: '%', scale: 100 },
  { key: 'coyoteMs', label: 'Coyote time', min: 0, max: 250, step: 10, unit: 'ms' },
  { key: 'bufferMs', label: 'Input buffer', min: 0, max: 300, step: 10, unit: 'ms' },
  { key: 'comboGraceMs', label: 'Combo grace', min: 0, max: 300, step: 10, unit: 'ms' },
  { key: 'chargeScale', label: 'Charge time', min: 0.25, max: 2, step: 0.05, unit: '%', scale: 100 }
]

function allOff() {
  for (const it of impact) s.value[it.key] = false
  s.value.shake = 0
  s.value.coyoteMs = 0
  s.value.bufferMs = 0
  s.value.comboGraceMs = 0
}
function reset() {
  Object.assign(s.value, DEFAULT_FEEL)
}
</script>

<template>
  <UCard
    data-feel-panel
    class="rpg-window"
    :ui="{ header: 'px-4 py-3 sm:px-4', body: 'px-4 py-3 sm:px-4 sm:py-3 space-y-4' }"
  >
    <template #header>
      <div class="flex items-center justify-between gap-2">
        <h2 class="font-pixel text-[11px] tracking-wider text-gold">
          FEEL LAB
        </h2>
        <div class="flex gap-1">
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            label="All off"
            @click="allOff"
          />
          <UButton
            size="xs"
            color="primary"
            variant="soft"
            label="Defaults"
            @click="reset"
          />
        </div>
      </div>
    </template>

    <section class="space-y-2">
      <p class="panel-label">
        Impact
      </p>
      <div
        v-for="it in impact"
        :key="it.key"
        class="flex items-center justify-between gap-3"
      >
        <div class="min-w-0">
          <p class="text-sm leading-tight">
            {{ it.label }}
          </p>
          <p
            v-if="it.hint"
            class="truncate text-[11px] leading-tight text-muted"
          >
            {{ it.hint }}
          </p>
        </div>
        <USwitch
          v-model="s[it.key]"
          size="sm"
          :aria-label="it.label"
        />
      </div>
    </section>

    <USeparator />

    <section class="space-y-3">
      <p class="panel-label">
        Timing
      </p>
      <div
        v-for="sl in sliders"
        :key="sl.key"
        class="space-y-1.5"
      >
        <div class="flex justify-between text-sm">
          <span>{{ sl.label }}</span>
          <span class="font-mono text-xs text-gold">{{ Math.round(s[sl.key] * (sl.scale ?? 1)) }}{{ sl.unit }}</span>
        </div>
        <USlider
          v-model="s[sl.key]"
          :min="sl.min"
          :max="sl.max"
          :step="sl.step"
          size="sm"
          :aria-label="sl.label"
        />
      </div>
    </section>

    <USeparator />

    <section class="space-y-2">
      <p class="panel-label">
        Lens
      </p>
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm leading-tight">
            Slow-mo 0.25×
          </p>
          <p class="text-[11px] leading-tight text-muted">
            Scales game time only
          </p>
        </div>
        <USwitch
          v-model="s.slowMo"
          size="sm"
          aria-label="Slow motion"
        />
      </div>
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm leading-tight">
            Reduce flashing
          </p>
          <p class="text-[11px] leading-tight text-muted">
            Tints replace white flashes
          </p>
        </div>
        <USwitch
          v-model="s.reduceFlashing"
          size="sm"
          aria-label="Reduce flashing"
        />
      </div>
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm leading-tight">
            Feel readouts
          </p>
          <p class="text-[11px] leading-tight text-muted">
            Coyote / buffer / stop pops in-game
          </p>
        </div>
        <USwitch
          v-model="s.feelDebug"
          size="sm"
          aria-label="Feel readouts"
        />
      </div>
    </section>
  </UCard>
</template>
