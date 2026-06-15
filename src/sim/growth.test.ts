import type { ZoneKind } from '@/catalogue'
import { ZONE_BUILDINGS } from '@/catalogue'
import { describe, expect, it } from 'vitest'
import type { Connectivity, Service } from './connectivity'
import { idx } from './grid'
import { growStep, planSpawns } from './growth'
import { makeSchema, placed, schemaLookup, stage } from './testkit'

// Residential schema whose last stage starts at level 6 → maxLevel 6 + OVERSHOOT(2) = 8.
const resSchema = makeSchema('res', 'residential', {
  stages: [stage(0), stage(1), stage(3), stage(6)],
})
// Industrial schema → maxLevel 3 + 2 = 5; industry ignores land-value desirability.
const indSchema = makeSchema('ind', 'industrial', { stages: [stage(0), stage(1), stage(3)] })
const getSchema = schemaLookup([resSchema, indSchema])

const WANT_ALL = { residential: 5, commercial: 5, industrial: 5 }
const richLand = () => 5 // desirabilityFactor clamps to 1 → full ceiling
const neutralLand = () => 0 // desirabilityFactor 0.6 → reduced ceiling

/** A Connectivity carrying only the bits growStep reads (per-object status). */
function connWithStatus(entries: Record<string, Service>): Connectivity {
  return {
    status: new Map(Object.entries(entries)),
    roads: new Set(),
    poweredRoads: new Set(),
    wateredRoads: new Set(),
    occupied: new Set(),
  }
}

const SERVICED: Service = { road: true, power: true, water: true }
const NO_POWER: Service = { road: true, power: false, water: true }

describe('planSpawns', () => {
  const cols = 3
  const rows = 3
  // One serviced road tile at the centre feeds its four orthogonal neighbours.
  const conn: Connectivity = {
    status: new Map(),
    roads: new Set(['1,1']),
    poweredRoads: new Set(['1,1']),
    wateredRoads: new Set(['1,1']),
    occupied: new Set(['1,1']),
  }
  // Zone the four cells around the centre residential; leave the rest unzoned.
  function residentialRing(): (ZoneKind | null)[] {
    const zones: (ZoneKind | null)[] = new Array(rows * cols).fill(null)
    for (const [r, c] of [
      [0, 1],
      [1, 0],
      [1, 2],
      [2, 1],
    ]) {
      zones[idx(r, c, cols)] = 'residential'
    }
    return zones
  }

  it('spawns only serviced, in-demand, unoccupied zoned cells — capped per tick', () => {
    const specs = planSpawns(residentialRing(), conn, cols, rows, WANT_ALL)
    expect(specs).toHaveLength(2) // four eligible, SPAWN_PER_TICK caps at 2
    const eligibleCells = new Set(['0,1', '1,0', '1,2', '2,1'])
    for (const s of specs) {
      expect(ZONE_BUILDINGS.residential).toContain(s.schemaId)
      expect(eligibleCells.has(`${s.row},${s.col}`)).toBe(true)
      expect(conn.occupied.has(`${s.row},${s.col}`)).toBe(false)
    }
  })

  it('is deterministic (stable scatter, no RNG)', () => {
    const a = planSpawns(residentialRing(), conn, cols, rows, WANT_ALL)
    const b = planSpawns(residentialRing(), conn, cols, rows, WANT_ALL)
    expect(a).toEqual(b)
  })

  it('spawns nothing when the zone is not in demand', () => {
    const noDemand = { residential: 0, commercial: 5, industrial: 5 }
    expect(planSpawns(residentialRing(), conn, cols, rows, noDemand)).toEqual([])
  })

  it('spawns regardless of demand when demand is disabled', () => {
    const noDemand = { residential: -5, commercial: -5, industrial: -5 }
    const specs = planSpawns(residentialRing(), conn, cols, rows, noDemand, false)
    expect(specs).toHaveLength(2) // gated only by service + per-tick cap, not demand
  })

  it('still requires service even when demand is disabled', () => {
    const unpowered: Connectivity = { ...conn, poweredRoads: new Set() }
    const noDemand = { residential: -5, commercial: -5, industrial: -5 }
    expect(planSpawns(residentialRing(), unpowered, cols, rows, noDemand, false)).toEqual([])
  })

  it('spawns nothing when candidate cells lack a full service hookup', () => {
    const unpowered: Connectivity = { ...conn, poweredRoads: new Set() }
    expect(planSpawns(residentialRing(), unpowered, cols, rows, WANT_ALL)).toEqual([])
  })

  it('skips already-occupied cells', () => {
    const occupied: Connectivity = {
      ...conn,
      occupied: new Set(['1,1', '0,1', '1,0', '1,2', '2,1']),
    }
    expect(planSpawns(residentialRing(), occupied, cols, rows, WANT_ALL)).toEqual([])
  })
})

describe('growStep', () => {
  it('grows a serviced, in-demand building below its ceiling', () => {
    const o = placed('res', 0, 0, { id: 'r', level: 1 })
    const res = growStep([o], connWithStatus({ r: SERVICED }), getSchema, WANT_ALL, richLand)
    expect(o.level).toBe(2)
    expect(o.decay).toBe(0)
    expect(res.changed).toEqual(['r'])
    expect(res.removed).toEqual([])
  })

  it('caps residential growth by land-value desirability', () => {
    // neutral land → ceiling round(8 * 0.6) = 5
    const climbing = placed('res', 0, 0, { id: 'a', level: 4 })
    const atCeiling = placed('res', 0, 0, { id: 'b', level: 5 })
    const conn = connWithStatus({ a: SERVICED, b: SERVICED })
    const res = growStep([climbing, atCeiling], conn, getSchema, WANT_ALL, neutralLand)
    expect(climbing.level).toBe(5) // grew up to the ceiling
    expect(atCeiling.level).toBe(5) // held at the ceiling
    expect(res.changed).toEqual(['a'])
  })

  it('lets industry ignore land value (grows even on blighted land)', () => {
    const o = placed('ind', 0, 0, { id: 'i', level: 1 })
    const res = growStep([o], connWithStatus({ i: SERVICED }), getSchema, WANT_ALL, () => -10)
    expect(o.level).toBe(2)
    expect(res.changed).toEqual(['i'])
  })

  it('holds (never shrinks) on oversupply, resetting the decay grace', () => {
    const o = placed('res', 0, 0, { id: 'r', level: 3, decay: 2 })
    const noDemand = { residential: -1, commercial: 5, industrial: 5 }
    const res = growStep([o], connWithStatus({ r: SERVICED }), getSchema, noDemand, richLand)
    expect(o.level).toBe(3) // unchanged
    expect(o.decay).toBe(0) // grace recovered
    expect(res.changed).toEqual([])
  })

  it('grows despite oversupply when demand is disabled', () => {
    const o = placed('res', 0, 0, { id: 'r', level: 1 })
    const noDemand = { residential: -5, commercial: -5, industrial: -5 }
    const res = growStep([o], connWithStatus({ r: SERVICED }), getSchema, noDemand, richLand, false)
    expect(o.level).toBe(2) // grew even though demand is negative
    expect(res.changed).toEqual(['r'])
  })

  it('treats power+water (not road) as the service requirement and counts grace', () => {
    const o = placed('res', 0, 0, { id: 'r', level: 2 })
    const res = growStep([o], connWithStatus({ r: NO_POWER }), getSchema, WANT_ALL, richLand)
    expect(o.decay).toBe(1) // counting down the grace period
    expect(o.level).toBe(2) // not yet shrinking
    expect(res.changed).toEqual([])
  })

  it('shrinks a building once it loses service past the grace period', () => {
    const o = placed('res', 0, 0, { id: 'r', level: 2, decay: 3 }) // grace = 3, next tick exceeds it
    const res = growStep([o], connWithStatus({ r: NO_POWER }), getSchema, WANT_ALL, richLand)
    expect(o.decay).toBe(4)
    expect(o.level).toBe(1)
    expect(res.changed).toEqual(['r'])
    expect(res.removed).toEqual([])
  })

  it('vacates the lot when a fully-shrunk building stays unserviced', () => {
    const o = placed('res', 0, 0, { id: 'r', level: 0, decay: 3 })
    const res = growStep([o], connWithStatus({ r: NO_POWER }), getSchema, WANT_ALL, richLand)
    expect(res.removed).toEqual(['r'])
    expect(res.changed).toEqual([])
  })

  it('ignores non-growable categories', () => {
    const road = placed('road-x', 0, 0, { id: 'x' })
    const getSchemaWithRoad = schemaLookup([resSchema, makeSchema('road-x', 'road')])
    const res = growStep([road], connWithStatus({}), getSchemaWithRoad, WANT_ALL, richLand)
    expect(res.changed).toEqual([])
    expect(res.removed).toEqual([])
  })
})
