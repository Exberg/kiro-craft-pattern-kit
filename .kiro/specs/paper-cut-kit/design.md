> **Superseded in part.** Islands, bridges, Ghost_Bridges, the Validation_Report, Min_Feature_Width, Min_Bridge_Width, the MCP_Server, and the Validate_Hook have been removed from the kit. Pieces your cuts fully surround now fall out, and a scrape (`etch`) tool replaces bridges. `.kiro/steering/craft-rules.md` describes the current behavior. Ignore requirements and tasks below that mention the removed features.

# Design Document

## Overview

Paper Cut Kit is a Kiroween 2026 Skeleton Crew submission with two parts: the **Starter_Kit** (the product a developer clones and keeps) and two **Demo_Apps** (deletable examples). The Starter_Kit is a pnpm monorepo whose Engine lives under `kiro_papercut_kit/`: a pure TypeScript geometry Core_Library in `kiro_papercut_kit/core` and a stdio MCP_Server in `kiro_papercut_kit/mcp`. The two Demo_Apps live in `my_apps/` and supply only input, rendering, theming, and asset loading.

The architecture follows a **Skeleton Crew** principle: the Core_Library is lean but flexible. Every geometric capability is a small, composable pure function; the engine backend sits behind one interface so it can be swapped; apps own all platform concerns (Pointer Events, WebGL, canvas rasterization, download, asset loading). The same core build serves Node (MCP, tests) and the browser (apps) unchanged. The layout mirrors Kiro-InteractionKit so that a developer knows where their code goes and what they can leave alone (Req 1).

```
kiro-papercut-kit/
├── package.json            # root scripts: build, test, smoke (pnpm -r)
├── pnpm-workspace.yaml     # packages: kiro_papercut_kit/*, my_apps/*
├── tsconfig.base.json
├── setup.sh                # macOS/Linux setup (Req 3)
├── setup.bat               # Windows setup (Req 3)
├── README.md               # clone → setup → try → delete → create (Req 4)
├── kiro_papercut_kit/      # the Engine (developers use, do not edit)
│   ├── core/               # Core_Library: pure geometry, no DOM
│   └── mcp/                # MCP_Server: stdio MCP server
├── my_apps/                # Apps_Folder (Demo_Apps + developer apps)
│   ├── stencil-forge/      # Vite + vanilla TS + twgl
│   │   ├── assets/         # Asset_Folder (Placeholder_Assets)
│   │   └── designs/        # Design_Folder (Saved_Designs, Req 22.5–22.9)
│   └── papel-picado/       # Vite + vanilla TS + twgl
│       ├── assets/         # Asset_Folder (Placeholder_Assets)
│       └── designs/        # Design_Folder (Saved_Designs)
└── .kiro/
    ├── steering/           # craft-rules.md, architecture.md (Req 22)
    ├── hooks/              # validate-on-save.kiro.hook, glob my_apps/** (Req 22.3)
    ├── skills/             # four SKILL.md skills (Req 23)
    ├── settings/           # mcp.json registers the MCP_Server (Req 21.7)
    └── specs/              # this spec
```

### Data flow

```
pointer samples ─► Stroke_Processor ─► Operation ─► Operation_Log
                                                      │
                                           Replayer (fold-aware)
                                                      ▼
   Mask_Texture ◄── rasterize ◄──  Design (polygons+holes) ──► Island_Detector ──► Bridge_Builder
   (Stencil Forge)                      │                          │                  │
                                        ▼                          ▼                  ▼
                                    Exporter                 Validator          Operation_Log (bridge ops)
```

## Architecture

The Starter_Kit is layered so that a single pure core serves every consumer unchanged:

- **`kiro_papercut_kit/core` (Core_Library — pure geometry).** No DOM, no browser APIs, no UI framework (Req 2.1, 2.2). Compiled with a `tsconfig` whose `lib` excludes `DOM`. It owns every geometric capability — parsing (including Cutting_SVG documents), cutting, folding, stroke cleanup, Live_Preview computation, Island detection, Bridge building, validation, export — as small composable pure functions, and it contains zero asset-loading code (Req 2.7). The only backend dependency, the polygon engine, is reached through the `GeometryEngine` interface so it can be swapped.
- **`kiro_papercut_kit/mcp` (MCP_Server — stdio).** Wraps Core_Library functions as `check_cuttable`, `add_bridges`, and `validate` tools on `@modelcontextprotocol/sdk`'s stdio transport (Req 21). It performs no geometry of its own (Req 21.4). SVG inputs are treated as Cutting_SVG documents and converted with core's `parseCuttingSvg`. Because an SVG carries no bridge records, narrow-bridge findings are only produced when `validate` receives an Operation_Log; for SVG input, thin bridges show up as thin-feature findings instead.
- **`my_apps/stencil-forge` and `my_apps/papel-picado` (Demo_Apps — Vite + vanilla TS).** Each Demo_App owns only platform concerns: Pointer Events, WebGL rendering (twgl), canvas rasterization, theming, asset loading, and download. All geometry is delegated to Core_Library public functions imported only from `kiro_papercut_kit/core` (Req 2.3, 2.4). Each builds to a static directory deployable to GitHub Pages or Vercel without a server runtime (Req 2.6).

Dependencies point one direction: apps and mcp depend on core; core depends on nothing but the engine adapter. This boundary is the mechanical guarantee behind "apps import Engine code only from `kiro_papercut_kit/core`" and "Core stays DOM-free and asset-free," and it is what the architecture Steering_Doc (Req 22.2) records.

```
┌──────────────┐   ┌───────────────┐        ┌───────────────────────┐
│ stencil-forge│   │ papel-picado  │        │ kiro_papercut_kit/mcp │
│ (twgl, DOM,  │   │ (twgl, DOM,   │        │ (stdio)               │
│  assets)     │   │  assets)      │        │                       │
└──────┬───────┘   └──────┬────────┘        └──────┬────────────────┘
       │  public geometry fns                      │
       └───────────────┬──────────────────────────┘
                       ▼
            ┌────────────────────────┐   ┌────────────────────┐
            │ kiro_papercut_kit/core │──▶│ GeometryEngine seam │
            │ (pure, no DOM)         │   │ clipper2-ts adapter │
            └────────────────────────┘   └────────────────────┘
```

### Monorepo and workspace layout (Req 1)

`pnpm-workspace.yaml` lists two globs so the Engine packages and every app are discovered without edits when a new app folder is added (Req 1.4):

```yaml
packages:
  - "kiro_papercut_kit/*"
  - "my_apps/*"
```

Root `package.json` scripts drive every workspace in a single non-watch pass (Req 1.5):

```jsonc
{
  "scripts": {
    "build": "pnpm -r build",
    "test":  "pnpm -r --no-sort test -- --run",
    "smoke": "pnpm --filter @paper-cut-kit/core smoke"
  }
}
```

Because `@paper-cut-kit/core` is linked with the `workspace:*` protocol, `mcp` and both apps resolve it without publishing. When the Demo_Apps are deleted from `my_apps/`, the globs simply match fewer packages and `pnpm -r build` / `test` run against the Engine packages alone (Req 1.6) — no workspace edits required.

## Open-Point Resolutions

### Geometry_Engine: `clipper2-ts` (countertype), behind a `GeometryEngine` interface

**Decision.** Use [`clipper2-ts`](https://github.com/countertype/clipper2-ts) as the default backend, wrapped behind a narrow `GeometryEngine` interface in core. This is the choice documented in the README (Req 4.7).

**Justification.**
- **Pure TS, no load step.** It is a native TypeScript port shipped as ES modules with no WebAssembly instantiation. That matters here because the *same* core module must run in three contexts — the browser apps (Vite), the Node MCP server, and Vitest — with identical behaviour and zero async init. A WASM backend forces an async `locateFile`/instantiate step and bundler asset wiring in every consumer.
- **Required features present.** It provides boolean difference/union/intersection/xor, polygon offsetting (`inflatePaths` with `JoinType.Round`, `EndType.Round`/`Polygon`), and PolyTree output — the exact set Req 2 (engine purity), 6.1–6.2, 9.1, and 10.1 call for.
- **Integer coordinates.** It operates on integers within the JS safe-integer range (2^53) and throws on overflow, which fits our `Integer_Coordinates` model (scale factor below) and gives deterministic replay (Req 7.2).
- **License and maintenance.** Boost Software License 1.0 (same as upstream Clipper2), actively maintained in 2026, and it tracks the current `PolyClipping/Clipper2` repository after the original was archived. ([engine README](https://github.com/countertype/clipper2-ts))

**Tradeoff and mitigation.** `clipper2-ts` is slower than [`Clipper2-WASM`](https://github.com/ErikSom/Clipper2-WASM). For designs up to ~2,000 vertices at 30 updates/s (Req 14.2, 16.8) the pure-TS path is adequate, and avoiding WASM removes the largest source of cross-environment friction. Because the backend is reached only through the `GeometryEngine` interface, a WASM implementation can be dropped in later for heavy designs without touching callers. Triangulation is deprecated upstream and unused here (we rasterize for the mask instead), so its removal does not affect us.

Content was rephrased for compliance with licensing restrictions.

### WebGL helper: `twgl`

**Decision.** Use `twgl` in both Demo_Apps; do not use `regl` or Three.js (Req 16.1 permits regl or twgl).

**Justification.** The renderer is a single full-screen quad driven by one fragment shader (Req 16.1). `twgl` is a thin helper over raw WebGL that removes boilerplate (program/uniform/texture setup) while leaving you to write the shader and render loop yourself — exactly this job, at a few KB. `regl` imposes a functional, stateless command abstraction that is heavier than needed for one quad and is widely regarded as a poor fit for simple single-shader use. ([twgl docs](https://twgljs.org/docs/), [webgl libs comparison](https://github.com/jsulpis/webgl-libs-comparison)) Content was rephrased for compliance with licensing restrictions.

### Monorepo tooling: pnpm workspaces

**Decision.** pnpm workspaces with the `workspace:*` protocol; root scripts run `pnpm -r`. No Turbo/Nx.

**Justification.** pnpm's content-addressed store and strict, non-flat `node_modules` prevent phantom dependencies — the single best mechanical guard for Req 2.1/2.2 (core must not even *accidentally* resolve a DOM or UI-framework dependency). `workspace:*` links `@paper-cut-kit/core` into `mcp` and both apps without publishing. npm workspaces would also work but its hoisting makes undeclared-dependency leakage easy. A task runner is unnecessary at four packages; `pnpm -r --filter` covers the root build/test/smoke scripts (Req 1.5, 24.6) and stays lean.

### PDF export: `pdf-lib`

**Decision.** Generate the Printable_Stencil PDF in core with `pdf-lib`.

**Justification.** Req 12.3 requires a 1:1 mm PDF with the same content as the Printable_Stencil SVG, and export lives in core (Req 2.4), which forbids the DOM. `pdf-lib` is pure JavaScript with no DOM or canvas dependency, runs identically in Node and the browser, and draws vector paths directly. We set the page box in PDF points using `pt = mm × 72 / 25.4`, then emit one filled path per solid ring and unfilled (even-odd hole) paths for cuts — the vector twin of the SVG path builder, sharing the same `Design`→path serialization. Alternatives that rasterize an SVG (jsPDF + canvas) are rejected because they need the DOM and would break the core's DOM-free contract.

## Setup Scripts (Req 3)

`setup.sh` (macOS/Linux) and `setup.bat` (Windows) perform the same steps in the same order (Req 3.1). Both are thin wrappers over the same logic; the `.bat` mirrors the `.sh` step for step.

1. **Tool checks (Req 3.2).** Read `node --version` and `pnpm --version`. Require Node.js ≥ 20 and pnpm ≥ 9 by comparing the parsed major (and, for the boundary, minor) version.
2. **Fail fast on missing/old tools (Req 3.3).** If either tool is missing or below the required version, print the tool name, the required version, and an install link (`https://nodejs.org` / `https://pnpm.io/installation`), then exit with a non-zero status.
3. **Install (Req 3.4).** On passing checks, run `pnpm install` at the repository root to install all workspace dependencies.
4. **Smoke_Test (Req 3.5).** On a successful install, run `pnpm smoke`, which builds the Engine and runs a sample Design through cut → Bridge insertion → validation in the Core_Library and confirms a piece count of 1 (Req 24.6).
5. **Fail fast on step failure (Req 3.6).** If install or the Smoke_Test fails, print the name of the failing step and exit with a non-zero status.
6. **Next steps (Req 3.7).** On a passing Smoke_Test, print the dev command for each Demo_App *present* in `my_apps/` (discovered by listing the directory, so deleting an app drops its line) and a pointer to the README section on creating a new app.
7. **Idempotence (Req 3.8).** Every step is safe to re-run: `pnpm install` converges to the same lockfile state, and the Smoke_Test has no side effects, so a second run on an already set-up repository completes with the same result as the first.

Exit-code contract (the mechanical guarantee for Req 3.3/3.6): the script `set -e` (bash) / `if errorlevel` (bat) so any non-zero sub-step aborts with that failing step named and a non-zero process exit.

```
check node >=20 ──fail──► print tool+version+link, exit 1
      │ ok
check pnpm >=9  ──fail──► print tool+version+link, exit 1
      │ ok
pnpm install    ──fail──► print "install failed", exit 1
      │ ok
pnpm smoke      ──fail──► print "smoke test failed", exit 1
      │ ok
print next steps (per present Demo_App) + README pointer, exit 0
```

## Components and Interfaces

All public types live under `@paper-cut-kit/core` (package at `kiro_papercut_kit/core`). Coordinates: `Pt = { x: number; y: number }` in **sheet millimetres** at the API boundary; integer conversion is internal to the engine layer.

### Integer coordinate model

```ts
// Scale factor: 1 mm = 1000 integer units (micrometre grid).
// Max sheet ~1000 mm ⇒ ~1e6 units, far inside the 2^53 safe range.
export const SCALE = 1000;
export const toInt  = (v: number): number => Math.round(v * SCALE);
export const toMm   = (i: number): number => i / SCALE;
```

Round-trip error is at most 0.5 unit by construction, satisfying Req 5.4 (≤ 1 unit).

### GeometryEngine (backend seam)

```ts
export type Ring = Pt[];                 // closed ring, first≠last enforced internally
export type Polygon = { outer: Ring; holes: Ring[] };
export type Design = Polygon[];          // solid regions with holes, sheet mm

export interface PolyNode {
  ring: Ring;
  isHole: boolean;
  children: PolyNode[];
}

export interface GeometryEngine {
  difference(subject: Design, clip: Design): Design;
  union(a: Design, b: Design): Design;
  intersect(subject: Design, clip: Design): Design;
  offsetOpen(path: Pt[], halfWidths: number[]): Design;  // round caps, per-sample width
  offsetClosed(poly: Polygon, delta: number): Design;
  /** PolyTree: outer rings are solids, their direct children are holes,
   *  grandchildren are nested solids (Islands inside holes), etc. */
  tree(design: Design): PolyNode[];
}
```

`clipper2-ts` adapter converts `Pt[]` ↔ its `{x,y}[]` integer paths via `SCALE`, uses `FillRule.NonZero` for strokes (Req 13.4) and even-odd for ring interpretation, and builds `PolyNode[]` from its PolyTree result.

### Shape_Parser (Req 5)

```ts
export type ParseOk<T>  = { ok: true; value: T };
export type ParseErr    = { ok: false; error: string; offset: number };
export type Result<T>   = ParseOk<T> | ParseErr;

export function parseSvgPath(d: string, flattenTolMm?: number): Result<Design>;
export function parsePolygon(points: Pt[]): Result<Polygon>;
```

- Flattens cubic/quadratic Béziers and arcs adaptively until the chord deviation ≤ `flattenTolMm` (default 0.05 mm) → Req 5.1.
- On the first invalid token, returns `{ offset }` as the character index → Req 5.3.
- `parsePolygon` closes the ring and preserves vertices → Req 5.2.

### Cutter (Req 6)

```ts
export function applyGouge(d: Design, lasso: Polygon, sheet: SheetBox): Design;
export function applyBlade(
  d: Design, path: Pt[], halfWidths: number[], sheet: SheetBox
): Design;
```

Each cut region is clipped to `sheet` first (Req 6.4); a zero-area region returns the input design unchanged (Req 6.5). Gouge subtracts the closed lasso via boolean difference (Req 6.1); blade offsets use round caps, with `halfWidths` carrying per-sample pressure (Req 6.2–6.3).

### OperationLog and Replayer (Req 7)

See the data model section. The Replayer is fold-aware: it maintains the active `Folder` state while replaying so that cut operations recorded on a folded stack reproduce every layer.

### Folder (Req 8) — see Fold model below.

### Island_Detector (Req 9)

```ts
export interface IslandResult {
  main: Polygon;         // largest-area solid
  islands: Polygon[];    // every other top-level solid
}
export function detectIslands(d: Design): IslandResult;
```

Algorithm: build the PolyTree via `engine.tree(d)` (Req 9.1). Each top-level `PolyNode` with `isHole === false` is a solid piece (its direct hole children become the polygon's `holes`; nested solids inside a hole are themselves separate top-level pieces for connectivity and are recursed). Compute signed area for each solid piece; the max-area piece is `main` (Req 9.2), the rest are `islands`. One piece ⇒ empty island list (Req 9.3).

### Bridge_Builder (Req 10) — see Bridge algorithm below.

### Validator and Material_Preset (Req 11)

```ts
export interface MaterialPreset {
  name: string;
  minFeatureWidthMm: number;
  minBridgeWidthMm: number;
  maxSheetMm: { w: number; h: number };
  defaultBladeWidthMm: number;
}
export const PRESETS: Record<'paper'|'cardstock'|'pumpkin', MaterialPreset>;
export function getPreset(name: string): Result<MaterialPreset>;   // unknown name → error (Req 21.5)

export interface Finding { kind: 'island'|'thin-feature'|'narrow-bridge'|'sheet-size';
  location: Pt; measuredMm?: number; limitMm?: number; }
export interface ValidationReport {
  pieceCount: number; passing: boolean; findings: Finding[];
}
export function validate(d: Design, sheet: SheetBox, preset: MaterialPreset,
  bridges: BridgeRecord[]): ValidationReport;
```

The built-in presets are `paper`, `cardstock`, and `pumpkin` (Req 11.1); a custom preset passed in place of a built-in applies its own limits (Req 11.7). Starting preset values (mm), to be tuned against real material before release; the craft-rules Steering_Doc must match whatever ships, and a sync test enforces it (Req 22.1):

| Preset | Min feature | Min bridge | Max sheet | Default blade |
|---|---|---|---|---|
| `paper` | 0.8 | 1.0 | 297 × 420 | 0.5 |
| `cardstock` | 1.5 | 2.0 | 305 × 305 | 0.8 |
| `pumpkin` | 6 | 8 | 300 × 250 | 3 |

Thin-feature width is measured by negative/positive offset probing: a region is thinner than `w` where `offsetClosed(poly, -w/2)` erases it (Req 11.3). Narrow bridges are measured from their recorded widths (Req 11.4). A sheet larger than `maxSheetMm` yields a sheet-size finding with dimensions and limit (Req 11.5). The report passes only when pieceCount is 1 with no findings (Req 11.6).

### Exporter (Req 12)

```ts
export function toCuttingSvg(d: Design, sheet: SheetBox): { svg: string; warning?: string };
export function toPrintableSvg(d: Design, sheet: SheetBox): { svg: string; warning?: string };
export function toPrintablePdf(d: Design, sheet: SheetBox): Promise<{ pdf: Uint8Array; warning?: string }>;
export function toPreview(d: Design): Polygon[];   // renderer-neutral, sheet mm (Req 12.4)
export function parseCuttingSvg(markup: string): Result<{ sheet: SheetBox; design: Design }>;
```

SVG and PDF share one ring→path-string builder so the PDF matches the SVG (Req 12.3). `toPrintablePdf` is async because `pdf-lib`'s `PDFDocument.save()` returns a Promise.

`parseCuttingSvg` (in `svg-doc.ts`) is the inverse of `toCuttingSvg` and is what the MCP tools use to turn SVG markup into a Design. It assumes the input is a Cutting_SVG: the Sheet comes from the root `width`/`height` attributes in mm, and every `<path d>` is one cut boundary parsed with `parseSvgPath`. The Design is the Sheet rectangle minus the even-odd union of the cut boundaries. It uses a DOM-free attribute scanner, and errors name the failing path index and character offset. Arbitrary artwork SVGs (filled shapes, transforms, non-mm units) are not interpreted. Multi-piece designs attach a warning with the island count (Req 12.6). Cutting_SVG emits `mm` units and one path per cut boundary (Req 12.1), Printable_Stencil SVG fills solids and leaves cuts unfilled at 1:1 mm (Req 12.2), and Cutting_SVG round-trips through `parseSvgPath` within 0.05 mm (Req 12.5).

### Stroke_Processor (Req 13, in core)

```ts
export function rdp(points: Pt[], epsilon: number): Pt[];
export function chaikin(points: Pt[], iterations: number, closed: boolean): Pt[];
export function processStroke(samples: Pt[], mode: 'gouge' | 'blade'): Pt[]; // sheet mm
export function closeStroke(samples: Pt[], closingDistMm: number): Result<Polygon>; // Req 13.2–13.3
export function resolveNonZero(ring: Pt[]): Design;          // Req 13.4
export function pressureToHalfWidths(pressures: number[], preset: MaterialPreset): number[];
```

Stroke cleanup is pure geometry shared by both apps, so it lives in core (Req 2.4, 13). It applies Ramer–Douglas–Peucker simplification followed by Chaikin (or Catmull-Rom) smoothing (Req 13.1). Apps only capture Pointer Events and map screen samples to sheet coordinates. `closeStroke` returns a closed polygon when the last sample is within the closing distance of the first (Req 13.2) and a not-closed error otherwise (Req 13.3); self-intersecting closed strokes are resolved with a non-zero fill rule (Req 13.4). `pressureToHalfWidths` maps pressure into blade widths in [Min_Feature_Width, 3 × default blade width] and halves them (Req 13.5).

### Live preview computation — Cut_Previewer (Req 14, in core)

```ts
export function computeProvisional(
  design: Design, op: Operation,
  ctx: { sheet: SheetBox; preset: MaterialPreset; foldState?: FoldState }
): { design: Design; islands: Polygon[]; ghostBridges: { a: Pt; b: Pt; widthMm: number }[]; ops: Operation[] };
```

The function applies the candidate cut (through the fold stack when `foldState` is given), runs `detectIslands`, and runs `addBridges` to obtain Ghost_Bridge segments without committing them or touching the Operation_Log (Req 14.1). It returns the cut op plus bridge ops so the app commits them as one Commit_Group (Req 14.3). Apps call it once per animation frame while the pointer is down and render the result; for designs up to 2,000 vertices it returns within 33 ms (Req 14.2).

### App surfaces (not in core)

- **Pointer capture** (Pointer Events, pressure, screen → sheet mapping) — Req 15.1.
- **Auto-close, blade commit, pressure width, pointercancel discard** — Req 15.2–15.8.
- **Live_Preview rendering** (red-glow islands, Ghost_Bridges from `computeProvisional`) — Req 15.6.
- **Pumpkin_Renderer** (twgl fragment shader) — Req 16; see Shader design.
- **Pointer→surface mapping, Carvable_Region clamp, mask upload** — Req 17.
- **Fold interaction, View_Rotation, snap, Unfolded_Preview** — Req 18–19.
- **Asset_Loader** (Asset_Manifest, fallbacks, console warning) — Req 20; see Asset model.
- **Operation_Log download** into the Design_Folder from the export action — Req 22.8; see Saved designs.

## Data Models

### Operation and OperationLog (Req 7)

```ts
export type Operation =
  | { type: 'gouge'; lasso: Pt[] }                                   // closed
  | { type: 'blade'; path: Pt[]; halfWidths: number[] }
  | { type: 'fold';  line: { a: Pt; b: Pt } }                        // sheet coords; the folded view shares the frame of the never-moved layer
  | { type: 'unfold' }                                               // remove most recent fold (LIFO)
  | { type: 'bridge'; a: Pt; b: Pt; widthMm: number };

export interface OperationLog {
  schemaVersion: number;             // Req 7.6
  sheet: SheetBox;                   // { w, h } mm
  presetName: string;
  ops: Operation[];
}
```

- Every edit appends an `Operation` (Req 7.1).
- **Undo and redo work on Commit_Groups.** A `History` (in `history.ts`) records each `commit(ops[])` as one Commit_Group, so a cut and its auto-inserted bridges undo together (Req 14.3). **Undo** drops the last group and replays (Req 7.3); **redo** re-appends the last undone group and replays (Req 7.4). Any new commit clears the redo stack. The log itself stays the single source of truth.
- The **`unfold`** op exists so that cuts made after the user presses Unfold replay against an unfolded sheet, and so that unfold removes the most recent fold in last-in-first-out order (Req 8.5). Without it, a replayed log would apply later cuts as if the stack were still folded.
- `serialize`/`parse` are JSON; parse validates `schemaVersion` and each op, returning the index of the first invalid op on failure (Req 7.5–7.7).
- Determinism (Req 7.2) holds because replay uses only integer-grid engine operations with no floating accumulation across replays.

### SheetBox

```ts
export interface SheetBox { w: number; h: number; } // mm, origin at (0,0)
```

## Fold Model (Req 8)

A **Fold_Transform** is an affine reflection across the fold line `L` (arbitrary angle, Req 8.4). For line through points `a,b` with unit direction `û` and unit normal `n̂`, reflection of point `p`:

```
reflectL(p) = p - 2 ((p - a) · n̂) n̂
```

### Layers

A fold doubles the stack. After `k` folds there are up to `2^k` **Layers** (Req 8.2), capped at 64 by the Papel_Picado_Studio app (Req 18.8). Each `Layer` holds:

```ts
export interface Layer {
  transform: Mat3;    // composed sheet→folded-view affine (identity or reflections)
  coverage: Polygon;  // covered region in folded-view coordinates
}
```

Folding step `i` with line `Lᵢ` (expressed in folded-view coords of the current stack) adds a reflecting Fold_Transform (Req 8.1):
1. Split each existing layer's `coverage` by `Lᵢ` into the *stationary* half `S` and the *moving* half `M`.
2. Keep `S` layers unchanged.
3. For each `M`, produce a new layer with `transform' = reflectLᵢ ∘ transform` and `coverage' = reflectLᵢ(M)` (now stacked onto the stationary side).
4. Drop any layer whose coverage has zero area (Req 8.7).

### Cutting a folded stack (Req 8.3)

A cut region `C` (in folded-view coords) is applied per layer:

```
for each layer ℓ:
    Cℓ = ℓ.transform⁻¹ ( C ∩ ℓ.coverage )     # map clipped cut into sheet coords
cutRegionSheet = ⋃ℓ Cℓ
Design := engine.difference(Design, cutRegionSheet)
```

The cut is first clipped to each layer's coverage, then mapped through that layer's inverse transform into sheet coordinates, then unioned, then subtracted once in sheet space. The Design is always stored in **unfolded sheet coordinates** (Req 18.4); the fold is a view/replay concept.

### Unfold (Req 8.5–8.6)

Because the Design already lives in sheet coordinates, unfolding is just rendering the Design with the identity transform; it contains every cut mapped through every Layer by construction of the cutting step (Req 8.6). Unfolding is recorded as an `{ type: 'unfold' }` Operation that removes the most recent active fold in LIFO order (Req 8.5). During replay it resets the `FoldState` to the single identity layer over the full Sheet, so later cuts apply to the flat sheet and later folds start a new stack.

### Fold-symmetry property (Req 24.4) — precise statement

Let `C` be the committed cut region in folded-view coordinates, `{ℓ : ℓ ∈ Layers}` the active layers at commit time, and let `U` be the unfolded Design's *cut set* (sheet-minus-design, i.e. the removed material). Per-layer correspondence:

```
U  =  ⋃_{ℓ ∈ Layers}  ℓ.transform⁻¹ ( C ∩ ℓ.coverage )
```

That is, **the unfolded cut set equals the union over all layers of the stack cut clipped to that layer's coverage and mapped through that layer's inverse transform.** This holds for fold lines at arbitrary angles and for multi-fold stacks, because every layer transform is a composition of reflections and the cutting step subtracts exactly this union.

Two consequences used as test oracles:
- **Reflection invariance per fold line.** For any single fold line `Lᵢ` in the sequence, the final unfolded cut set is invariant under `reflectLᵢ` *restricted to the pair of coverages that `Lᵢ` separates*: for layers `ℓ` and its mirror `ℓ' = reflectLᵢ∘ℓ`, `reflectLᵢ(U ∩ dom(ℓ)) = U ∩ dom(ℓ')`, where `dom(ℓ) = ℓ.transform(ℓ.coverage)` is the layer's footprint in sheet space.
- **Coverage partition.** The layer footprints `{dom(ℓ)}` tile the sheet with pairwise zero-area overlap, so `U` is the disjoint union of the per-layer images.

## Bridge Algorithm (Req 10)

Input: `Design`, `IslandResult`, active `MaterialPreset`, `SheetBox`.

```
for each island I in islands:
    connected := union(main, bridges-added-so-far)   # grows as we attach
    (p, q)    := shortestSegment(boundaryOf(I), boundaryOf(connected))
    w         := preset.minBridgeWidthMm
    strip     := offsetOpen([p, q], [w/2, w/2])       # rectangle with round caps
    strip     := strip ∩ sheet                        # keep inside sheet (Req 10.5 guard)
    if widthOf(strip) < w  OR  strip escapes sheet:
        unreconnectable.push(locationOf(I))
        continue
    Design    := union(Design, strip)
    record Operation { type:'bridge', a:p, b:q, widthMm:w }   # Req 10.4
if unreconnectable not empty:
    return Err({ islands: unreconnectable })          # Req 10.5
assert detectIslands(Design).islands.length === 0     # Req 10.3
```

- Each Bridge runs along the **shortest segment** between the Island boundary and the connected-material boundary (Req 10.1), computed as the minimum point-to-segment distance over island-boundary vertices against connected-boundary edges (and vice-versa), yielding the connecting endpoints `p,q`.
- Each bridge has width ≥ `Min_Bridge_Width` (Req 10.2); attaching bridges greedily and recomputing the connected set guarantees a final piece count of 1 (Req 10.3).
- No islands ⇒ return the Design unchanged (Req 10.6).

## Shader Design — Pumpkin_Renderer (Req 16)

One full-screen quad; all pumpkin appearance is in the fragment shader. twgl supplies the program, the quad buffer, and uniform/texture binding (Req 16.1).

### Uniforms

```glsl
uniform vec2  uResolution;
uniform float uTime;         // candle flicker
uniform float uViewRot;      // View_Rotation, radians (Req 16.2)
uniform int   uRibCount;     // n (Req 16.3)
uniform sampler2D uMask;     // Mask_Texture: carved = 1 (Req 17.4)
uniform float uWallThick;    // rim sample offset (Req 16.5)
uniform bool  uBackWall;     // back-wall glow toggle (Req 16.6)
```

### Per-pixel surface model

```glsl
// Map fragment to ellipsoid front face; discard outside the silhouette.
vec2 uv = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;   // [-1,1]
float r2 = dot(uv, uv);
if (r2 > 1.0) discard;                 // outside pumpkin disc
float z = sqrt(1.0 - r2);              // ellipsoid front, unit sphere approx
vec3  N = normalize(vec3(uv, z));      // ellipsoid normal (Req 16.2)

float lon = atan(N.x, N.z) + uViewRot; // longitude = atan2(x,z)+rot (Req 16.2)
float lat = asin(N.y);                 // latitude  = asin(y)        (Req 16.2)
```

### Appearance terms

- **Rib shading** (Req 16.3): `float rib = 0.5 + 0.5 * cos(float(uRibCount) * lon);` modulates base orange diffuse `N.z`.
- **Stencil sampling → Stencil_Coordinates** (Req 17.1): map `(lon,lat)` to texture UV over the Carvable_Region (`lon ∈ ±60°`, `lat ∈ ±50°`): `vec2 st = vec2(lon/ (2.0*RAD60), lat/(2.0*RAD50)) + 0.5;`
- **Carved interior + candle glow** (Req 16.4): where `texture(uMask, st).r > 0.5`, output a dark interior tinted by a time-varying glow `glow = mix(0.6,1.0, 0.5+0.5*sin(uTime*flickerFreq + hash))` in warm color.
- **Wall-thickness rim** (Req 16.5): sample the mask at `st + uWallThick * gradientDir`; a pixel carved at center but solid at the offset is a cut edge → draw a bright rim band.
- **Back-wall glow** (Req 16.6, when `uBackWall`): sample the mask at longitude `lon + π` mapped to `st`; if carved there, add dim interior light on the back wall.

Rotation (Req 16.7) drives `uViewRot` from drag deltas over the full 360° when no carving tool is active. Target ≥ 30 fps at 1080p (Req 16.8) is comfortable for one quad and a handful of texture taps.

### Carving on the pumpkin (Req 17)

The app maps each pointer sample through the inverse of the projection above to `(lon, lat)` and then to Stencil_Coordinates (Req 17.1); samples outside the Carvable_Region are clamped to its boundary (Req 17.2), which is also drawn as a visible outline (Req 17.3). On each committed cut, the app rasterizes the Design to an offscreen canvas and uploads it as the Mask_Texture before the next frame (Req 17.4). Stencil_Forge uses the `pumpkin` preset by default (Req 17.5) and exports a Printable_Stencil with Bridges inserted plus the Validation_Report summary (Req 17.6).

## Asset Model (Req 20)

Asset loading lives entirely in Demo_App code; the Core_Library has none (Req 2.7, 20). Each Demo_App keeps an Asset_Folder at `my_apps/<app>/assets/` and an Asset_Manifest in its source that lists every expected file name with its built-in fallback (Req 20.1).

```ts
// my_apps/<app>/src/assets.ts  (app layer, not core)
export interface AssetEntry {
  name: string;                 // file name looked for in assets/
  kind: 'image' | 'sound';
  fallback: string;             // built-in default (data URI or bundled import)
}
export const MANIFEST: AssetEntry[];

export interface LoadedAssets { get(name: string): HTMLImageElement | AudioBuffer; }
// `loader` is injectable so tests can simulate a missing file; it defaults to fetching from the Asset_Folder.
export async function loadAssets(
  manifest: AssetEntry[],
  loader?: (entry: AssetEntry) => Promise<HTMLImageElement | AudioBuffer>
): Promise<LoadedAssets>;   // never rejects
```

- On start, the Asset_Loader loads every manifest file present in the Asset_Folder (Req 20.2). Images accept SVG/PNG/JPEG/WebP; sounds accept MP3/OGG/WAV (Req 20.3).
- If a named file is missing or fails to load, the loader applies that name's built-in fallback, logs a `console.warn` naming the file, and continues startup (Req 20.4). This is the behavior the required Demo_App test asserts (Req 24.7).
- Because files are referenced by name from the Asset_Folder, replacing a file with one of the same name and rebuilding swaps the asset with zero source changes (Req 20.5). Vite copies the Asset_Folder into each static output directory on build (Req 20.6).

### Placeholder_Assets (Req 20.7–20.9)

All Placeholder_Assets are original art shipped in SVG or PNG (Req 20.9). Each app's Asset_Folder ships these files (names are the manifest entries):

- **Stencil_Forge** (Req 20.7): `pumpkin-skin.png` (skin texture), `scene-bg.svg` (background), `candle-glow.png` (glow sprite), and tool/action UI icons `icon-gouge.svg`, `icon-blade.svg`, `icon-rotate.svg`, `icon-export.svg`, `icon-undo.svg`, `icon-redo.svg`.
- **Papel_Picado_Studio** (Req 20.8): `tissue-swatches.svg` (color swatches), `banner-string.svg` (papel picado banner string), `scene-bg.svg` (background), and tool/action UI icons `icon-gouge.svg`, `icon-blade.svg`, `icon-fold.svg`, `icon-unfold.svg`, `icon-export.svg`, `icon-undo.svg`, `icon-redo.svg`.

Each app applies Halloween (Stencil_Forge) or Día de Muertos (Papel_Picado_Studio) theming over these assets (Req 22.4).

## MCP Server (Req 21)

`kiro_papercut_kit/mcp` exposes three tools over the `@modelcontextprotocol/sdk` stdio transport (Req 21.6); all results come from Core_Library calls (Req 21.4):

- **`check_cuttable`** (Req 21.1): accepts Cutting_SVG markup + a Material_Preset name; returns piece count, Island locations, and pass/fail. Parses with `parseCuttingSvg`, runs `detectIslands` + `validate`.
- **`add_bridges`** (Req 21.2): accepts Cutting_SVG markup + preset name; runs `addBridges` and returns Cutting_SVG markup with Bridges inserted and the resulting piece count.
- **`validate`** (Req 21.3): accepts Cutting_SVG markup *or* a serialized Operation_Log + preset name; returns the full Validation_Report as structured JSON plus a human-readable text summary.

Malformed SVG, an invalid Operation_Log, or an unknown preset name is converted into an MCP tool error whose message names the invalid input (Req 21.5). The pattern-generation stretch tool, if added, must produce output that passes `check_cuttable` for the requested preset (Req 21.8).

### MCP_Config (Req 21.7)

`.kiro/settings/mcp.json` registers the server with a command that starts it from the repository root after setup completes:

```jsonc
{
  "mcpServers": {
    "paper-cut-kit": {
      "command": "pnpm",
      "args": ["--filter", "@paper-cut-kit/mcp", "start"],
      "disabled": false
    }
  }
}
```

## Kiro Steering and Hooks (Req 22)

- **craft-rules Steering_Doc** (`.kiro/steering/craft-rules.md`, Req 22.1): lists Min_Feature_Width, Min_Bridge_Width, max sheet size, and default blade width for each built-in preset. A Vitest sync test asserts these numbers equal the `PRESETS` table in core so the two never drift.
- **architecture Steering_Doc** (`.kiro/steering/architecture.md`, Req 22.2): states the folder layout, that apps in `my_apps/` import Engine code only from `kiro_papercut_kit/core`, that the Core_Library stays free of DOM, UI-framework, and asset-loading code, and that asset loading belongs in app code.
- **Validate_Hook** (`.kiro/hooks/validate-on-save.kiro.hook`, Req 22.3): triggers on file save matching glob `my_apps/**`, derives the app folder from the first two path segments of the saved file (`my_apps/<app>`), runs `pnpm --silent --filter @paper-cut-kit/mcp validate-app <app folder>`, and reports the per-file Island count and thin-feature count.

### Saved designs and the Validate_Command (Req 22.5–22.9)

A running app holds its Design in memory, so the hook needs a file on disk to check. The convention is the Design_Folder: each app keeps Saved_Designs in `my_apps/<app>/designs/`, either serialized Operation_Logs (`*.oplog.json`) or Cutting_SVGs (`*.svg`).

- **Validate_Command** (`kiro_papercut_kit/mcp/src/cli-validate.ts`, exposed as the `validate-app` script). It takes an app folder path and resolves it against the repository root (pnpm sets `INIT_CWD` to the directory the command was started from; `--filter` otherwise changes the working directory to the MCP package). For each Saved_Design it calls the same handler as the MCP `validate` tool (Req 22.5). Operation_Logs use their own `presetName`; Cutting_SVGs use `paper` unless `--preset <name>` is given. Output is one line per file: `<file>: islands=<n> thinFeatures=<n> <pass|fail>`.
- **Empty or missing folder** (Req 22.6): prints `no saved designs in <app>/designs` and exits 0, so a freshly scaffolded app or a Starter_Kit with the Demo_Apps deleted never fails the hook.
- **Malformed file** (Req 22.7): prints the file name and the tool error message, continues with the remaining files, and exits 1.
- **Saving from the app** (Req 22.8): each Demo_App's export action also offers the current Operation_Log as a `.oplog.json` download (`serialize(log)`), which the user saves into the Design_Folder.
- **Samples** (Req 22.9): each Demo_App ships `designs/sample.oplog.json`, so the hook has something to report from the first save.

The `new-papercut-app` skill creates an empty `designs/` folder for each new app.

## Kiro Skills (Req 23)

Each skill is stored at `.kiro/skills/<skill-name>/SKILL.md` with `name` and `description` frontmatter, where `name` equals the folder name (Req 23.1). The Starter_Kit ships exactly these four skills (Req 23.6):

```markdown
---
name: new-papercut-app
description: Scaffold a new Vite + vanilla TS craft app in my_apps/ on the Core_Library.
---
```
- **`new-papercut-app`** (Req 23.2): scaffold a new Vite + vanilla TypeScript app in `my_apps/` that imports `kiro_papercut_kit/core`, includes an Asset_Folder with an Asset_Manifest and fallbacks, and builds/runs with the root scripts. Outline: create folder + `package.json` (`workspace:*` dep on core), `index.html`, `src/main.ts`, `src/assets.ts` manifest, `assets/` with placeholders, an empty `designs/` Design_Folder, wire Pointer Events → core; verify with root build/test.
- **`add-cut-tool`** (Req 23.3): implement a new carving tool as Core_Library functions with Vitest tests first, then call the new functions from app code. Outline: add pure function(s) to the relevant core module, add unit + property tests, export from core index, then consume in the app — never put geometry in the app.
- **`tune-craft-rules`** (Req 23.4): change Material_Preset values in the Core_Library `PRESETS` table and update the craft-rules Steering_Doc to the same values in the same change. Outline: edit `PRESETS`, edit `craft-rules.md`, run the sync test to confirm they match.
- **`fix-uncuttable-design`** (Req 23.5): call the MCP_Server `check_cuttable` tool; when Islands are found, call `add_bridges`; then confirm a passing `check_cuttable` result. Outline: load the Cutting_SVG, run `check_cuttable`, branch on Islands, run `add_bridges`, re-run `check_cuttable` until passing.

## Error Handling

- **Parsing** (`Shape_Parser`, OperationLog parse, MCP inputs): typed `Result`/error objects with precise locators — character offset for SVG (Req 5.3), first-invalid-op index for logs (Req 7.7), input-name message for MCP (Req 21.5). No throwing across the public boundary; the `clipper2-ts` safe-integer overflow throw is caught at the engine adapter and surfaced as a `Result` error.
- **Strokes**: a lasso whose endpoints are too far apart returns a not-closed error (Req 13.3); the app discards the stroke and shows a message (Req 15.3).
- **Bridges**: unreconnectable islands return an error result listing locations rather than a partial design (Req 10.5).
- **Export**: multi-piece designs still export but carry a warning (Req 12.6).
- **Zero-area cuts/layers**: treated as no-ops / dropped silently (Req 6.5, 8.7).
- **Layer cap**: a fold that would exceed 64 Layers is rejected with the limit shown (Req 18.8).
- **Assets**: a missing or failed asset falls back with a console warning and startup continues (Req 20.4).
- **MCP**: each tool wraps core calls and converts any `Result` error into an MCP tool error (Req 21.5); the server runs on stdio (Req 21.6).

## Testing Strategy

- **Vitest unit tests** per core module: shapes, cut, fold, islands, bridges, validate, stroke, preview, export (Req 24.1), covering concrete examples, the error locators, and edge cases (zero-area, single-piece, malformed input).
- **fast-check property tests** (≥ 100 iterations each, tagged `Feature: paper-cut-kit, Property N`) for the invariants in the next section (Req 24.2–24.4).
- **MCP tests** calling each tool with valid and invalid inputs (Req 24.5).
- **Smoke_Test** exposed as a root script the Setup_Scripts call (Req 24.6).
- **Demo_App asset test** asserting the Asset_Loader applies the fallback when a manifest file is missing (Req 24.7).
- **Steering sync test** asserting `craft-rules.md` matches the core `PRESETS` table (Req 22.1).
- **Validate_Command tests** in `kiro_papercut_kit/mcp/test/cli-validate.test.ts` covering a sample Saved_Design, a missing Design_Folder (exit 0), and a malformed file (exit 1, other files still reported) (Req 22.5–22.7).

Property tests use generators for: random polygons within a sheet, random operation logs, random fold sequences (lines at arbitrary angles) plus a cut, and random pressure arrays. PBT suits the core because its functions are pure and input-driven; the shader, pointer input, MCP transport, and asset loading are covered by example/integration tests instead.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

**Property reflection.** From the prework, "single piece ⇒ empty islands" (9.3) is subsumed by the main-piece property (any one-piece design has no non-main solids), so it is kept as an example test rather than a property. The thin-feature (11.3) and narrow-bridge (11.4) findings are combined into one "sub-threshold detection" property since both assert the same metamorphic relation between measured width and findings. The cutter's boolean-difference detail (6.1–6.2) is folded into the cut-within-sheet containment property (6.4) plus examples. Determinism keeps two distinct properties — idempotent replay (7.2) and JSON round-trip (7.5) — because they validate independent guarantees. The testing requirements 24.2/24.3/24.4 are the same invariants as the bridge, replay/JSON, and fold-symmetry properties and are annotated on those properties rather than duplicated. Each remaining property provides unique validation value.

### Property 1: SVG flattening stays within tolerance

*For any* supported SVG path (move, line, cubic, quadratic, arc, close), every vertex of the flattened polygon lies within 0.05 mm of the corresponding point on the source curve.

**Validates: Requirements 5.1**

### Property 2: Integer coordinate round-trip is near-exact

*For any* sheet coordinate within the supported range, converting to Integer_Coordinates and back changes the value by at most one Integer_Coordinates unit.

**Validates: Requirements 5.4**

### Property 3: Cuts never remove material outside the sheet

*For any* Design and any cut region, the Cutter removes no area lying outside the Sheet bounds, and the resulting Design stays within the Sheet.

**Validates: Requirements 6.4**

### Property 4: Replay is deterministic

*For any* Operation_Log, replaying it twice yields Designs whose Integer_Coordinates are identical.

**Validates: Requirements 7.2, 24.3**

### Property 5: JSON serialization round-trips

*For any* Operation_Log, serializing to JSON and parsing back yields a log that replays to a Design identical to the directly replayed Design.

**Validates: Requirements 7.5, 24.3**

### Property 6: Main piece is the largest solid

*For any* Design, the Island_Detector returns as the main piece the solid piece of greatest area and returns every other solid piece as an Island.

**Validates: Requirements 9.1, 9.2**

### Property 7: Bridge insertion reconnects with valid widths

*For any* Design containing Islands that can be reconnected within the Sheet, after Bridge insertion the Island_Detector piece count equals 1 and every inserted Bridge has width at least the Min_Bridge_Width of the active Material_Preset.

**Validates: Requirements 10.2, 10.3, 24.2**

### Property 8: Sub-threshold features and bridges are reported

*For any* Design, the Validator reports a finding for every solid region narrower than Min_Feature_Width and for every Bridge narrower than Min_Bridge_Width, each with its measured width, and reports no finding for regions and Bridges at or above the threshold.

**Validates: Requirements 11.3, 11.4**

### Property 9: A report passes exactly when the Design is clean

*For any* Design, the Validation_Report is marked passing if and only if the piece count is 1 with no thin-feature, narrow-bridge, or sheet-size findings.

**Validates: Requirements 11.6**

### Property 10: Pressure maps into the allowed blade-width range

*For any* array of per-sample pressure values, every half-width the Stroke_Processor returns corresponds to a blade width within the range from Min_Feature_Width to three times the default blade width of the active Material_Preset.

**Validates: Requirements 13.5**

### Property 11: Preview matches commit and leaves the log untouched

*For any* Design and in-progress stroke, the Cut_Previewer returns a provisional Design, Islands, and one Ghost_Bridge per provisional Island that equal the result of committing the same cut and its Bridges, while the Operation_Log is unchanged.

**Validates: Requirements 14.1**

### Property 12: Cutting SVG export round-trips

*For any* Design, exporting a Cutting_SVG and parsing it back with the Shape_Parser yields cut boundaries within 0.05 mm of the exported Design.

**Validates: Requirements 12.5**

### Property 13: Unfolding reproduces the per-layer cut union

*For any* fold sequence with fold lines at arbitrary angles and any committed cut region C in folded-view coordinates, the unfolded Design's cut set equals the union over all Layers of `transform⁻¹(C ∩ coverage)` for each Layer, and that cut set is invariant under each fold line's reflection restricted to the coverages it separates.

**Validates: Requirements 8.6, 24.4**
