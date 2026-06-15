/* css-city — data-driven object model.
 *
 * Everything here is JSON-serializable so that object definitions can later be
 * user-authored and shared as a catalogue, fully decoupled from rendering code.
 *
 * Two distinct concepts:
 *   - GameObjectSchema : the *definition* of a kind of object (shared catalogue)
 *   - PlacedObject     : a tiny *instance* of a schema on the map (savegame)
 */

import type { GameObjectId } from './objects'

export type Category = 'residential' | 'commercial' | 'industrial' | 'road' | 'nature' | 'power' | 'water' | 'civic'

/** A zone kind paintable onto a cell; buildings spawn & grow on serviced zones. */
export type ZoneKind = 'residential' | 'commercial' | 'industrial'

/** A face's appearance. `fill` is any CSS color/gradient string → serializable. */
export interface FaceStyle {
  fill: string
  /** optional named pattern id from a future shared pattern library */
  pattern?: string
}

/** The three faces a single convex box ever needs to show. */
export interface Faces {
  top: FaceStyle
  /** left/right walls. Auto-derived (darkened) from `top` if omitted. */
  side?: FaceStyle
  /** optional distinct front wall; falls back to `side`. */
  front?: FaceStyle
}

/** A sub-box decoration (chimney, roof block, tank) in tile/level units. */
export interface ObjectPart {
  /** offset from the object origin: [x tiles, y tiles, z levels] */
  offset: [number, number, number]
  /** size: [width tiles, depth tiles, height levels] */
  size: [number, number, number]
  faces: Faces
}

/** One visual stage of an object; growth advances through stages by level. */
export interface GrowthStage {
  id: string
  /** the building advances to this stage once instance.level >= minLevel */
  minLevel: number
  /** how many vertical level-units tall the main box is */
  levels: number
  faces: Faces
  decorations?: ObjectPart[]
}

export interface GameObjectSchema {
  /** stable id, e.g. "house.suburban" */
  id: string
  name: string
  category: Category
  /** tiles occupied: { w, h } in grid units */
  footprint: { w: number; h: number }
  /** ordered stages; index 0 is the initial placed appearance */
  stages: GrowthStage[]
  placement?: {
    /** terrain kinds this may be placed on (default: any land) */
    onTerrain?: TerrainKind[]
    rotatable?: boolean
  }
  meta?: { author?: string; version?: string; tags?: string[] }
}

export type TerrainKind = 'grass' | 'water'

/** A placed instance on the map — intentionally tiny for compact savegames. */
export interface PlacedObject {
  /** unique instance id */
  id: string
  /** schema id into the catalogue (narrowed to known objects) */
  schemaId: GameObjectId
  /** anchor cell (top-left of footprint, in the unrotated grid) */
  row: number
  col: number
  /** 0..3 — quarter-turn rotation of the object itself */
  orientation: number
  /** growth level; selects the active stage and drives the grow animation */
  level: number
  /** consecutive ticks under decay conditions (unserviced / oversupplied).
   *  Resets to 0 once healthy; past a grace period it starts shrinking. */
  decay?: number
}

export interface SaveGame {
  version: number
  cols: number
  rows: number
  terrain: TerrainKind[] // length cols*rows, row-major
  /** parallel to terrain; null = unzoned. Optional for back-compat with v1 saves. */
  zones?: (ZoneKind | null)[]
  objects: PlacedObject[]
  /** seconds of accumulated sim time, for resume */
  elapsed: number
  /** RCI demand gating on/off. Optional for back-compat; absent = on. */
  demandEnabled?: boolean
}
