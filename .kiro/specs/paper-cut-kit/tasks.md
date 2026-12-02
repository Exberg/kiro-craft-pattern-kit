> **Superseded in part.** Islands, bridges, Ghost_Bridges, the Validation_Report, Min_Feature_Width, Min_Bridge_Width, the MCP_Server, and the Validate_Hook have been removed from the kit. Pieces your cuts fully surround now fall out, and a scrape (`etch`) tool replaces bridges. `.kiro/steering/craft-rules.md` describes the current behavior. Ignore requirements and tasks below that mention the removed features.

# Implementation Plan: Paper Cut Kit

## Overview

The plan builds the Starter_Kit in the Kiro-InteractionKit layout: a pnpm workspace with the Engine at `kiro_papercut_kit/core` (pure TypeScript geometry, `clipper2-ts` behind `GeometryEngine`) and `kiro_papercut_kit/mcp` (stdio MCP_Server), plus two Vite + vanilla TypeScript + twgl Demo_Apps in `my_apps/`. Work proceeds in this order: scaffold the workspace, build core geometry, prototype the pumpkin shader early because it carries the most risk, finish the rest of core, add stroke cleanup and `computeProvisional`, add the app asset loaders and original Placeholder_Assets, build Stencil_Forge, build Papel_Picado_Studio, build the MCP_Server, then ship the Starter_Kit files (Setup_Scripts, steering, hook, skills, MCP_Config, README).

All code is TypeScript. Core tests are Vitest in `kiro_papercut_kit/core/test/`, and property tests use fast-check with at least 100 runs, tagged `Feature: paper-cut-kit, Property N`. Each task ends with a **Verify** line naming the command or check that proves it is done.

## Tasks

- [x] 1. Scaffold the InteractionKit-style layout and pnpm workspace
  - [x] 1.1 Create the root workspace files
    - Create `package.json` (private, `packageManager: pnpm@9`, `engines.node >=20`) with scripts `build: pnpm -r build`, `test: pnpm -r --no-sort test -- --run`, `smoke: pnpm --filter @paper-cut-kit/core smoke`
    - Create `pnpm-workspace.yaml` with packages `kiro_papercut_kit/*` and `my_apps/*`, plus `tsconfig.base.json` (strict, ES2022, `moduleResolution: bundler`) and `.gitignore` (`node_modules`, `dist`)
    - Verify: `pnpm install` succeeds at the repository root
    - _Requirements: 1.3, 1.4, 1.5_

  - [x] 1.2 Create the Core_Library package skeleton at `kiro_papercut_kit/core`
    - `package.json` named `@paper-cut-kit/core` with ESM `exports`, runtime deps `clipper2-ts` and `pdf-lib` only, dev deps `vitest`, `fast-check`, `typescript`, `tsx`; scripts `build: tsc -p tsconfig.json`, `test: vitest`
    - `tsconfig.json` extending the base with `lib: ["ES2022"]` (no `DOM`) and `types: []`; `vitest.config.ts` with `environment: 'node'`
    - `src/index.ts` (empty barrel) and `test/sanity.test.ts`
    - Verify: `pnpm --filter @paper-cut-kit/core build` and `pnpm --filter @paper-cut-kit/core test -- --run` pass
    - _Requirements: 1.1, 2.1, 2.2_

  - [x] 1.3 Create the MCP_Server package skeleton at `kiro_papercut_kit/mcp`
    - `package.json` named `@paper-cut-kit/mcp` with deps `@paper-cut-kit/core: workspace:*`, `@modelcontextprotocol/sdk`, `zod`; scripts `build`, `test: vitest`, `start: node dist/server.js`
    - `tsconfig.json`, `src/server.ts` stub that imports from `@paper-cut-kit/core`, and `test/sanity.test.ts`
    - Verify: `pnpm --filter @paper-cut-kit/mcp build` passes and resolves the core import
    - _Requirements: 1.1_

  - [x] 1.4 Create the Stencil_Forge package skeleton at `my_apps/stencil-forge`
    - `package.json` named `stencil-forge` with deps `@paper-cut-kit/core: workspace:*` and `twgl.js`, dev deps `vite`, `vitest`, `jsdom`, `typescript`, and no UI framework; scripts `dev`, `build: vite build`, `test: vitest`
    - `vite.config.ts` with `base: './'` and `publicDir: 'assets'` so every Asset_Folder file is copied to `dist/`; `index.html`, `src/main.ts`, an empty `assets/` folder (`.gitkeep`), and `test/sanity.test.ts`
    - Verify: `pnpm --filter stencil-forge build` writes a static `my_apps/stencil-forge/dist/index.html`
    - _Requirements: 1.2, 2.3, 2.5, 2.6, 20.6_

  - [x] 1.5 Create the Papel_Picado_Studio package skeleton at `my_apps/papel-picado`
    - Same structure as 1.4, with package name `papel-picado`
    - Verify: `pnpm --filter papel-picado build` writes a static `my_apps/papel-picado/dist/index.html`
    - _Requirements: 1.2, 2.3, 2.5, 2.6, 20.6_

- [x] 2. Checkpoint: workspace builds and tests
  - Run `pnpm build` and `pnpm test` from the root; both must pass across all four packages.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 3. Implement core geometry foundation
  - [x] 3.1 Implement core types and the Integer_Coordinates model
    - `kiro_papercut_kit/core/src/types.ts`: `Pt`, `Ring`, `Polygon`, `Design`, `SheetBox`, `ParseOk`, `ParseErr`, `Result<T>`
    - `kiro_papercut_kit/core/src/coords.ts`: `SCALE = 1000`, `toInt`, `toMm`; export both modules from `src/index.ts`
    - Verify: `test/coords.test.ts` covers rounding at ±0.0005 mm and sheet extremes
    - _Requirements: 5.4_

  - [x] 3.2 Write property test for Integer_Coordinates round-trip
    - **Property 2: Integer coordinate round-trip is near-exact**
    - **Validates: Requirements 5.4**

  - [x] 3.3 Implement the `GeometryEngine` interface and `clipper2-ts` adapter
    - `src/engine.ts`: `GeometryEngine` and `PolyNode` interfaces as in the design
    - `src/engine-clipper.ts`: `difference`, `union`, `intersect`, `offsetOpen` (round caps, per-sample half-widths built as a union of round-capped segment offsets), `offsetClosed`, and `tree` (PolyTree → `PolyNode[]`); NonZero fill for strokes, even-odd for ring interpretation; catch the safe-integer overflow throw and return a `Result` error
    - Export a default engine instance from `src/index.ts`
    - Verify: `test/engine.test.ts` checks a square minus a centered square yields one polygon with one hole, `tree` nests an island inside a hole, and overflow returns an error result
    - _Requirements: 6.1, 6.2, 6.3, 9.1, 13.4_

  - [x] 3.4 Implement the Shape_Parser in `src/shapes.ts`
    - `parseSvgPath(d, flattenTolMm = 0.05)`: tokenizer for M/L/H/V/C/S/Q/T/A/Z (absolute and relative), adaptive flattening until chord deviation ≤ tolerance, arc endpoint-to-center conversion, and `{ ok: false, error, offset }` at the first invalid token
    - `parsePolygon(points)`: returns a closed polygon that keeps every vertex
    - Write `test/shapes.test.ts` with examples for each command, a malformed path whose expected offset is known, and a polygon-points case
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run shapes` passes
    - _Requirements: 5.1, 5.2, 5.3, 24.1_

  - [x] 3.5 Write property test for SVG flattening tolerance
    - **Property 1: SVG flattening stays within tolerance**
    - **Validates: Requirements 5.1**

  - [x] 3.6 Implement the Cutter in `src/cut.ts`
    - `applyGouge(design, lasso, sheet)` and `applyBlade(design, path, halfWidths, sheet)`: build the cut region, intersect it with the Sheet rectangle, return the input Design unchanged (no-op result) when the clipped region has zero area, otherwise subtract with `engine.difference`
    - Write `test/cut.test.ts`: gouge hole, blade slot with round caps, varying widths, cut partly outside the Sheet, zero-area cut
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run cut` passes
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 24.1_

  - [x] 3.7 Write property test for cuts staying inside the Sheet
    - **Property 3: Cuts never remove material outside the sheet**
    - **Validates: Requirements 6.4**

- [x] 4. Prototype the Pumpkin_Renderer shader (highest-risk item)
  - [x] 4.1 Implement pumpkin projection math in `my_apps/stencil-forge/src/projection.ts`
    - Pure functions that match the shader: `screenToSurface(px, py, viewport, viewRot)` → `{ lon, lat } | null` (null outside the silhouette), `surfaceToStencil(lon, lat, sheet)` → sheet mm, `clampToCarvable(lon, lat)` (±60° longitude, ±50° latitude), and `carvableOutline(steps)` for the boundary polyline
    - Verify: `pnpm --filter stencil-forge build` passes
    - _Requirements: 16.2, 17.1, 17.2, 17.3_

  - [x] 4.2 Write unit tests for projection math
    - Center pixel maps to (viewRot, 0); points outside the disc return null; samples outside the Carvable_Region clamp to its boundary; stencil mapping sends (±60°, ±50°) to the Sheet corners
    - _Requirements: 16.2, 17.1, 17.2_

  - [x] 4.3 Implement the twgl full-screen-quad renderer with a test mask
    - `src/render/pumpkin.vert.glsl`, `src/render/pumpkin.frag.glsl`, and `src/render/renderer.ts` (twgl program, quad buffer, uniforms `uResolution`, `uTime`, `uViewRot`, `uRibCount`, `uMask`, `uWallThick`, `uBackWall`)
    - Fragment shader: ellipsoid normal, `lon = atan(N.x, N.z) + uViewRot`, `lat = asin(N.y)`, rib shading `cos(n·lon)`, carved interior with time-varying candle glow, wall-thickness rim from an offset mask sample, optional back-wall glow sampled at `lon + π`, and the Carvable_Region outline
    - In `src/main.ts`, upload a temporary hardcoded mask (a circle drawn on an offscreen canvas) so the carved look can be judged before core integration
    - Verify: `pnpm --filter stencil-forge build` passes and `renderer.ts` reports shader compile/link errors to the console instead of failing silently
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 17.3_

  - [x] 4.4 Implement the render loop and drag-to-rotate
    - `requestAnimationFrame` loop that drives `uTime`; a pointer drag on empty pumpkin space with no carving tool active updates View_Rotation, wrapped across the full 360° range
    - Verify: `pnpm --filter stencil-forge build` passes; `src/rotation.ts` exports the pure wrap function used by the drag handler
    - _Requirements: 16.7, 16.8_

- [x] 5. Checkpoint: core geometry and shader prototype
  - Run `pnpm build` and `pnpm test`; both must pass.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement operations, folding, replay, islands, and bridges in core
  - [x] 6.1 Implement Operation types and the Operation_Log in `src/ops.ts`
    - `Operation` union (`gouge`, `blade`, `fold`, `unfold`, `bridge`), `OperationLog` (`schemaVersion`, `sheet`, `presetName`, `ops`), `SCHEMA_VERSION`, `append`, `serialize`, and `parse`, which validates the schema version and each op and returns the index of the first invalid op
    - Write `test/ops.test.ts` for an unknown version, a malformed op at index 2, and a valid round trip of the log structure
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run ops` passes
    - _Requirements: 7.1, 7.5, 7.6, 7.7_

  - [x] 6.2 Implement the Folder in `src/fold.ts`
    - `Mat3` helpers, `reflectAcross(line)`, `FoldState` with `Layer { transform, coverage }`, `initialFoldState(sheet)`, `applyFold(state, line)` (split each coverage into stationary and moving halves, reflect the moving half, compose transforms, drop zero-area layers), `unfold(state)` (LIFO via a fold stack), and `cutRegionThroughFold(state, region)` (clip to each coverage, map through the inverse transform, union in sheet space)
    - Write `test/fold.test.ts`: vertical fold gives 2 layers, two perpendicular folds give 4, a 30° fold line works, a degenerate fold drops zero-area layers, and unfold restores the previous state
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run fold` passes
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.7, 24.1_

  - [x] 6.3 Implement the fold-aware Replayer and Commit_Group history
    - `src/replay.ts`: `replay(log)` starts from the full Sheet rectangle and applies ops in order, routing cuts through the active `FoldState`; `unfold` pops the most recent fold
    - `src/history.ts`: `History` with `commit(ops[])`, `undo()`, `redo()`, and `log()`; a new commit clears the redo stack
    - Write `test/replay.test.ts` for undo removing a whole Commit_Group, redo restoring it, and a cut after unfold applying to the flat sheet
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run replay` passes
    - _Requirements: 7.2, 7.3, 7.4, 8.5, 8.6, 14.3_

  - [x] 6.4 Write property test for deterministic replay
    - **Property 4: Replay is deterministic**
    - **Validates: Requirements 7.2, 24.3**

  - [x] 6.5 Write property test for JSON round-trip
    - **Property 5: JSON serialization round-trips**
    - **Validates: Requirements 7.5, 24.3**

  - [x] 6.6 Write property test for fold symmetry on unfold
    - **Property 13: Unfolding reproduces the per-layer cut union**
    - Generators: 1–4 fold lines at arbitrary angles plus one cut polygon; compare cut-set areas through symmetric difference within an Integer_Coordinates tolerance
    - **Validates: Requirements 8.6, 24.4**

  - [x] 6.7 Implement the Island_Detector in `src/islands.ts`
    - `detectIslands(design)`: walk `engine.tree`, collect every solid node (recursing into holes for nested solids) with its direct holes, choose the largest-area solid as `main`, and return the rest as `islands`
    - Write `test/islands.test.ts`: single piece gives no islands, a ring with a floating center gives one island, and two disjoint pieces choose the larger one as main
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run islands` passes
    - _Requirements: 9.1, 9.2, 9.3, 24.1_

  - [x] 6.8 Write property test for main-piece selection
    - **Property 6: Main piece is the largest solid**
    - **Validates: Requirements 9.1, 9.2**

  - [x] 6.9 Implement the Bridge_Builder in `src/bridges.ts`
    - `shortestSegment(ringsA, ringsB)` using vertex-to-edge distances in both directions
    - `addBridges(design, sheet, preset)`: for each island, connect it to the growing connected set with a strip of `minBridgeWidthMm` clipped to the Sheet, union it in, and record a `bridge` Operation; return `{ design, ops }`, the unchanged Design when there are no islands, or an error listing unreconnectable island locations
    - Write `test/bridges.test.ts`: one island, three islands, no islands, and an island that cannot be reached inside the Sheet
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run bridges` passes
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 24.1_

  - [x] 6.10 Write property test for bridge reconnection
    - **Property 7: Bridge insertion reconnects with valid widths**
    - **Validates: Requirements 10.2, 10.3, 24.2**

- [x] 7. Implement presets, validation, export, and the Smoke_Test in core
  - [x] 7.1 Implement Material_Presets in `src/presets.ts`
    - `MaterialPreset`, `PRESETS` for `paper`, `cardstock`, and `pumpkin` with the design's starting values, and `getPreset(name)` returning an error result for unknown names
    - Verify: `test/presets.test.ts` checks all three presets and the unknown-name error
    - _Requirements: 11.1, 11.7, 21.5_

  - [x] 7.2 Implement the Validator in `src/validate.ts`
    - `validate(design, sheet, preset, bridges)` returns a `ValidationReport` with piece count and island locations, thin-feature findings from `offsetClosed(poly, -w/2)` probing with measured widths, narrow-bridge findings from recorded `BridgeRecord` widths, a sheet-size finding with dimensions and limit, and `passing` only for one piece with no findings
    - Write `test/validate.test.ts`: a clean design passes, a 0.5 mm sliver fails under `paper`, a narrow bridge record fails, an oversized sheet fails, and a custom preset changes the outcome
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run validate` passes
    - _Requirements: 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 24.1_

  - [x] 7.3 Write property test for sub-threshold detection
    - **Property 8: Sub-threshold features and bridges are reported**
    - **Validates: Requirements 11.3, 11.4**

  - [x] 7.4 Write property test for the passing condition
    - **Property 9: A report passes exactly when the Design is clean**
    - **Validates: Requirements 11.6**

  - [x] 7.5 Implement the Exporter and Cutting_SVG parser
    - `src/export.ts`: one shared ring→path-data builder; `toCuttingSvg` (mm `width`/`height`, one `<path>` per cut boundary), `toPrintableSvg` (1:1 mm, solids filled, cuts unfilled, even-odd), `toPrintablePdf` (async, `pdf-lib`, `pt = mm × 72 / 25.4`), and `toPreview`; every exporter adds a warning with the island count when the Design has more than one piece
    - `src/svg-doc.ts`: `parseCuttingSvg(markup)` built on a DOM-free attribute scanner; the Sheet comes from root `width`/`height` in mm, each `<path d>` is parsed with `parseSvgPath`, the Design is the Sheet minus the even-odd union of the paths, and errors name the path index and character offset
    - Write `test/export.test.ts`: SVG units and path count, printable fill rules, PDF page size in points, preview polygons, multi-piece warning, and parse errors
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run export` passes
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 24.1_

  - [x] 7.6 Write property test for Cutting_SVG round-trip
    - **Property 12: Cutting SVG export round-trips**
    - **Validates: Requirements 12.5**

  - [x] 7.7 Implement the Smoke_Test script
    - `kiro_papercut_kit/core/scripts/smoke.ts`: build a sample Sheet, cut a ring that leaves a floating center, run `addBridges` and `validate` with `paper`, print the piece count, and exit 1 unless the piece count is 1 and the report passes
    - Add `smoke: pnpm build && tsx scripts/smoke.ts` to the core `package.json`
    - Verify: `pnpm smoke` from the root exits 0 and prints `pieces: 1`
    - _Requirements: 3.5, 24.6_

- [x] 8. Checkpoint: core engine complete except strokes and preview
  - Run `pnpm build`, `pnpm test`, and `pnpm smoke`; all must pass.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Implement the Stroke_Processor and Cut_Previewer in core
  - [x] 9.1 Implement the Stroke_Processor in `src/stroke.ts`
    - `rdp`, `chaikin`, `processStroke(samples, mode)` (RDP then Chaikin), `closeStroke(samples, closingDistMm)` returning a closed polygon or a not-closed error, `resolveNonZero(ring)` using the engine's NonZero union, and `pressureToHalfWidths(pressures, preset)` mapping pressure 0..1 to blade widths in [`minFeatureWidthMm`, 3 × `defaultBladeWidthMm`] and halving them
    - Write `test/stroke.test.ts`: a straight noisy line simplifies, a lasso closes inside the distance, a lasso fails outside it, a figure-eight resolves under NonZero, and pressure endpoints hit the range bounds
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run stroke` passes
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 24.1_

  - [x] 9.2 Write property test for pressure width range
    - **Property 10: Pressure maps into the allowed blade-width range**
    - **Validates: Requirements 13.5**

  - [x] 9.3 Implement `computeProvisional` in `src/preview.ts`
    - Apply the candidate op (through `foldState` when given), run `detectIslands` and `addBridges` on the copy, and return `{ design, islands, ghostBridges, ops }`, where `ops` is the cut op plus its bridge ops forming one Commit_Group; never mutate the input log or Design
    - Write `test/preview.test.ts`: the input log is unchanged, there is one ghost bridge per island, committing `ops` through `History` replays to the provisional Design, and a 2,000-vertex Design returns in under 33 ms (median of several runs)
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run preview` passes
    - _Requirements: 14.1, 14.2, 14.3, 24.1_

  - [x] 9.4 Write property test for preview matching commit
    - **Property 11: Preview matches commit and leaves the log untouched**
    - **Validates: Requirements 14.1**

  - [x] 9.5 Finalize the core public API and boundary test
    - Export every public function and type from `src/index.ts`
    - Write `test/boundary.test.ts`: scan `src/**` for DOM, browser, and asset-loading identifiers (`document`, `window`, `HTMLImageElement`, `fetch`, `Audio`, `import.meta.glob`), and assert that `package.json` dependencies are only `clipper2-ts` and `pdf-lib`
    - Verify: `pnpm --filter @paper-cut-kit/core build` (no `DOM` lib) and `test -- --run boundary` pass
    - _Requirements: 2.1, 2.2, 2.7_

- [x] 10. Checkpoint: Core_Library complete
  - Run `pnpm build`, `pnpm test`, and `pnpm smoke`; all must pass.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Implement app asset loading and original Placeholder_Assets
  - [x] 11.1 Create Stencil_Forge Placeholder_Assets in `my_apps/stencil-forge/assets/`
    - Hand-write original SVGs: `scene-bg.svg` (night sky with moon), `icon-gouge.svg`, `icon-blade.svg`, `icon-rotate.svg`, `icon-export.svg`, `icon-undo.svg`, `icon-redo.svg`
    - Write `my_apps/stencil-forge/scripts/make-placeholder-pngs.mjs`, which uses only `node:zlib` and `node:fs` to encode procedural PNGs: `pumpkin-skin.png` (orange noise with vertical streaks) and `candle-glow.png` (radial warm gradient with alpha). Run it once and commit the output.
    - Verify: all 9 files exist and each PNG starts with the PNG signature bytes
    - _Requirements: 20.7, 20.9_

  - [x] 11.2 Create Papel_Picado_Studio Placeholder_Assets in `my_apps/papel-picado/assets/`
    - Hand-write original SVGs: `tissue-swatches.svg` (magenta, orange, yellow, turquoise, purple, green), `banner-string.svg`, `scene-bg.svg` (marigold and papel-picado motif), `icon-gouge.svg`, `icon-blade.svg`, `icon-fold.svg`, `icon-unfold.svg`, `icon-export.svg`, `icon-undo.svg`, `icon-redo.svg`
    - Verify: all 10 files exist and parse as XML with an `<svg>` root
    - _Requirements: 20.8, 20.9_

  - [x] 11.3 Implement the Stencil_Forge Asset_Manifest and Asset_Loader in `my_apps/stencil-forge/src/assets.ts`
    - `AssetEntry`, `MANIFEST` listing the 9 files from 11.1 with built-in fallbacks (inline data-URI SVG or a solid-color canvas), and `loadAssets(manifest, loader?)`, which loads each file by name from the Asset_Folder, accepts SVG/PNG/JPEG/WebP images and MP3/OGG/WAV sounds, falls back with a `console.warn` naming the file when a load fails, and never rejects. The optional `loader` parameter exists so tests can inject loads.
    - Verify: `pnpm --filter stencil-forge build` passes and `dist/` contains every `assets/` file
    - _Requirements: 2.7, 20.1, 20.2, 20.3, 20.4, 20.5, 20.6_

  - [x] 11.4 Write the Stencil_Forge asset fallback test
    - `my_apps/stencil-forge/test/assets.test.ts` (jsdom): with one manifest file failing to load, `loadAssets` resolves, returns the fallback for that name, and calls `console.warn` with the file name; a present file is returned as loaded
    - Verify: `pnpm --filter stencil-forge test -- --run` passes
    - _Requirements: 20.4, 24.7_

  - [x] 11.5 Implement the Papel_Picado_Studio Asset_Manifest and Asset_Loader in `my_apps/papel-picado/src/assets.ts`
    - Same contract as 11.3, with `MANIFEST` listing the 10 files from 11.2
    - Verify: `pnpm --filter papel-picado build` passes and `dist/` contains every `assets/` file
    - _Requirements: 2.7, 20.1, 20.2, 20.3, 20.4, 20.5, 20.6_

  - [x] 11.6 Write the Papel_Picado_Studio asset fallback test
    - `my_apps/papel-picado/test/assets.test.ts`: same assertions as 11.4
    - Verify: `pnpm --filter papel-picado test -- --run` passes
    - _Requirements: 20.4, 24.7_

  - [x] 11.7 Write build-output asset tests
    - For each app, a test that runs `vite build` into a temp directory and asserts every `MANIFEST` name exists in the output
    - _Requirements: 20.5, 20.6_

- [x] 12. Build Stencil_Forge on the Core_Library
  - [x] 12.1 Implement pointer capture and carving-surface mapping in `my_apps/stencil-forge/src/input.ts`
    - Pointer Events for mouse, touch, and pen with pointer capture; record position and pressure per sample; map each sample through `screenToSurface` → `clampToCarvable` → `surfaceToStencil` into sheet mm; tool state is `gouge`, `blade`, or none (none means drag rotates)
    - Verify: `pnpm --filter stencil-forge build` passes
    - _Requirements: 15.1, 16.7, 17.1, 17.2_

  - [x] 12.2 Implement Mask_Texture rasterization in `my_apps/stencil-forge/src/mask.ts`
    - Rasterize `toPreview(design)` onto an offscreen canvas in Stencil_Coordinates (carved = red channel) with optional preview layers (provisional islands in green, Ghost_Bridges in blue), then upload to the `uMask` texture; replace the hardcoded mask from 4.3
    - Extend the fragment shader so provisional islands get a red glow and Ghost_Bridges get a dashed pale style distinct from committed Bridges
    - Verify: `pnpm --filter stencil-forge build` passes
    - _Requirements: 15.6, 17.4_

  - [x] 12.3 Implement the cut session in `my_apps/stencil-forge/src/session.ts`
    - Hold a `History` and Operation_Log with the `pumpkin` preset by default; while the pointer is down, call `processStroke` and `computeProvisional` once per animation frame and push the result to the mask preview layers
    - On release: for gouge, convert Auto_Close_Distance from CSS pixels to sheet mm and call `closeStroke`; on success commit the returned Commit_Group, on failure discard and show a "lasso not closed" message. For blade, use the default blade width, or `pressureToHalfWidths` when the pressure toggle is on.
    - On `pointercancel`, discard the preview without touching the log; after each commit, re-rasterize the mask before the next frame
    - Verify: `pnpm --filter stencil-forge build` passes
    - _Requirements: 2.4, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8, 17.4, 17.5_

  - [x] 12.4 Implement the Stencil_Forge toolbar, theming, and export
    - Toolbar using asset icons for gouge, blade, rotate, undo, redo, and export; a pressure-width toggle; a rib-count control and back-wall toggle; Halloween theme CSS using `scene-bg.svg`, `pumpkin-skin.png` (sampled in the shader), and `candle-glow.png`
    - Export: run `addBridges` on the flat stencil, `validate`, then `toPrintableSvg` and `toPrintablePdf` downloads, and show the Validation_Report summary (piece count, findings) in a panel
    - Verify: `pnpm --filter stencil-forge build` passes and `dist/` is a static site
    - _Requirements: 7.3, 7.4, 16.3, 16.6, 17.6, 22.4_

  - [x] 12.5 Write unit tests for the Stencil_Forge session
    - With a fake clock and synthetic pointer samples: an auto-closed lasso commits one Commit_Group, an open lasso commits nothing and sets the message, `pointercancel` leaves the log unchanged, and undo removes the cut and its bridges together
    - _Requirements: 15.2, 15.3, 15.7, 15.8_

- [x] 13. Build Papel_Picado_Studio on the Core_Library
  - [x] 13.1 Implement the view transform in `my_apps/papel-picado/src/view.ts`
    - View matrix from View_Rotation, its inverse for screen → sheet mapping, `snapAngle(angle, step)` for Snap_Angles 15°, 22.5°, and 45°, and `foldLineInSheet(viewport, viewRot)` that expresses the fixed vertical center Fold_Line in sheet coordinates
    - Verify: `pnpm --filter papel-picado build` passes
    - _Requirements: 18.1, 18.3, 18.4, 18.5_

  - [x] 13.2 Implement the Papel_Picado_Studio renderer
    - `src/render/renderer.ts` (twgl quad): draw the folded stack from the `FoldState` layers and the Design rasterized as tissue paper in the selected swatch color, the fixed Fold_Line, live-preview island glow and Ghost_Bridges, and the Unfolded_Preview corner panel showing `toPreview(design)` at identity transform
    - Verify: `pnpm --filter papel-picado build` passes
    - _Requirements: 15.6, 18.1, 19.2, 22.4_

  - [x] 13.3 Implement rotation gestures
    - `src/gestures.ts`: two-finger twist, Shift+scroll, and rotation-handle drag change View_Rotation; on gesture end, snap to the nearest multiple of the selected Snap_Angle
    - Verify: `pnpm --filter papel-picado build` passes
    - _Requirements: 18.2, 18.3_

  - [x] 13.4 Implement the fold, cut, and unfold session in `my_apps/papel-picado/src/session.ts`
    - Pointer capture through the inverse view matrix (same contract as 12.1 and 12.3), `paper` preset by default, `computeProvisional` with `foldState` every frame, Commit_Group commits, the auto-close and pointercancel rules, and Unfolded_Preview refresh after each commit
    - Fold button: compute the fold line in sheet coordinates, reject with the limit shown when the resulting layer count would exceed 64, otherwise commit a `fold` op and animate the half flipping within 600 ms; repeat presses stack folds
    - Unfold button: commit `unfold` ops, animate the folds reversing in LIFO order, then show the full unfolded Design
    - Verify: `pnpm --filter papel-picado build` passes
    - _Requirements: 2.4, 15.1, 15.2, 15.3, 15.4, 15.5, 15.7, 15.8, 18.5, 18.6, 18.7, 18.8, 19.1, 19.3, 19.4_

  - [x] 13.5 Implement the Papel_Picado_Studio toolbar, theming, and export
    - Toolbar using asset icons for gouge, blade, fold, unfold, undo, redo, and export; a swatch picker built from `tissue-swatches.svg`; a Snap_Angle selector; Día de Muertos theme using `scene-bg.svg` and `banner-string.svg`
    - Export: `addBridges` on the unfolded Design, then a `toCuttingSvg` download
    - Verify: `pnpm --filter papel-picado build` passes and `dist/` is a static site
    - _Requirements: 7.3, 7.4, 19.5, 22.4_

  - [x] 13.6 Write unit tests for Papel_Picado_Studio view and session logic
    - Inverse view mapping round-trips; snapping picks the nearest multiple; seven folds that would exceed 64 layers are rejected; a cut on a folded stack shows mirrored holes in the unfolded Design
    - _Requirements: 18.3, 18.5, 18.8, 19.1_

- [x] 14. Checkpoint: both Demo_Apps build on the Core_Library
  - Run `pnpm build` and `pnpm test`; both must pass, and both `my_apps/*/dist/` folders must be static sites that contain their assets.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 15. Build the MCP_Server
  - [x] 15.1 Implement the MCP tools in `kiro_papercut_kit/mcp/src/`
    - `tools.ts`: pure handlers `checkCuttable`, `addBridgesTool`, and `validateTool`. Each resolves the preset with `getPreset`, parses SVG with `parseCuttingSvg` or the Operation_Log with `parse` + `replay`, and calls only Core_Library functions. `validate` returns the structured report as JSON plus a text summary. Error results become MCP tool errors whose message names the invalid input (`svg`, `operationLog`, or `preset`).
    - `server.ts`: register `check_cuttable`, `add_bridges`, and `validate` with zod input schemas on `McpServer` over `StdioServerTransport`
    - Verify: `pnpm --filter @paper-cut-kit/mcp build` passes and `pnpm --filter @paper-cut-kit/mcp start` starts without writing to stdout before the handshake
    - _Requirements: 21.1, 21.2, 21.3, 21.4, 21.5, 21.6_

  - [x] 15.2 Write MCP_Server tests
    - `kiro_papercut_kit/mcp/test/tools.test.ts`: connect a client to the server over the SDK in-memory transport; for each tool, a valid input with an island (expected counts and pass/fail), plus malformed SVG, an invalid Operation_Log, and an unknown preset, each returning `isError` with the input named
    - Verify: `pnpm --filter @paper-cut-kit/mcp test -- --run` passes
    - _Requirements: 21.1, 21.2, 21.3, 21.5, 24.5_

- [x] 16. Ship the Starter_Kit files
  - [x] 16.1 Write `setup.sh`
    - `set -euo pipefail`; check Node.js ≥ 20 and pnpm ≥ 9, and on failure print the tool, required version, and install link (`https://nodejs.org`, `https://pnpm.io/installation`) and exit 1; run `pnpm install`, then `pnpm smoke`, and on failure print the failing step name and exit 1; on success list each folder present in `my_apps/` with its `pnpm --filter <name> dev` command and point to the README section "Create your own app"; make every step safe to re-run
    - Verify: running `./setup.sh` twice on the set-up repository exits 0 both times with the same output
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_

  - [x] 16.2 Write `setup.bat`
    - Mirror `setup.sh` step for step with `if errorlevel 1` checks, the same messages, and the same order; discover apps with `for /d %%D in (my_apps\*)`
    - Verify: a review comparing `setup.sh` and `setup.bat` side by side finds the same steps, messages, and exit codes
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_

  - [x] 16.3 Write a Setup_Script test
    - A Vitest test under `kiro_papercut_kit/core/test/setup-script.test.ts` (skipped on Windows) that runs `setup.sh` with a stub `node` on `PATH` reporting v18 and asserts a non-zero exit and a message naming Node.js, version 20, and the link
    - _Requirements: 3.2, 3.3_

  - [x] 16.4 Write the Steering_Docs
    - `.kiro/steering/craft-rules.md`: a table of Min_Feature_Width, Min_Bridge_Width, max sheet size, and default blade width for `paper`, `cardstock`, and `pumpkin`, matching `PRESETS`
    - `.kiro/steering/architecture.md`: the folder layout; apps in `my_apps/` import Engine code only from `kiro_papercut_kit/core`; the Core_Library stays free of DOM, UI-framework, and asset-loading code; asset loading belongs in app code
    - Verify: both files exist with `inclusion: always` frontmatter
    - _Requirements: 22.1, 22.2_

  - [x] 16.5 Write the steering sync test
    - `kiro_papercut_kit/core/test/steering-sync.test.ts`: parse the table in `.kiro/steering/craft-rules.md` and assert every value equals `PRESETS`
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run steering-sync` passes, and fails when one value in the doc is changed
    - _Requirements: 22.1_

  - [x] 16.6 Implement the Validate_Command, saved designs, and the Validate_Hook on `my_apps/**`
    - Add `kiro_papercut_kit/mcp/src/cli-validate.ts` and a `validate-app` script (the Validate_Command): resolve the app folder argument against `INIT_CWD` (the repository root), validate each `designs/*.oplog.json` and `designs/*.svg` through the same handler as the MCP `validate` tool (Operation_Logs use their `presetName`; SVGs use `paper` unless `--preset` is given), and print `<file>: islands=<n> thinFeatures=<n> <pass|fail>` per file; print `no saved designs in <app>/designs` and exit 0 when the folder is missing or empty; on a malformed file print its name and error, continue, and exit 1
    - Add a sample Saved_Design at `my_apps/stencil-forge/designs/sample.oplog.json` and `my_apps/papel-picado/designs/sample.oplog.json`, and have each app's export also offer an Operation_Log download (`serialize(log)`) for saving into `designs/`
    - Create `.kiro/hooks/validate-on-save.kiro.hook`, triggered on file save with pattern `my_apps/**`, which derives `my_apps/<app>` from the saved path, runs `pnpm --silent --filter @paper-cut-kit/mcp validate-app <app folder>`, and reports the counts
    - Write `kiro_papercut_kit/mcp/test/cli-validate.test.ts`: the sample prints counts, a temp app with no `designs/` exits 0 with the message, and a temp app with one malformed and one valid file reports both and exits 1
    - Verify: `pnpm --filter @paper-cut-kit/mcp validate-app my_apps/stencil-forge` run from the repository root prints an Island count and a thin-feature count, and `pnpm --filter @paper-cut-kit/mcp test -- --run cli-validate` passes
    - _Requirements: 22.3, 22.5, 22.6, 22.7, 22.8, 22.9_

  - [x] 16.7 Write the four Kiro_Skills
    - `.kiro/skills/new-papercut-app/SKILL.md`, `.kiro/skills/add-cut-tool/SKILL.md`, `.kiro/skills/tune-craft-rules/SKILL.md`, and `.kiro/skills/fix-uncuttable-design/SKILL.md`, each with `name` (equal to the folder name) and `description` frontmatter and the step outline from the design
    - Verify: `.kiro/skills/` contains exactly these four folders, each with a `SKILL.md`
    - _Requirements: 23.1, 23.2, 23.3, 23.4, 23.5, 23.6_

  - [x] 16.8 Write the MCP_Config at `.kiro/settings/mcp.json`
    - Register `paper-cut-kit` with `command: "pnpm"` and `args: ["--filter", "@paper-cut-kit/mcp", "start"]`
    - Verify: the JSON parses, and running the command from the repository root after `setup.sh` starts the server
    - _Requirements: 21.7_

  - [x] 16.9 Write Starter_Kit structure tests
    - `kiro_papercut_kit/core/test/starter-kit.test.ts`: exactly four skills exist, each with `name` equal to its folder; `mcp.json` registers `paper-cut-kit`; the hook pattern is `my_apps/**`; `pnpm-workspace.yaml` lists both globs
    - _Requirements: 1.3, 21.7, 22.3, 23.1, 23.6_

  - [x] 16.10 Write `README.md` in the InteractionKit flow
    - Sections in this order: what the kit is (the Starter_Kit is the product; the Demo_Apps are deletable examples); clone; run `setup.sh` or `setup.bat`; try the two Demo_Apps; delete the Demo_Apps; create your own app in `my_apps/` through a Kiro spec, with an example spec prompt for a bat garland or lantern wrap that reuses the Core_Library without new geometry
    - Also cover: the repository layout (`kiro_papercut_kit/core`, `kiro_papercut_kit/mcp`, `my_apps/`, each app's `assets/` and `designs/` folders, and each `.kiro/` subfolder); the four skills with one-sentence purposes; replacing Placeholder_Assets (Asset_Folder path, every manifest file name per app, supported formats, fallback behavior); the Geometry_Engine choice (`clipper2-ts`: booleans, offsets, PolyTree hole and Island output, Integer_Coordinates with `SCALE = 1000`)
    - Verify: every manifest name in both `src/assets.ts` files and every skill name appears in the README
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_

  - [x] 16.11 Write an engine-only workspace check
    - `scripts/verify-engine-only.mjs`: copy the repository without `my_apps/*` to a temp directory, run `pnpm install --offline`, `pnpm build`, and `pnpm test`, and exit non-zero on failure
    - _Requirements: 1.4, 1.6_

- [x] 17. Final checkpoint: Starter_Kit complete
  - Run `./setup.sh`, `pnpm build`, and `pnpm test`; all must pass with `pieces: 1` from the Smoke_Test.
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP. Properties 4, 5, 7, and 13 (tasks 6.4, 6.5, 6.6, 6.10) are the property tests required by Requirements 24.2–24.4, so skipping them leaves Requirement 24 unmet.
- The unit tests required by Requirement 24.1 sit inside each core implementation task, and the MCP tests (24.5), asset fallback tests (24.7), Smoke_Test (24.6), and steering sync test (22.1) are non-optional tasks.
- The shader prototype (task 4) runs right after core geometry because it carries the most risk. It uses a hardcoded mask until task 12.2 replaces it with the Design rasterization.
- The Validate_Hook checks Saved_Designs in each app's Design_Folder (`my_apps/<app>/designs/`), as specified in Requirement 22.5–22.9 and the design's "Saved designs and the Validate_Command" section.
- Requirement 1.6 (Engine-only build after deleting the Demo_Apps) is verified only by task 16.11, so that task is required.
- Preset values in `PRESETS` are starting values to tune against real material. `tune-craft-rules` and the sync test keep `craft-rules.md` in step with them.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3", "1.4", "1.5"] },
    { "id": 3, "tasks": ["2"] },
    { "id": 4, "tasks": ["3.1"] },
    { "id": 5, "tasks": ["3.2", "3.3"] },
    { "id": 6, "tasks": ["3.4"] },
    { "id": 7, "tasks": ["3.5", "3.6"] },
    { "id": 8, "tasks": ["3.7", "4.1"] },
    { "id": 9, "tasks": ["4.2", "4.3"] },
    { "id": 10, "tasks": ["4.4"] },
    { "id": 11, "tasks": ["5"] },
    { "id": 12, "tasks": ["6.1"] },
    { "id": 13, "tasks": ["6.2"] },
    { "id": 14, "tasks": ["6.3"] },
    { "id": 15, "tasks": ["6.4", "6.5", "6.6", "6.7"] },
    { "id": 16, "tasks": ["6.8", "6.9"] },
    { "id": 17, "tasks": ["6.10", "7.1"] },
    { "id": 18, "tasks": ["7.2"] },
    { "id": 19, "tasks": ["7.3", "7.4", "7.5"] },
    { "id": 20, "tasks": ["7.6", "7.7"] },
    { "id": 21, "tasks": ["8"] },
    { "id": 22, "tasks": ["9.1"] },
    { "id": 23, "tasks": ["9.2", "9.3"] },
    { "id": 24, "tasks": ["9.4", "9.5"] },
    { "id": 25, "tasks": ["10"] },
    { "id": 26, "tasks": ["11.1", "11.2"] },
    { "id": 27, "tasks": ["11.3", "11.5"] },
    { "id": 28, "tasks": ["11.4", "11.6", "11.7"] },
    { "id": 29, "tasks": ["12.1", "12.2", "13.1"] },
    { "id": 30, "tasks": ["12.3", "13.2"] },
    { "id": 31, "tasks": ["12.4", "13.3"] },
    { "id": 32, "tasks": ["12.5", "13.4"] },
    { "id": 33, "tasks": ["13.5"] },
    { "id": 34, "tasks": ["13.6"] },
    { "id": 35, "tasks": ["14"] },
    { "id": 36, "tasks": ["15.1"] },
    { "id": 37, "tasks": ["15.2", "16.1", "16.2", "16.4", "16.7", "16.8"] },
    { "id": 38, "tasks": ["16.3", "16.5", "16.6"] },
    { "id": 39, "tasks": ["16.9", "16.10", "16.11"] },
    { "id": 40, "tasks": ["17"] }
  ]
}
```
