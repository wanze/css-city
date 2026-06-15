/* css-city — RCI demand (pure, no DOM).
 *
 * A calm, legible take on the classic SimCity R/C/I balance. Each growable
 * building contributes "capacity" equal to its growth level:
 *   residential → homes (population)
 *   commercial  → shops/services (jobs + needs customers)
 *   industrial  → factories (jobs + an export baseline)
 *
 * Demand for a zone type is positive when the city wants more of it:
 *   • residential follows JOBS (people move in where there's work)
 *   • commercial follows POPULATION (shops follow customers)
 *   • industrial has an export baseline (seeds a fresh city) + tracks the city
 *
 * Each type also carries a small base so a single-zone city still grows a
 * little before stalling — a nudge toward balance, never a fail state.
 * Positive demand lets that type spawn & grow; non-positive pauses it. */

import type { Category, GameObjectId, GameObjectSchema, PlacedObject, ZoneKind } from '@/catalogue'

export type Demand = Record<ZoneKind, number>

/** Standing baseline demand per type (lets a mono-zoned city bootstrap a bit). */
const BASE: Demand = { residential: 1.5, commercial: 1, industrial: 2.5 }

/** How strongly each type is pulled by the others' capacity. */
const JOBS_PULL_R = 0.8 // homes chase available jobs
const POP_PULL_C = 0.5 // shops chase population
const POP_PULL_I = 0.4 // industry tracks city size (atop its export baseline)

export function computeDemand(objects: PlacedObject[], getSchema: (id: GameObjectId) => GameObjectSchema): Demand {
  let homes = 0
  let shops = 0
  let factories = 0
  for (const o of objects) {
    const cat: Category = getSchema(o.schemaId).category
    if (cat === 'residential') homes += o.level
    else if (cat === 'commercial') shops += o.level
    else if (cat === 'industrial') factories += o.level
  }
  const jobs = shops + factories
  return {
    residential: BASE.residential + jobs * JOBS_PULL_R - homes,
    commercial: BASE.commercial + homes * POP_PULL_C - shops,
    industrial: BASE.industrial + homes * POP_PULL_I - factories,
  }
}

/** True when the city wants more of this zone type (gates spawn + growth).
 *  With demand disabled (sandbox mode) every zone is always wanted, so anything
 *  serviced grows freely. */
export function wants(demand: Demand, zone: ZoneKind, enabled = true): boolean {
  return !enabled || demand[zone] > 0
}
