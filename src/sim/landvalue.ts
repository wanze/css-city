/* css-city — land value / desirability (pure, no DOM).
 *
 * A scalar field over the grid: amenities (parks, ponds — anything 'nature')
 * raise the value of nearby cells; nuisances (industry, the power plant) lower
 * it. Influence falls off linearly with distance. Desirability then sets a
 * per-building growth CEILING for residential & commercial — a house ringed by
 * parks can rise into a tower, one hemmed in by factories stays small. It only
 * caps growth (never forces a shrink), so the city stays calm. */

import type { Category, GameObjectId, GameObjectSchema, PlacedObject } from '@/catalogue'
import { idx, inBounds } from './grid'

export type LandValueField = Float64Array

interface Influence {
  strength: number // signed: + amenity, − nuisance
  radius: number // cells of reach
}

/** Per-category contributions to surrounding land value. */
const INFLUENCE: Partial<Record<Category, Influence>> = {
  nature: { strength: 0.5, radius: 3 },
  industrial: { strength: -0.7, radius: 3 },
  power: { strength: -0.6, radius: 2 },
}

/** Stamp a source's linear-falloff influence into the field around (row,col). */
function stamp(field: LandValueField, row: number, col: number, inf: Influence, rows: number, cols: number): void {
  const { strength, radius } = inf
  for (let dr = -radius; dr <= radius; dr++) {
    for (let dc = -radius; dc <= radius; dc++) {
      const r = row + dr
      const c = col + dc
      if (!inBounds(r, c, rows, cols)) continue
      const dist = Math.max(Math.abs(dr), Math.abs(dc)) // Chebyshev
      const w = (radius - dist + 1) / (radius + 1) // 1 at centre → small at edge
      if (w > 0) field[idx(r, c, cols)] += strength * w
    }
  }
}

export function computeLandValue(
  objects: PlacedObject[],
  cols: number,
  rows: number,
  getSchema: (id: GameObjectId) => GameObjectSchema,
): LandValueField {
  const field = new Float64Array(cols * rows)
  for (const o of objects) {
    const inf = INFLUENCE[getSchema(o.schemaId).category]
    if (inf) stamp(field, o.row, o.col, inf, rows, cols)
  }
  return field
}

export function landValueAt(field: LandValueField, row: number, col: number, cols: number): number {
  return field[idx(row, col, cols)] ?? 0
}

/**
 * Map a land value to a growth-ceiling factor in [0.3, 1.0]:
 *   neutral (0)   → 0.6  (grows to a medium height)
 *   amenity-rich  → 1.0  (full height — towers)
 *   nuisance-heavy→ 0.3  (stays small)
 */
export function desirabilityFactor(value: number): number {
  return Math.max(0.3, Math.min(1, 0.6 + 0.4 * value))
}
