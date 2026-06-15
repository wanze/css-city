<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import type { GameObjectId } from './catalogue'
import { PALETTE } from './catalogue'
import Hud from './components/Hud.vue'
import IsoScene from './components/IsoScene.vue'
import { useCamera } from './composables/useCamera'
import { useGame } from './composables/useGame'
import { useSettings } from './composables/useSettings'
import { useSimulation } from './composables/useSimulation'
import { loadInto, startAutosave } from './persistence/save'

const game = useGame()
const camera = useCamera()
const settings = useSettings()
const sim = useSimulation()
let stopAutosave: (() => void) | undefined

/** Keyboard shortcuts: R/C/I zones, 1–9 tools, X erase, Esc deselect,
 *  Q/E rotate, +/- zoom. */
function onKeydown(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const k = e.key
  const digit = Number(k)
  if (Number.isInteger(digit) && digit >= 1 && digit <= Math.min(9, PALETTE.length)) {
    game.selectTool({ kind: 'place', schemaId: PALETTE[digit - 1] })
  } else if (k === 'r' || k === 'R') {
    game.selectTool({ kind: 'zone', zone: 'residential' })
  } else if (k === 'c' || k === 'C') {
    game.selectTool({ kind: 'zone', zone: 'commercial' })
  } else if (k === 'i' || k === 'I') {
    game.selectTool({ kind: 'zone', zone: 'industrial' })
  } else if (k === 'x' || k === 'X') {
    game.selectTool({ kind: 'erase' })
  } else if (k === 'l' || k === 'L') {
    settings.toggleLandValue()
  } else if (k === 'Escape') {
    game.selectTool(null)
  } else if (k === 'e' || k === 'E') {
    camera.rotateCW()
  } else if (k === 'q' || k === 'Q') {
    camera.rotateCCW()
  } else if (k === '+' || k === '=') {
    camera.zoomIn()
  } else if (k === '-' || k === '_') {
    camera.zoomOut()
  } else {
    return
  }
  e.preventDefault()
}

/** A small starter neighbourhood so a first-time player sees the idea at once. */
function seedDemo() {
  // utility sources feeding a road spine
  game.place('power.plant', 16, 11)
  game.place('water.tower', 16, 21)
  for (let col = 12; col <= 20; col++) game.place('road.straight', 16, col)

  // a mix of residential types lining the road (each 4-adjacent to a road cell)
  const rowTop: GameObjectId[] = ['house.suburban', 'house.cottage', 'house.apartment', 'house.suburban']
  const rowBot: GameObjectId[] = ['house.cottage', 'house.suburban', 'house.cottage', 'house.apartment']
  const houseCols = [13, 15, 17, 19]
  houseCols.forEach((col, i) => {
    game.place(rowTop[i], 15, col)
    game.place(rowBot[i], 17, col)
  })

  // a shop beside the spine (commercial — grows a little once serviced)
  game.place('shop.corner', 15, 12)

  // two short spurs off the spine so the showcase houses below/above are
  // genuinely serviced (power + water reach them) — otherwise they'd decay.
  game.place('road.straight', 15, 16)
  game.place('road.straight', 17, 16)
  game.place('road.straight', 18, 16)
  game.place('road.straight', 14, 16)

  // a couple already grown, so the variety of stages is visible immediately
  const grown = game.place('house.suburban', 19, 16)
  if (grown) grown.level = 6
  const medium = game.place('house.suburban', 13, 16)
  if (medium) medium.level = 3

  // a little greenery and a pond
  for (const [r, c] of [
    [12, 14],
    [20, 19],
    [12, 20],
  ] as const)
    game.place('tree.oak', r, c)
  for (const [r, c] of [
    [12, 18],
    [20, 13],
    [13, 12],
  ] as const)
    game.place('tree.pine', r, c)
  game.place('pond.small', 20, 16)
  game.place('pond.small', 20, 17)

  // a zoning demo: a branch road off the spine flanked by empty R/C/I zones —
  // once the sim runs, buildings appear and grow on them with no manual placing.
  for (let r = 17; r <= 22; r++) game.place('road.straight', r, 14)
  const demoZones = [
    [18, 13, 'residential'],
    [19, 13, 'residential'],
    [20, 13, 'commercial'],
    [21, 13, 'commercial'],
    [18, 15, 'industrial'],
    [19, 15, 'industrial'],
    [20, 15, 'residential'],
    [21, 15, 'commercial'],
  ] as const
  for (const [r, c, z] of demoZones) game.paintZone(z, r, c)
}

onMounted(async () => {
  const loaded = await loadInto()
  if (!loaded) seedDemo()
  sim.refresh()
  sim.start()
  stopAutosave = startAutosave()
  window.addEventListener('keydown', onKeydown)
  // Dev-only console/test handle (dead-code-eliminated from production builds).
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__city = { game, sim }
})

onUnmounted(() => {
  sim.stop()
  stopAutosave?.()
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <main class="app">
    <!-- Sky-only day/night: two gradient layers BEHIND the 3D scene, cross-faded
         by animating opacity (compositor-only). Never overlays the city, so it
         can't force a per-frame recomposite of the object layers. -->
    <div class="sky" :class="{ 'sky--static': !settings.state.dayNight }" aria-hidden="true">
      <div class="sky__day" />
      <div class="sky__night" />
    </div>
    <IsoScene />
    <Hud />
  </main>
</template>

<style scoped>
.sky {
  position: absolute;
  inset: 0;
  z-index: 0;
}
.sky__day,
.sky__night {
  position: absolute;
  inset: 0;
}
.sky__day {
  background: linear-gradient(180deg, var(--c-sky-top) 0%, var(--c-sky-bottom) 70%);
}
.sky__night {
  background: linear-gradient(180deg, #1a2350 0%, #2c3a6e 55%, #46527e 100%);
  opacity: 0;
  /* own compositor layer so the opacity cycle is a pure GPU blend and never
     re-rasterizes the 3D scene behind it. */
  will-change: opacity;
  /* slow, relaxing cycle: day → dusk → night → dawn → day */
  animation: sky-cycle 150s ease-in-out infinite;
}
@keyframes sky-cycle {
  0%,
  100% {
    opacity: 0;
  }
  50% {
    opacity: 1;
  }
}
/* Toggle off (or reduced motion): hold daytime, no animation, zero cost. */
.sky--static .sky__night {
  animation: none;
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .sky__night {
    animation: none;
    opacity: 0;
  }
}
</style>

<style scoped>
.app {
  position: fixed;
  inset: 0;
  overflow: hidden;
}
</style>
