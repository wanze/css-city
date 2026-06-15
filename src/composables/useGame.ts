/* css-city — reactive game store (singleton).
 *
 * Holds the map (terrain + placed objects), the current build tool, and the
 * hovered cell. Pure state + mutations; simulation and persistence layer on
 * top via other composables. */

import type { GameObjectId, PlacedObject, SaveGame, TerrainKind, ZoneKind } from '@/catalogue'
import { getSchema } from '@/catalogue'
import { idx, inBounds } from '@/sim/grid'
import { computed, reactive, readonly } from 'vue'

const COLS = 32
const ROWS = 32

export type Tool =
  | { kind: 'place'; schemaId: GameObjectId }
  | { kind: 'zone'; zone: ZoneKind }
  | { kind: 'erase' }
  | null

interface GameState {
  cols: number
  rows: number
  terrain: TerrainKind[]
  zones: (ZoneKind | null)[]
  objects: PlacedObject[]
  tool: Tool
  hovered: { row: number; col: number } | null
  elapsed: number
  /** When false, RCI demand is ignored — anything serviced grows freely (sandbox). */
  demandEnabled: boolean
}

function freshTerrain(cols: number, rows: number): TerrainKind[] {
  return new Array<TerrainKind>(cols * rows).fill('grass')
}

function freshZones(cols: number, rows: number): (ZoneKind | null)[] {
  return new Array<ZoneKind | null>(cols * rows).fill(null)
}

const state = reactive<GameState>({
  cols: COLS,
  rows: ROWS,
  terrain: freshTerrain(COLS, ROWS),
  zones: freshZones(COLS, ROWS),
  objects: [],
  tool: null,
  hovered: null,
  elapsed: 0,
  demandEnabled: true,
})

let nextId = 1
function makeId(): string {
  return `o${nextId++}`
}

/** Footprint dimensions accounting for quarter-turn orientation. */
function footprintOf(schemaId: GameObjectId, orientation: number): { w: number; h: number } {
  const fp = getSchema(schemaId).footprint
  return orientation & 1 ? { w: fp.h, h: fp.w } : { w: fp.w, h: fp.h }
}

/** Map of "row,col" → object id for every occupied cell. */
const occupancy = computed(() => {
  const map = new Map<string, string>()
  for (const o of state.objects) {
    const { w, h } = footprintOf(o.schemaId, o.orientation)
    for (let dr = 0; dr < h; dr++) {
      for (let dc = 0; dc < w; dc++) {
        map.set(`${o.row + dr},${o.col + dc}`, o.id)
      }
    }
  }
  return map
})

function terrainAt(row: number, col: number): TerrainKind {
  return state.terrain[idx(row, col, state.cols)]
}

function zoneAt(row: number, col: number): ZoneKind | null {
  return state.zones[idx(row, col, state.cols)] ?? null
}

/** Paint a zone onto a land cell (water can't be zoned). */
function paintZone(zone: ZoneKind, row: number, col: number): boolean {
  if (!inBounds(row, col, state.rows, state.cols)) return false
  if (terrainAt(row, col) !== 'grass') return false
  state.zones[idx(row, col, state.cols)] = zone
  return true
}

function clearZone(row: number, col: number): boolean {
  if (!inBounds(row, col, state.rows, state.cols)) return false
  const i = idx(row, col, state.cols)
  if (state.zones[i] == null) return false
  state.zones[i] = null
  return true
}

function canPlace(schemaId: GameObjectId, row: number, col: number, orientation = 0): boolean {
  const schema = getSchema(schemaId)
  const { w, h } = footprintOf(schemaId, orientation)
  const allowed = schema.placement?.onTerrain
  for (let dr = 0; dr < h; dr++) {
    for (let dc = 0; dc < w; dc++) {
      const r = row + dr
      const c = col + dc
      if (!inBounds(r, c, state.rows, state.cols)) return false
      if (occupancy.value.has(`${r},${c}`)) return false
      if (allowed && !allowed.includes(terrainAt(r, c))) return false
    }
  }
  return true
}

function place(schemaId: GameObjectId, row: number, col: number, orientation = 0): PlacedObject | null {
  if (!canPlace(schemaId, row, col, orientation)) return null
  const obj: PlacedObject = { id: makeId(), schemaId, row, col, orientation, level: 0, decay: 0 }
  state.objects.push(obj)
  return obj
}

function objectIdAt(row: number, col: number): string | undefined {
  return occupancy.value.get(`${row},${col}`)
}

function removeAt(row: number, col: number): boolean {
  const id = objectIdAt(row, col)
  if (!id) return false
  const i = state.objects.findIndex((o) => o.id === id)
  if (i === -1) return false
  state.objects.splice(i, 1)
  return true
}

/** Apply the active tool at a cell (called on tile click). */
function applyTool(row: number, col: number): void {
  if (!state.tool) return
  if (state.tool.kind === 'erase') {
    // Bulldozer: clear the building first; on bare land, clear the zone.
    if (!removeAt(row, col)) clearZone(row, col)
  } else if (state.tool.kind === 'zone') {
    paintZone(state.tool.zone, row, col)
  } else {
    place(state.tool.schemaId, row, col)
  }
}

function selectTool(tool: Tool): void {
  state.tool = tool
}

function setHovered(cell: { row: number; col: number } | null): void {
  state.hovered = cell
}

function setDemandEnabled(on: boolean): void {
  state.demandEnabled = on
}

function loadSave(save: SaveGame): void {
  state.cols = save.cols
  state.rows = save.rows
  state.terrain = save.terrain.slice()
  // v1 saves predate zoning — default to an unzoned map.
  state.zones =
    save.zones && save.zones.length === save.cols * save.rows ? save.zones.slice() : freshZones(save.cols, save.rows)
  state.objects = save.objects.map((o) => ({ ...o }))
  state.elapsed = save.elapsed ?? 0
  state.demandEnabled = save.demandEnabled ?? true
  // keep id generator ahead of restored ids
  for (const o of state.objects) {
    const n = Number(o.id.replace(/^o/, ''))
    if (Number.isFinite(n) && n >= nextId) nextId = n + 1
  }
}

function toSave(): SaveGame {
  return {
    version: 2,
    cols: state.cols,
    rows: state.rows,
    terrain: state.terrain.slice(),
    zones: state.zones.slice(),
    objects: state.objects.map((o) => ({ ...o })),
    elapsed: state.elapsed,
    demandEnabled: state.demandEnabled,
  }
}

function reset(): void {
  state.terrain = freshTerrain(state.cols, state.rows)
  state.zones = freshZones(state.cols, state.rows)
  state.objects = []
  state.elapsed = 0
  state.tool = null
  state.hovered = null
}

export function useGame() {
  return {
    state: readonly(state) as Readonly<GameState>,
    rawState: state, // for the simulation, which mutates levels in place
    occupancy,
    terrainAt,
    zoneAt,
    paintZone,
    clearZone,
    canPlace,
    place,
    removeAt,
    applyTool,
    selectTool,
    setHovered,
    setDemandEnabled,
    objectIdAt,
    footprintOf,
    loadSave,
    toSave,
    reset,
  }
}
