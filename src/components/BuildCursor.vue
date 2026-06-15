<script setup lang="ts">
/* css-city — the single build-cursor quad at the hovered cell.
 *
 * Split out of IsoScene on purpose: the hovered cell changes on every pointer
 * move, and keeping that reactivity here means only this one tiny element
 * re-renders — the depth-sorted object tree (hundreds of nodes) is never
 * re-diffed just because the cursor moved. */
import { useGame } from '@/composables/useGame'
import { computed } from 'vue'

const game = useGame()

const hasTool = computed(() => game.state.tool !== null)
const cursorStyle = computed(() => {
  const h = game.state.hovered
  if (!h) return undefined
  // Position with transform (compositor-only), NOT left/top: the cursor lives
  // inside the preserve-3d ground, so animating a layout property would force a
  // full re-layout + re-raster of the entire scene every frame. translate3d on
  // its own promoted layer moves it without touching the rest of the 3D context.
  return { transform: `translate3d(calc(var(--tile) * ${h.col}), calc(var(--tile) * ${h.row}), 0.5px)` }
})
const cursorBlocked = computed(() => {
  const h = game.state.hovered
  const t = game.state.tool
  if (!h || !t || t.kind !== 'place') return false
  return !game.canPlace(t.schemaId, h.row, h.col)
})
</script>

<template>
  <div v-if="hasTool && cursorStyle" class="iso-cursor" :class="{ 'is-blocked': cursorBlocked }" :style="cursorStyle" />
</template>
