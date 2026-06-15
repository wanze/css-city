/* css-city — shared builders for the sim unit tests (not a test suite itself).
 *
 * The sim modules take a `getSchema` lookup and small PlacedObject instances, so
 * tests build synthetic schemas/objects rather than depend on catalogue tuning
 * (which is allowed to change). Kept out of the `*.test.ts` glob on purpose. */

import type { Category, GameObjectId, GameObjectSchema, GrowthStage, PlacedObject } from '@/catalogue'

/** A trivial single-level stage that becomes active at `minLevel`. */
export function stage(minLevel: number): GrowthStage {
  return { id: `s${minLevel}`, minLevel, levels: 1, faces: { top: { fill: '#000' } } }
}

export function makeSchema(
  id: string,
  category: Category,
  opts: { footprint?: { w: number; h: number }; stages?: GrowthStage[] } = {},
): GameObjectSchema {
  return {
    id,
    name: id,
    category,
    footprint: opts.footprint ?? { w: 1, h: 1 },
    stages: opts.stages ?? [stage(0)],
  }
}

/** Turn a list of schemas into the `getSchema` lookup the sim modules expect. */
export function schemaLookup(schemas: GameObjectSchema[]): (id: string) => GameObjectSchema {
  const byId = new Map(schemas.map((s) => [s.id, s]))
  return (id) => {
    const s = byId.get(id)
    if (!s) throw new Error(`test schema not found: ${id}`)
    return s
  }
}

let nextId = 0
/** A PlacedObject with sane defaults; pass `extra` to override id/level/decay/etc.
 *  Tests use synthetic schema ids (e.g. 'res', 'park'), so the id is cast to the
 *  narrowed `GameObjectId` — the sim only ever feeds it back to the test lookup. */
export function placed(schemaId: string, row: number, col: number, extra: Partial<PlacedObject> = {}): PlacedObject {
  return {
    id: extra.id ?? `obj-${nextId++}`,
    schemaId: schemaId as GameObjectId,
    row,
    col,
    orientation: extra.orientation ?? 0,
    level: extra.level ?? 0,
    ...extra,
  }
}
