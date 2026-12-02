---
name: add-cut-tool
description: Add a new carving tool as Core_Library functions with Vitest tests, then call them from app code.
---

# Add a cut tool

Implement a new carving tool in the Core_Library first, then use it from an app. Never put geometry in the app.

## Steps

1. Pick the core module that fits (`stroke.ts` for stroke-to-shape, `cut.ts` for cutting, `shapes.ts` for primitives). Add the new tool as small pure functions. No DOM, `window`, canvas, or asset loading in core.
2. Return a `Result` with a typed error for invalid input. Do not throw across the public boundary.
3. Write Vitest unit tests in `kiro_papercut_kit/core/test/` for examples and edge cases (zero-area, malformed input). Add a fast-check property test for any invariant the tool must hold.
4. Export the new functions and types from `kiro_papercut_kit/core/src/index.ts`.
5. Run `pnpm --filter @paper-cut-kit/core test -- --run` and fix failures.
6. In the app, call the new core functions from the pointer handler or toolbar. The app only converts input and renders. Add the tool to the app's tool state.
7. Run `pnpm build` and `pnpm test` from the repo root.
