<script setup lang="ts">
useHead({
  meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
  link: [{ rel: 'icon', href: '/favicon.ico' }],
  htmlAttrs: { lang: 'en' }
})

const title = 'Stackblade'
const description = 'A sprite-stacked forest action RPG and game-feel lab: hit stop, impact frames, coyote time.'
useSeoMeta({ title, description, ogTitle: title, ogDescription: description })
</script>

<template>
  <UApp>
    <header class="mx-auto flex w-full max-w-[1500px] flex-wrap items-end justify-between gap-3 px-4 pt-6">
      <div>
        <h1 class="title-glow font-pixel text-2xl text-gold sm:text-3xl">
          STACKBLADE
        </h1>
        <p class="mt-2 font-display text-base italic text-toned">
          A sprite-stacked forest skirmish, and a laboratory for game feel
        </p>
      </div>
      <p class="font-pixel text-[9px] leading-relaxed text-dusk">
        HIT STOP · IMPACT FRAMES · COYOTE TIME
      </p>
    </header>
    <UMain class="min-h-0">
      <NuxtPage />
    </UMain>
  </UApp>
</template>
