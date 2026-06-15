/* css-city — simulation tick loop (singleton).
 *
 * Every tick: recompute connectivity, apply one growth step, advance elapsed
 * time. Decoupled from render frames (a slow interval, not rAF) — growth is
 * meant to be calm and ambient. Exposes live connectivity so the HUD can show
 * which buildings still need power/water. Shared singleton so the scene and
 * the HUD observe the same connectivity. */

import { getSchema } from '@/catalogue'
import { computeConnectivity, type Connectivity } from '@/sim/connectivity'
import { computeDemand, type Demand } from '@/sim/demand'
import { growStep, planSpawns } from '@/sim/growth'
import { computeLandValue, landValueAt, type LandValueField } from '@/sim/landvalue'
import { ref, shallowRef } from 'vue'
import { useGame } from './useGame'

const TICK_MS = 2500

const connectivity = shallowRef<Connectivity>({
  status: new Map(),
  roads: new Set(),
  poweredRoads: new Set(),
  wateredRoads: new Set(),
  occupied: new Set(),
})
const running = ref(false)
const demand = shallowRef<Demand>({ residential: 0, commercial: 0, industrial: 0 })
const landValue = shallowRef<LandValueField>(new Float64Array(0))
let timer: ReturnType<typeof setInterval> | undefined

export function useSimulation() {
  const game = useGame()

  function tick() {
    const s = game.rawState
    const conn = computeConnectivity(s.objects, getSchema)
    connectivity.value = conn
    const dem = computeDemand(s.objects, getSchema)
    demand.value = dem
    const land = computeLandValue(s.objects, s.cols, s.rows, getSchema)
    landValue.value = land
    const landAt = (row: number, col: number) => landValueAt(land, row, col, s.cols)

    // 1. spawn new buildings on serviced, empty zoned cells the city wants…
    const spawns = planSpawns(s.zones, conn, s.cols, s.rows, dem, s.demandEnabled)
    for (const sp of spawns) game.place(sp.schemaId, sp.row, sp.col)

    // 2. …then advance growth/decay; vacate lots that fully decayed.
    const { removed } = growStep(s.objects, conn, getSchema, dem, landAt, s.demandEnabled)
    if (removed.length) {
      const gone = new Set(removed)
      s.objects = s.objects.filter((o) => !gone.has(o.id))
    }
    s.elapsed += TICK_MS / 1000
  }

  function start() {
    if (running.value) return
    running.value = true
    tick() // immediate first pass so connectivity is populated at once
    timer = setInterval(tick, TICK_MS)
  }

  function stop() {
    running.value = false
    if (timer) clearInterval(timer)
    timer = undefined
  }

  /** Recompute derived fields now without advancing growth (e.g. after edits). */
  function refresh() {
    const s = game.rawState
    connectivity.value = computeConnectivity(s.objects, getSchema)
    demand.value = computeDemand(s.objects, getSchema)
    landValue.value = computeLandValue(s.objects, s.cols, s.rows, getSchema)
  }

  return { connectivity, demand, landValue, running, start, stop, refresh, tickMs: TICK_MS }
}
