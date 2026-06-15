<script setup lang="ts">
/* css-city — flat 2D HUD overlay (build palette, camera, stats).
 * Lives above the 3D scene so all text stays crisp (never on a tilted face). */
import type { GameObjectId, ZoneKind } from '@/catalogue'
import { PALETTE, getSchema } from '@/catalogue'
import { useCamera } from '@/composables/useCamera'
import { useFps } from '@/composables/useFps'
import { useGame, type Tool } from '@/composables/useGame'
import { useSettings } from '@/composables/useSettings'
import { useSimulation } from '@/composables/useSimulation'
import { computed } from 'vue'

const game = useGame()
const camera = useCamera()
const settings = useSettings()
const sim = useSimulation()
const { fps } = useFps()

interface PaletteItem {
  schemaId: GameObjectId
  name: string
  swatch: string
}
const items = computed<PaletteItem[]>(() =>
  PALETTE.map((id) => {
    const s = getSchema(id)
    // use the most-grown stage's top color for a richer swatch
    const stage = s.stages[s.stages.length - 1]
    return { schemaId: id, name: s.name, swatch: stage.faces.top.fill }
  }),
)

interface ZoneItem {
  zone: ZoneKind
  name: string
  tint: string
  key: string
}
const zoneItems: ZoneItem[] = [
  { zone: 'residential', name: 'Residential', tint: 'var(--c-zone-r)', key: 'R' },
  { zone: 'commercial', name: 'Commercial', tint: 'var(--c-zone-c)', key: 'C' },
  { zone: 'industrial', name: 'Industrial', tint: 'var(--c-zone-i)', key: 'I' },
]

function isActivePlace(id: string): boolean {
  return game.state.tool?.kind === 'place' && game.state.tool.schemaId === id
}
function isActiveZone(zone: ZoneKind): boolean {
  return game.state.tool?.kind === 'zone' && game.state.tool.zone === zone
}
const isErase = computed(() => game.state.tool?.kind === 'erase')

function pick(tool: Tool) {
  // toggle off if re-clicking the active tool
  const cur = game.state.tool
  const same =
    (tool?.kind === 'place' && cur?.kind === 'place' && cur.schemaId === tool.schemaId) ||
    (tool?.kind === 'zone' && cur?.kind === 'zone' && cur.zone === tool.zone) ||
    (tool?.kind === 'erase' && cur?.kind === 'erase')
  game.selectTool(same ? null : tool)
}

// ---- stats ----
const residential = computed(() => game.state.objects.filter((o) => getSchema(o.schemaId).category === 'residential'))
const population = computed(() =>
  // crude "population": sum of growth levels across houses
  residential.value.reduce((sum, o) => sum + o.level, 0),
)
const needsUtility = computed(() => {
  let n = 0
  for (const o of residential.value) {
    const s = sim.connectivity.value.status.get(o.id)
    if (!s || !s.power || !s.water) n++
  }
  return n
})

const zonedCount = computed(() => game.state.zones.reduce((n, z) => (z ? n + 1 : n), 0))

// ---- RCI demand meter (classic SimCity-style indicator) ----
const DEMAND_SCALE = 8 // raw demand magnitude that maps to a full bar
const rciBars = computed(() => {
  const d = sim.demand.value
  const defs = [
    { zone: 'residential' as const, label: 'R', tint: 'var(--c-zone-r)', value: d.residential },
    { zone: 'commercial' as const, label: 'C', tint: 'var(--c-zone-c)', value: d.commercial },
    { zone: 'industrial' as const, label: 'I', tint: 'var(--c-zone-i)', value: d.industrial },
  ]
  return defs.map((b) => {
    const norm = Math.max(-1, Math.min(1, b.value / DEMAND_SCALE))
    return {
      ...b,
      positive: norm >= 0,
      // half-height percentage of the track (fills up for +, down for −)
      pct: `${Math.round(Math.abs(norm) * 50)}%`,
    }
  })
})

const elapsed = computed(() => {
  const total = Math.floor(game.state.elapsed)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
})

const demandEnabled = computed(() => game.state.demandEnabled)
function toggleDemand() {
  game.setDemandEnabled(!game.state.demandEnabled)
}

function clearCity() {
  if (confirm('Clear the whole city?')) {
    game.reset()
    sim.refresh()
  }
}
</script>

<template>
  <div class="hud">
    <!-- Top-left: identity + stats -->
    <section class="hud-panel hud-stats">
      <h1 class="hud-title">css-city</h1>
      <dl class="stat-grid">
        <dt>Houses</dt>
        <dd>{{ residential.length }}</dd>
        <dt>Population</dt>
        <dd>{{ population }}</dd>
        <dt>Zoned cells</dt>
        <dd>{{ zonedCount }}</dd>
        <dt>Needs power/water</dt>
        <dd :class="{ warn: needsUtility > 0 }">{{ needsUtility }}</dd>
        <dt>Time</dt>
        <dd>{{ elapsed }}</dd>
      </dl>

      <!-- RCI demand: bars rise for "wants more", drop for "oversupplied". -->
      <div
        class="rci"
        :class="{ 'rci--off': !demandEnabled }"
        :title="
          demandEnabled
            ? 'Demand — balance R/C/I to keep the city growing'
            : 'Demand off — anything serviced grows freely'
        "
      >
        <div v-for="b in rciBars" :key="b.zone" class="rci-col">
          <div class="rci-track">
            <span
              class="rci-fill"
              :class="b.positive ? 'is-up' : 'is-down'"
              :style="{ height: b.pct, background: b.positive ? b.tint : 'var(--c-rci-low)' }"
            />
          </div>
          <span class="rci-label" :style="{ color: b.tint }">{{ b.label }}</span>
        </div>
        <span v-if="!demandEnabled" class="rci-off-tag">off</span>
      </div>
    </section>

    <!-- Top-right: camera + sim controls -->
    <section class="hud-panel hud-camera">
      <div class="btn-row">
        <button class="icon-btn" title="Rotate left" @click="camera.rotateCCW()">⟲</button>
        <button class="icon-btn" title="Rotate right" @click="camera.rotateCW()">⟳</button>
      </div>
      <div class="btn-row">
        <button class="icon-btn" title="Zoom out" @click="camera.zoomOut()">−</button>
        <button class="icon-btn" title="Zoom in" @click="camera.zoomIn()">＋</button>
      </div>
      <button class="text-btn" @click="camera.reset()">Reset view</button>
      <button class="text-btn" @click="sim.running.value ? sim.stop() : sim.start()">
        {{ sim.running.value ? '⏸ Pause growth' : '▶ Resume growth' }}
      </button>
      <button
        class="text-btn"
        :title="demandEnabled ? 'Buildings grow only where R/C/I demand is positive' : 'Anything serviced grows freely'"
        @click="toggleDemand()"
      >
        {{ demandEnabled ? '📊 Demand: on' : '📊 Demand: off' }}
      </button>
      <button class="text-btn" @click="settings.toggleDayNight()">
        {{ settings.state.dayNight ? '🌙 Day/night: on' : '☀ Day/night: off' }}
      </button>
      <button class="text-btn" @click="settings.toggleLandValue()">
        {{ settings.state.showLandValue ? '🗺 Land value: on' : '🗺 Land value: off' }}
      </button>
    </section>

    <!-- Bottom-center: build palette -->
    <section class="hud-panel hud-palette">
      <button
        v-for="zi in zoneItems"
        :key="zi.zone"
        class="tool tool-zone"
        :class="{ active: isActiveZone(zi.zone) }"
        :title="`Zone ${zi.name} (${zi.key})`"
        @click="pick({ kind: 'zone', zone: zi.zone })"
      >
        <span class="tool-swatch tool-swatch--zone" :style="{ background: zi.tint }">{{ zi.key }}</span>
        <span class="tool-name">{{ zi.name }}</span>
      </button>
      <span class="tool-sep" aria-hidden="true" />
      <button
        v-for="it in items"
        :key="it.schemaId"
        class="tool"
        :class="{ active: isActivePlace(it.schemaId) }"
        @click="pick({ kind: 'place', schemaId: it.schemaId })"
      >
        <span class="tool-swatch" :style="{ background: it.swatch }" />
        <span class="tool-name">{{ it.name }}</span>
      </button>
      <button class="tool tool-erase" :class="{ active: isErase }" @click="pick({ kind: 'erase' })">
        <span class="tool-swatch erase">✕</span>
        <span class="tool-name">Erase</span>
      </button>
      <button class="tool tool-clear" @click="clearCity">
        <span class="tool-name">Clear</span>
      </button>
    </section>

    <!-- Bottom-right: frame-rate meter -->
    <div class="hud-fps" title="Frames per second">
      <span class="hud-fps-value">{{ fps }}</span> fps
    </div>

    <p v-if="demandEnabled" class="hud-hint">
      Paint <b>zones</b> (R/C/I) and service them with <b>roads</b>, <b>power</b> &amp; <b>water</b>. Keep the
      <b>R/C/I demand</b> bars balanced — jobs draw residents, residents draw shops — and the city grows itself.
    </p>
    <p v-else class="hud-hint">
      Paint <b>zones</b> (R/C/I) and service them with <b>roads</b>, <b>power</b> &amp; <b>water</b>. With
      <b>demand off</b>, anything serviced grows freely — no balancing needed.
    </p>
  </div>
</template>

<style scoped>
.hud {
  position: absolute;
  inset: 0;
  pointer-events: none; /* let the scene receive pointer events by default */
  z-index: 10;
}

.hud-panel {
  position: absolute;
  pointer-events: auto; /* but panels are interactive */
  /* Solid-ish panel — no backdrop-filter: a backdrop blur re-runs every frame
     the 3D scene behind it repaints, which tanked the framerate as the city
     filled in. A near-opaque background reads the same and costs nothing. */
  background: var(--c-panel);
  border: 1px solid var(--c-panel-border);
  border-radius: var(--radius);
  box-shadow: var(--shadow-panel);
  padding: 12px 14px;
}

.hud-stats {
  top: 16px;
  left: 16px;
  min-width: 168px;
}
.hud-title {
  margin: 0 0 8px;
  font-size: var(--fs-lg);
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--c-accent);
}
.stat-grid {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px 12px;
  margin: 0;
  font-size: var(--fs-sm);
}
.stat-grid dt {
  color: var(--c-text-muted);
}
.stat-grid dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  text-align: right;
}
.stat-grid dd.warn {
  color: #c2603f;
}

/* ---- RCI demand meter ---- */
.rci {
  display: flex;
  justify-content: space-around;
  gap: 8px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--c-panel-border);
}
.rci-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  flex: 1;
}
.rci-track {
  position: relative;
  width: 100%;
  height: 38px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--c-text) 8%, transparent);
  /* faint centre axis: zero-demand line */
  background-image: linear-gradient(var(--c-panel-border), var(--c-panel-border));
  background-size: 100% 1px;
  background-position: center;
  background-repeat: no-repeat;
}
.rci-fill {
  position: absolute;
  left: 2px;
  right: 2px;
  border-radius: 3px;
  transition: height var(--t-hover) ease;
}
.rci-fill.is-up {
  bottom: 50%;
}
.rci-fill.is-down {
  top: 50%;
}
.rci-label {
  font-size: 11px;
  font-weight: 800;
}
/* Demand off: the meter is informational only, so fade it and tag it. */
.rci--off {
  position: relative;
  opacity: 0.4;
}
.rci-off-tag {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--c-text-muted);
  pointer-events: none;
}

.hud-camera {
  top: 16px;
  right: 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.btn-row {
  display: flex;
  gap: 6px;
}

.icon-btn {
  width: 38px;
  height: 38px;
  font-size: 18px;
  line-height: 1;
  border-radius: var(--radius-sm);
  border: 1px solid var(--c-panel-border);
  background: white;
  color: var(--c-text);
  cursor: pointer;
  transition:
    background var(--t-hover) ease,
    transform var(--t-hover) ease;
}
.icon-btn:hover {
  background: var(--c-accent-soft);
}
.icon-btn:active {
  transform: translateY(1px);
}
.text-btn {
  font-size: var(--fs-sm);
  padding: 7px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--c-panel-border);
  background: white;
  color: var(--c-text);
  cursor: pointer;
  transition: background var(--t-hover) ease;
}
.text-btn:hover {
  background: var(--c-accent-soft);
}

.hud-palette {
  bottom: 22px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: 8px;
  padding: 10px;
}
.tool {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 66px;
  padding: 8px 6px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  background: transparent;
  color: var(--c-text);
  cursor: pointer;
  transition:
    background var(--t-hover) ease,
    border-color var(--t-hover) ease;
}
.tool:hover {
  background: var(--c-accent-soft);
}
.tool.active {
  border-color: var(--c-accent);
  background: var(--c-accent-soft);
}
.tool-swatch {
  width: 30px;
  height: 30px;
  border-radius: 7px;
  box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.18);
  display: grid;
  place-items: center;
  font-size: 15px;
  color: white;
}
.tool-swatch.erase {
  background: #e2e6ea;
  color: #8a96a0;
  box-shadow: none;
}
.tool-swatch--zone {
  font-weight: 800;
  font-size: 14px;
  text-shadow: 0 1px 1px rgba(0, 0, 0, 0.25);
}
.tool-sep {
  width: 1px;
  align-self: stretch;
  margin: 4px 2px;
  background: var(--c-panel-border);
}
.tool-name {
  font-size: 11px;
  font-weight: 600;
}
.tool-clear {
  justify-content: center;
  color: var(--c-text-muted);
}

.hud-hint {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  margin: 0;
  padding: 6px 12px;
  text-align: center;
  font-size: 11px;
  color: var(--c-text-muted);
  pointer-events: none;
}
.hud-hint b {
  color: var(--c-text);
}

.hud-fps {
  position: absolute;
  right: 16px;
  bottom: 26px;
  pointer-events: none;
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  background: var(--c-panel);
  border: 1px solid var(--c-panel-border);
  box-shadow: var(--shadow-panel);
  font-size: 11px;
  color: var(--c-text-muted);
  font-variant-numeric: tabular-nums;
}
.hud-fps-value {
  font-weight: 700;
  color: var(--c-text);
}
</style>
