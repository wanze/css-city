/* css-city — built-in object catalogue.
 *
 * Each entry is a plain GameObjectSchema (serializable). Colors reference the
 * design tokens via var(--…) so the catalogue stays in sync with the palette.
 * `GAME_OBJECTS` is declared `as const` so its keys derive the type-safe
 * `GameObjectId` union — placed objects, the palette and zone tables all key off
 * it, so a typo in a schema id is a compile error rather than a runtime miss. */

import type { GameObjectSchema } from './schema'
import { shade, shaded } from './shading'

export const GAME_OBJECTS = {
  // ---- Terrain decals (flat, single-stage) ----
  'road.straight': {
    id: 'road.straight',
    name: 'Road',
    category: 'road',
    footprint: { w: 1, h: 1 },
    stages: [
      {
        id: 'road',
        minLevel: 0,
        levels: 0.06, // a hair above grass to avoid z-fighting
        faces: { top: { fill: 'var(--c-road)' } },
      },
    ],
  },

  'tree.oak': {
    id: 'tree.oak',
    name: 'Tree',
    category: 'nature',
    footprint: { w: 1, h: 1 },
    stages: [
      {
        id: 'tree',
        minLevel: 0,
        levels: 0.4,
        faces: shaded('var(--c-tree-trunk)', { sideDark: 14 }),
        decorations: [
          // leafy canopy as a stout box on top of the trunk
          {
            offset: [0.18, 0.18, 0.4],
            size: [0.64, 0.64, 1.1],
            faces: shaded('var(--c-tree-leaf)', {
              sideDark: 16,
              frontDark: 24,
            }),
          },
        ],
      },
    ],
  },

  // ---- Residential: grows through stages by level ----
  'tree.pine': {
    id: 'tree.pine',
    name: 'Pine',
    category: 'nature',
    footprint: { w: 1, h: 1 },
    stages: [
      {
        id: 'pine',
        minLevel: 0,
        levels: 0.5,
        faces: shaded('var(--c-tree-trunk)', { sideDark: 14 }),
        decorations: [
          // single tall canopy box (was two tiers) — half the canopy faces, still
          // reads as a conifer thanks to the narrow footprint over the trunk.
          {
            offset: [0.18, 0.18, 0.5],
            size: [0.64, 0.64, 1.9],
            faces: shaded('var(--c-pine)', { sideDark: 16, frontDark: 24 }),
          },
        ],
      },
    ],
  },

  // Flat water decal (decorative — not a utility source). Single top face.
  'pond.small': {
    id: 'pond.small',
    name: 'Pond',
    category: 'nature',
    footprint: { w: 1, h: 1 },
    placement: { onTerrain: ['grass'] },
    stages: [
      {
        id: 'pond',
        minLevel: 0,
        levels: 0.05,
        faces: {
          top: {
            fill: 'radial-gradient(circle at 40% 35%, color-mix(in srgb, var(--c-pond), white 18%), var(--c-pond))',
          },
        },
      },
    ],
  },

  'house.suburban': {
    id: 'house.suburban',
    name: 'House',
    category: 'residential',
    footprint: { w: 1, h: 1 },
    placement: { onTerrain: ['grass'] },
    stages: [
      {
        id: 'plot',
        minLevel: 0,
        levels: 0.08,
        faces: { top: { fill: shade('var(--c-house-wall)', 30) } }, // bare lot
      },
      {
        id: 'small',
        minLevel: 1,
        levels: 1,
        faces: shaded('var(--c-house-wall)'),
        decorations: [roof(1, 0.6)],
      },
      {
        id: 'medium',
        minLevel: 3,
        levels: 2,
        faces: shaded('var(--c-house-wall)'),
        decorations: [roof(2, 0.6)],
      },
      {
        id: 'tower',
        minLevel: 6,
        levels: 4,
        faces: shaded('var(--c-house-wall)'),
        decorations: [roof(4, 0.3)],
      },
    ],
  },

  'house.cottage': {
    id: 'house.cottage',
    name: 'Cottage',
    category: 'residential',
    footprint: { w: 1, h: 1 },
    placement: { onTerrain: ['grass'] },
    stages: [
      {
        id: 'plot',
        minLevel: 0,
        levels: 0.08,
        faces: { top: { fill: shade('var(--c-cottage-wall)', 30) } },
      },
      {
        id: 'small',
        minLevel: 1,
        levels: 1,
        faces: shaded('var(--c-cottage-wall)'),
        decorations: [roof(1, 0.7, 'var(--c-cottage-roof)')],
      },
      {
        id: 'cottage',
        minLevel: 3,
        levels: 1.6,
        faces: shaded('var(--c-cottage-wall)'),
        decorations: [roof(1.6, 0.8, 'var(--c-cottage-roof)')],
      },
    ],
  },

  // Apartment: residential that grows TALL (denser housing)
  'house.apartment': {
    id: 'house.apartment',
    name: 'Apartments',
    category: 'residential',
    footprint: { w: 1, h: 1 },
    placement: { onTerrain: ['grass'] },
    stages: [
      {
        id: 'plot',
        minLevel: 0,
        levels: 0.08,
        faces: { top: { fill: shade('var(--c-apartment-wall)', 30) } },
      },
      {
        id: 'low',
        minLevel: 1,
        levels: 2.5,
        faces: shaded('var(--c-apartment-wall)'),
      },
      {
        id: 'mid',
        minLevel: 3,
        levels: 4.5,
        faces: shaded('var(--c-apartment-wall)'),
      },
      {
        id: 'high',
        minLevel: 6,
        levels: 7,
        faces: shaded('var(--c-apartment-wall)'),
        decorations: [
          {
            offset: [0.3, 0.3, 7],
            size: [0.4, 0.4, 0.6],
            faces: shaded('var(--c-apartment-roof)'),
          },
        ],
      },
    ],
  },

  // ---- Commercial: a placed shop (decorative; does not grow) ----
  'shop.corner': {
    id: 'shop.corner',
    name: 'Shop',
    category: 'commercial',
    footprint: { w: 1, h: 1 },
    placement: { onTerrain: ['grass'] },
    stages: [
      {
        id: 'shop',
        minLevel: 0,
        levels: 1.5,
        faces: shaded('var(--c-shop-wall)'),
        decorations: [
          // flat parapet roof band
          {
            offset: [0, 0, 1.5],
            size: [1, 1, 0.18],
            faces: shaded('var(--c-shop-roof)', { sideDark: 12 }),
          },
        ],
      },
    ],
  },

  // ---- Commercial: grows through stages (spawned by commercial zoning) ----
  'shop.market': {
    id: 'shop.market',
    name: 'Market',
    category: 'commercial',
    footprint: { w: 1, h: 1 },
    placement: { onTerrain: ['grass'] },
    stages: [
      {
        id: 'plot',
        minLevel: 0,
        levels: 0.08,
        faces: { top: { fill: shade('var(--c-shop-wall)', 30) } },
      },
      {
        id: 'small',
        minLevel: 1,
        levels: 1.4,
        faces: shaded('var(--c-shop-wall)'),
        decorations: [
          {
            offset: [0, 0, 1.4],
            size: [1, 1, 0.18],
            faces: shaded('var(--c-shop-roof)', { sideDark: 12 }),
          },
        ],
      },
      {
        id: 'large',
        minLevel: 3,
        levels: 2.6,
        faces: shaded('var(--c-shop-wall)'),
        decorations: [
          {
            offset: [0, 0, 2.6],
            size: [1, 1, 0.2],
            faces: shaded('var(--c-shop-roof)', { sideDark: 12 }),
          },
          // a small rooftop sign block
          {
            offset: [0.3, 0.3, 2.8],
            size: [0.4, 0.4, 0.5],
            faces: shaded('var(--c-shop-roof)'),
          },
        ],
      },
    ],
  },

  // Office: commercial that grows into a slim tower.
  'shop.office': {
    id: 'shop.office',
    name: 'Office',
    category: 'commercial',
    footprint: { w: 1, h: 1 },
    placement: { onTerrain: ['grass'] },
    stages: [
      {
        id: 'plot',
        minLevel: 0,
        levels: 0.08,
        faces: { top: { fill: shade('var(--c-office-wall)', 30) } },
      },
      {
        id: 'low',
        minLevel: 1,
        levels: 3,
        faces: shaded('var(--c-office-wall)'),
      },
      {
        id: 'mid',
        minLevel: 3,
        levels: 5.5,
        faces: shaded('var(--c-office-wall)'),
      },
      {
        id: 'high',
        minLevel: 6,
        levels: 8.5,
        faces: shaded('var(--c-office-wall)'),
        decorations: [
          {
            offset: [0.32, 0.32, 8.5],
            size: [0.36, 0.36, 0.5],
            faces: shaded('var(--c-office-roof)'),
          },
        ],
      },
    ],
  },

  // ---- Industrial: grows through stages (spawned by industrial zoning) ----
  'industry.warehouse': {
    id: 'industry.warehouse',
    name: 'Warehouse',
    category: 'industrial',
    footprint: { w: 1, h: 1 },
    placement: { onTerrain: ['grass'] },
    stages: [
      {
        id: 'plot',
        minLevel: 0,
        levels: 0.08,
        faces: { top: { fill: shade('var(--c-industry-wall)', 30) } },
      },
      {
        id: 'shed',
        minLevel: 1,
        levels: 1.2,
        faces: shaded('var(--c-industry-wall)'),
        decorations: [
          {
            offset: [0, 0, 1.2],
            size: [1, 1, 0.16],
            faces: shaded('var(--c-industry-roof)', { sideDark: 12 }),
          },
        ],
      },
      {
        id: 'plant',
        minLevel: 3,
        levels: 2,
        faces: shaded('var(--c-industry-wall)'),
        decorations: [
          {
            offset: [0, 0, 2],
            size: [1, 1, 0.18],
            faces: shaded('var(--c-industry-roof)', { sideDark: 12 }),
          },
        ],
      },
    ],
  },

  'industry.factory': {
    id: 'industry.factory',
    name: 'Factory',
    category: 'industrial',
    footprint: { w: 1, h: 1 },
    placement: { onTerrain: ['grass'] },
    stages: [
      {
        id: 'plot',
        minLevel: 0,
        levels: 0.08,
        faces: { top: { fill: shade('var(--c-industry-wall)', 30) } },
      },
      {
        id: 'works',
        minLevel: 1,
        levels: 1.8,
        faces: shaded('var(--c-industry-wall)'),
        decorations: [
          {
            offset: [0.62, 0.2, 1.8],
            size: [0.26, 0.26, 1.3],
            faces: shaded('var(--c-industry-dark)', { sideDark: 14 }),
          },
        ],
      },
      {
        id: 'big',
        minLevel: 4,
        levels: 2.6,
        faces: shaded('var(--c-industry-wall)'),
        decorations: [
          {
            offset: [0.6, 0.18, 2.6],
            size: [0.28, 0.28, 1.7],
            faces: shaded('var(--c-industry-dark)', { sideDark: 14 }),
          },
          {
            offset: [0.2, 0.6, 2.6],
            size: [0.24, 0.24, 1.2],
            faces: shaded('var(--c-industry-dark)', { sideDark: 14 }),
          },
        ],
      },
    ],
  },

  // ---- Utilities: sources for the flood-fill ----
  'power.plant': {
    id: 'power.plant',
    name: 'Power Plant',
    category: 'power',
    footprint: { w: 1, h: 1 },
    placement: { onTerrain: ['grass'] },
    stages: [
      {
        id: 'plant',
        minLevel: 0,
        levels: 2.2,
        faces: shaded('var(--c-power)'),
        decorations: [
          // a darker smokestack
          {
            offset: [0.6, 0.18, 2.2],
            size: [0.28, 0.28, 1.6],
            faces: shaded('var(--c-power-dark)', { sideDark: 14 }),
          },
        ],
      },
    ],
  },

  'water.tower': {
    id: 'water.tower',
    name: 'Water Tower',
    category: 'water',
    footprint: { w: 1, h: 1 },
    placement: { onTerrain: ['grass'] },
    stages: [
      {
        id: 'tower',
        minLevel: 0,
        levels: 1.2, // legs
        faces: { top: { fill: shade('var(--c-watertower)', 35) } },
        decorations: [
          // the tank
          {
            offset: [0.12, 0.12, 1.2],
            size: [0.76, 0.76, 1.3],
            faces: shaded('var(--c-watertower)', { sideDark: 16 }),
          },
        ],
      },
    ],
  },
} as const satisfies Record<string, GameObjectSchema>

/** Type-safe id of a built-in object — the keys of {@link GAME_OBJECTS}. */
export type GameObjectId = keyof typeof GAME_OBJECTS

/** A pyramidal-ish roof block sitting on a building of the given height. */
function roof(atLevel: number, height: number, color = 'var(--c-house-roof)') {
  return {
    offset: [0.05, 0.05, atLevel] as [number, number, number],
    size: [0.9, 0.9, height] as [number, number, number],
    faces: shaded(color, { sideDark: 18, frontDark: 26 }),
  }
}

export function getSchema(schemaId: GameObjectId): GameObjectSchema {
  const s = GAME_OBJECTS[schemaId]
  if (!s) throw new Error(`Unknown schema: ${schemaId}`)
  return s
}

/** Active stage for a given growth level. */
export function stageForLevel(schema: GameObjectSchema, level: number) {
  let active = schema.stages[0]
  for (const stage of schema.stages) {
    if (level >= stage.minLevel) active = stage
  }
  return active
}
