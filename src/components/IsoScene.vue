<script setup lang="ts">
/* css-city — the isometric scene: tilted ground plane, objects, build cursor.
 *
 * The ground is a SINGLE element (not 1024 tiles): its CSS background draws the
 * tile grid, and cell picking uses the pointer's element-local coordinates
 * (offsetX/offsetY) which the browser already inverse-projects through the 3D
 * transform. One stable hit-target → no cursor flicker, no seams, O(1) hover,
 * and ~1000 fewer DOM nodes.
 *
 * Render order (painter's algorithm): objects are depth-sorted back-to-front so
 * DOM order = paint order (z-index is unreliable inside preserve-3d). Object
 * wrappers all sit at z=0, so they are coplanar and the browser falls back to
 * DOM order for them — which is exactly the order we control. */
import type { PlacedObject } from '@/catalogue'
import { getSchema } from '@/catalogue'
import { useCamera } from '@/composables/useCamera'
import { useGame } from '@/composables/useGame'
import { useSettings } from '@/composables/useSettings'
import { useSimulation } from '@/composables/useSimulation'
import { depthKey } from '@/sim/grid'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import BuildCursor from './BuildCursor.vue'
import GameObject from './GameObject.vue'

const game = useGame()
const camera = useCamera()
const settings = useSettings()
const sim = useSimulation()

const cols = game.state.cols
const rows = game.state.rows

const groundEl = ref<HTMLElement | null>(null)

// Objects sorted back-to-front for the current camera orientation.
const sortedObjects = computed(() => {
  const orient = camera.state.orientation
  return game.state.objects
    .map((o) => {
      const fp = game.footprintOf(o.schemaId, o.orientation)
      return { o, depth: depthKey(o.row, o.col, fp.w, fp.h, rows, cols, orient) }
    })
    .sort((a, b) => a.depth - b.depth)
})

// Road auto-tiling: set of road cells, and a per-road neighbour bitmask
// (N=1,E=2,S=4,W=8) used to draw connecting lane markings.
const roadCells = computed(() => {
  const s = new Set<string>()
  for (const o of game.state.objects) {
    if (getSchema(o.schemaId).category === 'road') s.add(`${o.row},${o.col}`)
  }
  return s
})
function roadMaskFor(o: PlacedObject): number | null {
  if (getSchema(o.schemaId).category !== 'road') return null
  const has = (r: number, c: number) => roadCells.value.has(`${r},${c}`)
  return (
    (has(o.row - 1, o.col) ? 1 : 0) |
    (has(o.row, o.col + 1) ? 2 : 0) |
    (has(o.row + 1, o.col) ? 4 : 0) |
    (has(o.row, o.col - 1) ? 8 : 0)
  )
}

// Zone + land-value tints are flat, static, pointer-transparent decals on the
// ground plane. Rather than one DOM node per cell (up to cols*rows nodes that
// the compositor must re-blend every frame day/night animates), each layer is a
// SINGLE tile-sized element whose box-shadow list paints one coloured quad per
// cell — N nodes → 1, at the cost of rebuilding a shadow string when the map
// changes (cheap, and only on edit / overlay-tick, never per frame).
const ZONE_TINT: Record<string, string> = {
  residential: 'var(--c-zone-r)',
  commercial: 'var(--c-zone-c)',
  industrial: 'var(--c-zone-i)',
}
/** A `<x> <y> 0 0 <color>` shadow that drops a tile-sized quad at cell (row,col). */
function cellShadow(row: number, col: number, color: string): string {
  return `calc(var(--tile) * ${col}) calc(var(--tile) * ${row}) 0 0 ${color}`
}
const zoneShadow = computed(() => {
  const z = game.state.zones
  const parts: string[] = []
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const zone = z[row * cols + col]
      if (zone) parts.push(cellShadow(row, col, `color-mix(in srgb, ${ZONE_TINT[zone]} 34%, transparent)`))
    }
  }
  return parts.length ? parts.join(', ') : null
})

// Land-value overlay (toggle): green = desirable, red = blighted, above a
// deadband around neutral. Same single-node box-shadow treatment.
const LV_THRESHOLD = 0.06
const landShadow = computed(() => {
  if (!settings.state.showLandValue) return null
  const field = sim.landValue.value
  const parts: string[] = []
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const v = field[row * cols + col] ?? 0
      if (Math.abs(v) < LV_THRESHOLD) continue
      const base = v > 0 ? 'var(--c-lv-good)' : 'var(--c-lv-bad)'
      const alpha = Math.round(Math.min(1, Math.abs(v)) * 55)
      parts.push(cellShadow(row, col, `color-mix(in srgb, ${base} ${alpha}%, transparent)`))
    }
  }
  return parts.length ? parts.join(', ') : null
})

const hasTool = computed(() => game.state.tool !== null)

// ---- Pointer handling: pick the cell from ground-local coordinates ----
const painting = ref(false)
let lastCell = ''

/** Tile size in untransformed layout px (token- & zoom-independent). Cached:
 *  reading clientWidth per pointer-move forces a synchronous layout of the whole
 *  3D tree (layout thrash on a busy map). It only changes on resize. */
let tileSize = 48
function measureTile(): void {
  const el = groundEl.value
  if (el) tileSize = el.clientWidth / cols
}
let resizeObserver: ResizeObserver | undefined

function cellFromEvent(e: PointerEvent): { row: number; col: number } | null {
  const col = Math.floor(e.offsetX / tileSize)
  const row = Math.floor(e.offsetY / tileSize)
  if (row < 0 || col < 0 || row >= rows || col >= cols) return null
  return { row, col }
}

// ---- Pan vs paint ----
const spaceDown = ref(false)
const panning = ref(false)

/** A pointerdown should pan (not paint) with middle mouse, Space held, or when
 *  no build tool is active. Otherwise it paints. */
function shouldPan(e: PointerEvent): boolean {
  return e.button === 1 || spaceDown.value || game.state.tool === null
}

const canPan = computed(() => spaceDown.value || game.state.tool === null)

function onPointerMove(e: PointerEvent) {
  if (panning.value) {
    camera.panBy(e.movementX, e.movementY)
    return
  }
  const cell = cellFromEvent(e)
  game.setHovered(cell)
  if (painting.value && cell) {
    const key = `${cell.row},${cell.col}`
    if (key !== lastCell) {
      lastCell = key
      game.applyTool(cell.row, cell.col)
    }
  }
}

function onPointerDown(e: PointerEvent) {
  if (shouldPan(e)) {
    panning.value = true
    groundEl.value?.setPointerCapture(e.pointerId)
    e.preventDefault()
    return
  }
  const cell = cellFromEvent(e)
  if (!cell || !game.state.tool) return
  painting.value = true
  lastCell = `${cell.row},${cell.col}`
  game.applyTool(cell.row, cell.col)
}

function endGesture(e?: PointerEvent) {
  if (panning.value && e) groundEl.value?.releasePointerCapture(e.pointerId)
  panning.value = false
  painting.value = false
  lastCell = ''
}

function onPointerLeave() {
  game.setHovered(null)
  if (!panning.value) endGesture()
}

function onWheel(e: WheelEvent) {
  camera.zoomBy(-e.deltaY * 0.0012)
}

// Track Space to allow pan-while-building (and prevent it scrolling the page).
function onKeyDown(e: KeyboardEvent) {
  if (e.code === 'Space') {
    spaceDown.value = true
    e.preventDefault()
  }
}
function onKeyUp(e: KeyboardEvent) {
  if (e.code === 'Space') spaceDown.value = false
}
onMounted(() => {
  measureTile()
  if (groundEl.value) {
    resizeObserver = new ResizeObserver(measureTile)
    resizeObserver.observe(groundEl.value)
  }
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
})
onUnmounted(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
})
</script>

<template>
  <div class="iso-scene" :style="camera.worldStyle.value" @wheel.prevent="onWheel">
    <div class="iso-world" :class="{ 'is-gesturing': camera.gesturing.active }">
      <div
        ref="groundEl"
        class="iso-ground"
        :class="{ 'has-tool': hasTool, 'can-pan': canPan, 'is-panning': panning }"
        @pointermove="onPointerMove"
        @pointerdown="onPointerDown"
        @pointerup="endGesture"
        @pointercancel="endGesture"
        @pointerleave="onPointerLeave"
        @contextmenu.prevent
      >
        <!-- Zone tints: one node, one box-shadow quad per zoned cell, below objects -->
        <div v-if="zoneShadow" class="iso-decal iso-decal--zone" :style="{ boxShadow: zoneShadow }" />

        <!-- Land-value overlay (toggle): one node, slightly above zone tints -->
        <div v-if="landShadow" class="iso-decal iso-decal--landvalue" :style="{ boxShadow: landShadow }" />

        <!-- Depth-sorted objects above the ground -->
        <GameObject
          v-for="entry in sortedObjects"
          :key="entry.o.id"
          :object="entry.o"
          :road-mask="roadMaskFor(entry.o)"
        />
      </div>
    </div>

    <!-- Build cursor in its OWN 3D layer, mirroring the camera transform. A
         preserve-3d context re-rasters wholesale on any descendant change, so the
         cursor must live OUTSIDE the scene's context — here moving it only
         re-rasters this near-empty layer, never the thousands of object faces. -->
    <div class="iso-cursor-layer" :class="{ 'is-gesturing': camera.gesturing.active }">
      <BuildCursor />
    </div>
  </div>
</template>
