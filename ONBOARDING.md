# css-city — handoff note

A relaxing, SimCity-inspired browser city-builder where the map and **every object is rendered with CSS only** (no canvas / WebGL / SVG sprites). Isometric look via real CSS 3D transforms. Client-only; state persists in IndexedDB. No win/lose — calm, ambient growth.

## Run it

```bash
npm install
npm run dev        # vite dev server
npm run typecheck  # vue-tsc
npm run build      # typecheck + production build
npm test           # vitest run — unit tests for the pure sim (src/sim/*)
npm run test:watch # vitest in watch mode
```

Smoke / FPS harness (headless Chromium via Playwright):

```bash
npx vite preview --port 4188        # terminal 1
URL=http://localhost:4188/ node verify.mjs   # terminal 2 → object count, FPS breakdown, console errors
```

## Tech & architecture

Vite + Vue 3 (`<script setup>`) + TypeScript. **No Pinia, no idb, no Tailwind** — state is `reactive()` singletons in composables, persistence is a hand-rolled IndexedDB wrapper, styling is a hand-rolled design system (CSS custom properties).

Strict split: **pure-TS simulation** (no DOM, testable) under `src/sim/`, **Vue rendering** on top.

| Concern                                             | Files                                                                                                                 |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Object schema (JSON-serializable → catalogue-ready) | `src/catalogue/` (`schema.ts` types, `objects.ts` data + `GameObjectId`, `shading.ts`, `zones.ts`, `index.ts` barrel) |
| Pure sim (no DOM)                                   | `src/sim/grid.ts`, `src/sim/connectivity.ts`, `src/sim/growth.ts`, `src/sim/demand.ts`, `src/sim/landvalue.ts`        |
| State / camera / settings / sim loop                | `src/composables/useGame.ts`, `useCamera.ts`, `useSettings.ts`, `useSimulation.ts`                                    |
| Rendering                                           | `src/components/IsoScene.vue`, `GameObject.vue`, `Hud.vue`                                                            |
| Persistence                                         | `src/persistence/db.ts`, `save.ts`                                                                                    |
| Design system / projection                          | `src/styles/tokens.css`, `iso.css`                                                                                    |

**The sim loop** (`useSimulation.ts`, one tick every 2.5s) runs in order: `computeConnectivity` → `computeDemand` → `computeLandValue` → `planSpawns` (zoned, serviced, in-demand cells sprout buildings) → `growStep` (grow / hold / decay each building). All five `src/sim/*` modules are pure and DOM-free, so they're unit-testable in isolation — **Vitest is installed** and each module has a `*.test.ts` beside it (run `npm test`; shared fixtures live in `src/sim/testkit.ts`). A **dev-only `window.__city = { game, sim }` handle** (gated by `import.meta.env.DEV`, stripped from prod) is wired in `App.vue` for console/Playwright-driven sim tests — see the verification scripts pattern in the git history.

## Non-negotiable rules (learned the hard way)

1. **CSS-only rendering** is the whole point — never reach for canvas/WebGL/SVG.
2. **No Tailwind / CSS framework**, **minimal deps** (Vue + TS only; Playwright is dev-only for `verify.mjs`).
3. **Depth ordering is owned** via a `row+col` painter's sort feeding DOM order (z-index is unreliable inside `preserve-3d`). The key is orientation-dependent (recomputed per the 4 camera snaps).
4. **Keep the ancestor chain from `.iso-scene` to the faces free of `overflow`/`opacity`/`filter`/`clip`** — any of those silently flattens the 3D scene. (`overflow:hidden` is OK on `.iso-scene` itself — it's above the 3D root.)
5. **Performance:**
   - **Any continuous animation recomposites the whole 3D scene every frame, and the cost scales with object count** — true for overlays AND for layers _behind_ the scene. That's why day/night is a **toggle** (`useSettings.ts`) and honors `prefers-reduced-motion`. The camera transform is the exception (it animates a cached GPU layer).
   - Flat objects (roads, ponds, plots) render a **single top face**; tall objects use `backface-visibility: hidden` (faces wound outward) so only ~3 of 5 faces paint.
   - Growth is a CSS **transition**, never a `@keyframes` animation (DOM re-sort on camera rotation restarts keyframe animations → buildings collapse & re-grow).
   - **`will-change` only on `.iso-world` during an active camera gesture**, never persistently / never on individual objects.
   - **Headless Chromium uses software compositing** — `verify.mjs` numbers are accurate for paint/node-count, NOT for GPU-blend/compositing costs. Verify animation smoothness on real hardware.
   - Map capped ~32–48/side ("cozy city"). Pine is the heaviest object (~15 faces).

## Current features (working)

Render + place/drag-paint + camera (zoom, wheel-zoom, 4-orientation rotate, **pan**: left-drag with no tool, or Space/middle-drag while building) · power/water flood-fill · IndexedDB autosave · **road auto-tiling** (neighbour-mask lane markings) · **object variety** (suburban/cottage/apartment houses, shop, market/office, warehouse/factory, power plant, water tower, oak/pine, pond) · **sky-only day/night** (toggle) · keyboard shortcuts (R/C/I zones, 1–9 tools, X erase, L land-value overlay, Esc, Q/E rotate, +/- zoom).

The full **SimCity loop is implemented** (all additive — manual placement still works):

- **Zoning** — paint R/C/I zones (`zones` array in `useGame.ts`, parallel to `terrain`; persisted in `SaveGame` v2). Buildings spawn on their own on empty, serviced, in-demand zoned cells. Rendered as flat tint decals (`.iso-zone`, static, pointer-transparent — no per-frame recomposite). Catalogue maps zone → spawnable schemas via `ZONE_BUILDINGS`.
- **RCI demand** (`src/sim/demand.ts`) — residential follows jobs, commercial follows population, industrial has an export baseline. Demand gates both spawning and growth; shown as the R/C/I meter in the HUD. Mild oversupply just _pauses_ growth.
- **Decay / abandonment** (`growStep` in `src/sim/growth.ts`) — buildings that lose service (power/water/road) shrink after a grace period (`DECAY_GRACE` ticks) and finally vacate the lot (the zone can rebuild later). Fully reversible. Decay is triggered by **lost service only** — _not_ oversupply (oversupply is scale-sensitive and only pauses growth). A `PlacedObject.decay` counter tracks the grace window.
- **Land value / desirability** (`src/sim/landvalue.ts`) — amenities (`nature`) raise nearby cells, nuisances (`industrial`, `power`) lower them, with distance falloff. Desirability sets a per-building **growth ceiling** for residential & commercial (parks → towers, blight → stays small); it caps growth only, never force-shrinks. Optional `L` overlay heatmap (off by default; `showLandValue` in `useSettings.ts`).

⚠️ **Back-compat caveat:** the demo seed (`seedDemo()` in `App.vue`) was fixed mid-session — older autosaved cities may contain buildings that were never actually serviced (a one-cell road gap); on load they will now correctly decay. Hitting **Clear** regenerates the corrected, fully-serviced seed.

## Next possible steps

Roughly ordered easy → ambitious. Each notes where to start.

1. ~~**Add a test runner**~~ ✅ **Done.** Vitest is installed (`vitest.config.ts`, Node env, `@` alias) with `npm test` / `npm run test:watch`. 42 tests across `src/sim/*.test.ts` pin the loop: `idx`/`inBounds`/`depthKey`, connectivity flood-fill + service status, demand math, `growStep` grow/hold/decay/vacate transitions, `planSpawns` eligibility + per-tick cap + determinism, `computeLandValue` falloff, and `desirabilityFactor` bounds. Synthetic schema/object builders live in `src/sim/testkit.ts` so tests stay independent of catalogue tuning. Next: extend coverage as new sim rules land.
2. **Save slots + JSON export/import** — first concrete step toward the shared-catalogue/collaboration goal. `SaveGame` is already serializable; add named slots in `persistence/save.ts` + `db.ts`, and download/upload buttons in `Hud.vue`. Also a clean "postcard" screenshot export.
3. **Terrain: rivers / coastline** — `TerrainKind` already has `'water'` and schemas already honour `placement.onTerrain`, but there's no water-painting tool or water-terrain rendering yet. Add a terrain paint tool + a water ground treatment; bridges (roads over water) are a natural follow-on.
4. **Civic buildings & service coverage** — the `'civic'` category exists in the schema but is unused. Add parks (placeable amenities that feed land value — reuse the `landvalue.ts` falloff) and services (fire/police/etc.) whose coverage radius modulates desirability or unlocks growth. Coverage reuses the same stamp-with-falloff pattern.
5. **Land-value-driven decline** — currently land value only _caps_ growth; a tall building grandfathered next to a new factory keeps its height. Optionally let buildings slowly shrink toward a dropped ceiling (watch for oscillation — keep a dead-zone/grace like decay does).
6. **In-app object editor ⭐ (marquee, biggest lift)** — the long-term differentiator and the reason the schema is JSON-serializable from day one. Author a `GameObjectSchema` visually (stack boxes/parts, set stages + colors), save it into the catalogue, place it. Reuses `GameObject.vue`'s box-extrusion renderer for live preview. Leads toward a shared catalogue, then (server-backed) collaboration.

## Pointers

- Design rationale & decisions: the approved plan at `~/.claude/plans/i-want-to-build-staged-cookie.md`.
- Cross-session memory (constraints + perf lessons): the project memory `css-city-project`.
- Sim tuning constants live at the top of their module: spawn cap & decay grace in `growth.ts`; demand baselines/pulls in `demand.ts`; influence strengths/radii & the desirability curve in `landvalue.ts`.
- To drive the sim from a headless test: `npm run dev`, then in Playwright `await page.waitForFunction(() => window.__city)` and read/mutate `window.__city.game` / `.sim` (e.g. `game.place(...)`, `sim.landValue.value`, `sim.demand.value`). Wait ~2.5s per tick.
