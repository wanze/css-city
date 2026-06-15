/* css-city — catalogue barrel.
 *
 * The object data model lives here (it belongs with the catalogue that realises
 * it). Import from `@/catalogue` for everything:
 *   - schema   : the JSON-serializable type model (GameObjectSchema, PlacedObject…)
 *   - shading  : `shade` / `shaded` color helpers
 *   - objects  : `GAME_OBJECTS`, the `GameObjectId` union, `getSchema`, `stageForLevel`
 *   - zones    : `ZONE_BUILDINGS`, `PALETTE`
 */

export * from './objects'
export * from './schema'
export * from './shading'
export * from './zones'
