/* css-city — utility connectivity (pure, no DOM).
 *
 * Model: roads form a network. Power plants and water towers are sources that
 * feed the road network they touch. Utilities propagate along 4-connected road
 * cells via flood-fill. A residential building is "powered"/"watered" when it
 * is adjacent to a road cell carrying that utility. */

import type { Category, GameObjectId, GameObjectSchema, PlacedObject } from '@/catalogue'
import { neighbors4 } from './grid'

export interface Service {
  road: boolean
  power: boolean
  water: boolean
}

export interface Connectivity {
  /** per-object id → connection status */
  status: Map<string, Service>
  /** every road cell */
  roads: Set<string>
  /** road cells reached by a power source */
  poweredRoads: Set<string>
  /** road cells reached by a water source */
  wateredRoads: Set<string>
  /** every cell covered by any object's footprint */
  occupied: Set<string>
}

type CellMap = Map<string, Category>

/** Consumer categories that draw utilities and can grow. */
const GROWABLE: ReadonlySet<Category> = new Set<Category>(['residential', 'commercial', 'industrial'])

function key(row: number, col: number): string {
  return `${row},${col}`
}

/** Service status for a set of footprint cells: any orthogonal neighbour that
 *  is a road grants road; a powered/watered road grants power/water. Shared by
 *  the per-object pass and the zone spawner (for empty candidate cells). */
export function serviceFor(cells: Iterable<string>, conn: Connectivity): Service {
  let road = false
  let power = false
  let water = false
  for (const cell of cells) {
    const [r, c] = cell.split(',').map(Number)
    for (const n of neighbors4(r, c)) {
      const k = key(n.row, n.col)
      if (conn.roads.has(k)) {
        road = true
        if (conn.poweredRoads.has(k)) power = true
        if (conn.wateredRoads.has(k)) water = true
      }
    }
  }
  return { road, power, water }
}

/** Footprint cells of an object (orientation swaps w/h). */
function footprintCells(o: PlacedObject, schema: GameObjectSchema): string[] {
  const fp = o.orientation & 1 ? { w: schema.footprint.h, h: schema.footprint.w } : schema.footprint
  const cells: string[] = []
  for (let dr = 0; dr < fp.h; dr++) {
    for (let dc = 0; dc < fp.w; dc++) {
      cells.push(key(o.row + dr, o.col + dc))
    }
  }
  return cells
}

/** Flood-fill the road network from any road cell adjacent to a source cell. */
function spread(roads: Set<string>, sources: Set<string>): Set<string> {
  const reached = new Set<string>()
  const queue: string[] = []

  // seed: road cells orthogonally adjacent to a source
  for (const s of sources) {
    const [r, c] = s.split(',').map(Number)
    for (const n of neighbors4(r, c)) {
      const k = key(n.row, n.col)
      if (roads.has(k) && !reached.has(k)) {
        reached.add(k)
        queue.push(k)
      }
    }
  }

  // BFS across connected road cells
  while (queue.length) {
    const cur = queue.pop()!
    const [r, c] = cur.split(',').map(Number)
    for (const n of neighbors4(r, c)) {
      const k = key(n.row, n.col)
      if (roads.has(k) && !reached.has(k)) {
        reached.add(k)
        queue.push(k)
      }
    }
  }
  return reached
}

export function computeConnectivity(
  objects: PlacedObject[],
  getSchema: (id: GameObjectId) => GameObjectSchema,
): Connectivity {
  const categoryAt: CellMap = new Map()
  const roads = new Set<string>()
  const powerSources = new Set<string>()
  const waterSources = new Set<string>()

  for (const o of objects) {
    const schema = getSchema(o.schemaId)
    for (const cell of footprintCells(o, schema)) {
      categoryAt.set(cell, schema.category)
      if (schema.category === 'road') roads.add(cell)
      else if (schema.category === 'power') powerSources.add(cell)
      else if (schema.category === 'water') waterSources.add(cell)
    }
  }

  const poweredRoads = spread(roads, powerSources)
  const wateredRoads = spread(roads, waterSources)
  const occupied = new Set(categoryAt.keys())

  const conn: Connectivity = { status: new Map(), roads, poweredRoads, wateredRoads, occupied }
  for (const o of objects) {
    const schema = getSchema(o.schemaId)
    if (!GROWABLE.has(schema.category)) continue
    conn.status.set(o.id, serviceFor(footprintCells(o, schema), conn))
  }

  return conn
}
