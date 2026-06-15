/* css-city — curated id lists: which objects a zone spawns, and the build
 * palette order. Both key off the type-safe `GameObjectId`, so an entry that
 * doesn't name a real catalogue object is a compile error. */

import type { GameObjectId } from './objects'
import type { ZoneKind } from './schema'

/** Which building schemas a zone may spawn. The spawner scatters across them
 *  by a position hash, so a zoned district fills with believable variety. */
export const ZONE_BUILDINGS: Record<ZoneKind, GameObjectId[]> = {
  residential: ['house.suburban', 'house.cottage', 'house.apartment'],
  commercial: ['shop.market', 'shop.office'],
  industrial: ['industry.warehouse', 'industry.factory'],
}

/** Ordered list for the build palette. */
export const PALETTE: GameObjectId[] = [
  'road.straight',
  'house.suburban',
  'house.cottage',
  'house.apartment',
  'shop.corner',
  'power.plant',
  'water.tower',
  'tree.oak',
  'tree.pine',
  'pond.small',
]
