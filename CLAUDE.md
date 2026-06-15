# CLAUDE.md

A CSS-only isometric SimCity-like city builder (Vite + Vue 3 `<script setup>` + TypeScript). See [ONBOARDING.md](ONBOARDING.md) for architecture and design rules.

## Node version

This project requires **Node ≥ 22.12** (Vite 8 / Vitest 4 depend on rolldown's native binary, which won't install on older Node). The pinned version is **Node 24 LTS** (`.nvmrc`). With [nvm](https://github.com/nvm-sh/nvm) installed:

```bash
nvm use            # reads .nvmrc → Node 24 (run `nvm install 24` first if missing)
```

Run `nvm use` whenever you enter the project (or set up nvm's shell auto-switch). Using an older Node will fail with a missing-`@rolldown/binding-*` error.

## Run it

```bash
npm install
npm run dev        # vite dev server
npm run build      # typecheck + production build
```

## Verify after every task

After completing any task, always run these and make sure they pass before considering the work done:

```bash
npm run lint       # eslint . (use `npm run lint:fix` to auto-fix)
npm run typecheck  # vue-tsc --noEmit
npm test           # vitest run — unit tests for the pure sim (src/sim/*)
npm format         # Format with prettier
```

## Conventions

- Pure simulation logic lives in `src/sim/*` (no DOM, no Vue) — unit-test it. Each module has a `*.test.ts` beside it; shared fixtures are in `src/sim/testkit.ts`.
- Rendering is **CSS-only** — never reach for canvas / WebGL / SVG. Keep deps minimal (Vue + TS).
- Read the non-negotiable rendering & performance rules in [ONBOARDING.md](ONBOARDING.md) before touching the iso scene.
- Do not write comments by default. Add one only when the WHY is non-obvious — a hidden constraint, a subtle invariant, a workaround for a specific bug, behavior that would surprise a reader. If removing the comment wouldn't confuse a future reader, drop it. One line, hard limit.
