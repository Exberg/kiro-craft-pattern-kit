# Pumpkin Carving Simulator

Open the workshop to create your own pattern. Choose **Level map** for the three guided lessons. This studio uses the geometry engine in the repository's `src/core`.

From the repository root, with Node.js 20+ and pnpm 9:

```sh
pnpm install --frozen-lockfile
pnpm exec vite --config my_apps/stencil-forge/vite.config.ts
pnpm exec vite build --config my_apps/stencil-forge/vite.config.ts
pnpm exec vitest run --config my_apps/stencil-forge/vite.config.ts
pnpm exec tsc --project my_apps/stencil-forge/tsconfig.json
```

Publish `my_apps/stencil-forge/dist/` as its own static site. The workshop requires WebGL2.
