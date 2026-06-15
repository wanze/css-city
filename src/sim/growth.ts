/* css-city — growth & spawn rules (pure, no DOM).
 *
 * One simulation step has two parts:
 *   1. spawn — empty zoned cells that are serviced (road + power + water) sprout
 *      a new building of the appropriate kind (the emergent SimCity loop).
 *   2. grow  — residential/commercial/industrial buildings that stay serviced
 *      gain a growth level, advancing through their schema stages.
 * Losing utilities pauses growth (no demolition in v1). */

import type { Category, GameObjectId, GameObjectSchema, PlacedObject, ZoneKind } from '@/catalogue'
import { ZONE_BUILDINGS } from '@/catalogue'
import { serviceFor, type Connectivity } from './connectivity'
import { wants, type Demand } from './demand'
import { idx } from './grid'
import { desirabilityFactor } from './landvalue'

/** A building may grow this far past the last stage's threshold, then stops. */
const OVERSHOOT = 2

/** At most this many buildings appear per tick, so districts fill in calmly. */
const SPAWN_PER_TICK = 2

/** Ticks a building tolerates lost service before it begins to shrink. */
const DECAY_GRACE = 3

/** Categories that draw utilities and advance through growth stages. */
const GROWABLE: ReadonlySet<Category> = new Set<Category>(['residential', 'commercial', 'industrial'])

export interface GrowthResult {
  /** ids of objects whose level changed this step */
  changed: string[]
  /** ids of objects that fully decayed and should be removed (lot vacated) */
  removed: string[]
}

/** A building the spawner wants placed (the store assigns the id). */
export interface SpawnSpec {
  schemaId: GameObjectId
  row: number
  col: number
}

function maxLevel(schema: GameObjectSchema): number {
  const last = schema.stages[schema.stages.length - 1]
  return last.minLevel + OVERSHOOT
}

/** Categories whose height is shaped by land value (industry ignores ambiance). */
const DESIRABILITY_SENSITIVE: ReadonlySet<Category> = new Set<Category>(['residential', 'commercial'])

/** The level a building may grow to here, after land-value desirability. */
function growthCeiling(schema: GameObjectSchema, landValue: number): number {
  const cap = maxLevel(schema)
  if (!DESIRABILITY_SENSITIVE.has(schema.category)) return cap
  return Math.max(1, Math.round(cap * desirabilityFactor(landValue)))
}

/** Stable scatter weight for a cell — gives serviced zoned cells an organic
 *  (non-row-major) build order without any RNG, so the sim stays deterministic. */
function scatter(row: number, col: number): number {
  return ((row * 73856093) ^ (col * 19349663)) >>> 0
}

/**
 * Choose buildings to spawn this tick: empty, serviced cells that carry a zone
 * the city currently has demand for. Pure — returns specs; the caller mutates
 * the world. Capped per tick and scattered so a freshly-painted district
 * doesn't pop up all at once.
 */
export function planSpawns(
  zones: readonly (ZoneKind | null)[],
  conn: Connectivity,
  cols: number,
  rows: number,
  demand: Demand,
  demandEnabled = true,
): SpawnSpec[] {
  const eligible: { spec: SpawnSpec; weight: number }[] = []
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const zone = zones[idx(row, col, cols)]
      if (!zone || !wants(demand, zone, demandEnabled)) continue
      const k = `${row},${col}`
      if (conn.occupied.has(k)) continue
      const svc = serviceFor([k], conn)
      if (!svc.road || !svc.power || !svc.water) continue
      const pool = ZONE_BUILDINGS[zone]
      const schemaId = pool[scatter(row, col) % pool.length]
      eligible.push({ spec: { schemaId, row, col }, weight: scatter(row, col) })
    }
  }
  eligible.sort((a, b) => a.weight - b.weight)
  return eligible.slice(0, SPAWN_PER_TICK).map((e) => e.spec)
}

/**
 * Advance every growable building one step: grow while serviced and in demand,
 * shrink (and eventually vacate the lot) once it loses service (power/water/road)
 * for longer than the grace period, hold otherwise. Oversupply only pauses
 * growth (via demand gating) — it never tears buildings down. Mutates
 * `level`/`decay` in place; returns changed ids and the ids of buildings that
 * fully decayed and should be removed by the caller.
 */
export function growStep(
  objects: PlacedObject[],
  conn: Connectivity,
  getSchema: (id: GameObjectId) => GameObjectSchema,
  demand: Demand,
  landAt: (row: number, col: number) => number,
  demandEnabled = true,
): GrowthResult {
  const changed: string[] = []
  const removed: string[] = []
  for (const o of objects) {
    const schema = getSchema(o.schemaId)
    if (!GROWABLE.has(schema.category)) continue

    const zone = schema.category as ZoneKind
    const s = conn.status.get(o.id)
    const serviced = !!(s && s.power && s.water)

    if (!serviced) {
      // neglected → count down the grace period, then shrink and finally vacate
      o.decay = (o.decay ?? 0) + 1
      if (o.decay > DECAY_GRACE) {
        if (o.level <= 0) {
          removed.push(o.id) // lot vacated; the zone can rebuild later
        } else {
          o.level -= 1
          changed.push(o.id)
        }
      }
    } else if (wants(demand, zone, demandEnabled) && o.level < growthCeiling(schema, landAt(o.row, o.col))) {
      // serviced, wanted & the site supports more height → grow
      o.level += 1
      o.decay = 0
      changed.push(o.id)
    } else {
      // serviced but at cap / oversupplied → hold steady, recover grace
      o.decay = 0
    }
  }
  return { changed, removed }
}
