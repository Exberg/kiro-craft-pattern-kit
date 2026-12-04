# Design Document

## Overview

The Paper Ghost Shop is a static Vite app in `my_apps/paper-ghost-shop`, written in vanilla TypeScript. It has three layers:

1. **Core_Library additions** (`kiro_papercut_kit/core`). Three small pure functions the Game needs and the library lacks: fold lines per Fold_Type, the folded view of a cut sheet, and the Match_Score. Everything else geometric already exists.
2. **Pure game logic** (`src/game`, `src/sheet`, `src/ghost`). The screen state machine, candle clock, Order session, Progress, skin generation, and drifting ghosts. None of it touches the DOM, so Vitest runs it directly.
3. **DOM and canvas code** (`src/screens`, `src/render`, `src/audio.ts`, `src/assets.ts`). One module per screen, Canvas 2D drawing, sound, and asset loading.

The Game uses Canvas 2D for all drawing. The old Papel Picado app used WebGL through twgl, but every image here is pixel art drawn with nearest-neighbor sampling, which Canvas 2D does with `imageSmoothingEnabled = false`. Dropping WebGL removes a dependency and a shader.

### Data flow for one Order

```
Stage_Data order ──▶ foldLinesFor(kind, sheet) ──▶ fold ops ─┐
                                                             ├─▶ replay() ──▶ ReplayResult
player strokes ──▶ processStroke / closeStroke ──▶ cut ops ──┘        │
                                                                     ├─▶ foldedView() ──▶ center canvas
                                                                     ├─▶ design (unfolded) ──▶ Peek, result screen
Target SVG ──▶ parseSvgPath ──▶ gouge ops through the same folds ──▶ target design
                                                                     │
                                      matchScore(removed(player), removed(target)) ──▶ result
```

The player's cuts and the Target_Pattern go through the same `replay` path, so both follow the same fall-out rule (Requirement 14.3).

### Decision: editing the Core_Library

The architecture steering file marks `kiro_papercut_kit/` as "use it, do not edit it". Requirements 9.2 and 17.2 require the Match_Score and all geometry in the Core_Library, so this feature adds three functions there. The steering rule is written for developers who use the kit. The project author maintains it, so this is an author change, made with tests like the rest of the library.

## Architecture

### Folder layout

```
my_apps/paper-ghost-shop/
├── index.html
├── package.json            # depends on @paper-cut-kit/core (workspace)
├── tsconfig.json
├── vite.config.ts          # base './', publicDir 'assets'
├── assets/                 # Asset_Folder (already populated, see requirements)
├── scripts/
│   └── make-night-skins.ts # writes skin-night-{1,2,3}.png from pixel strings
├── src/
│   ├── main.ts             # boot: load assets and Progress, mount the router
│   ├── stages.ts           # Stage_Data
│   ├── targets/            # target-{night}-{order}.svg, imported with ?raw
│   ├── game/
│   │   ├── machine.ts      # screen state machine (pure)
│   │   ├── candles.ts      # candle clock (pure)
│   │   ├── progress.ts     # Progress load, save, derive (pure + storage adapter)
│   │   └── tutorial.ts     # tutorial steps (data)
│   ├── sheet/
│   │   ├── order-session.ts # cuts, undo, peek, score (pure)
│   │   ├── targets.ts      # SVG text to unfolded target design (pure)
│   │   └── fold-anim.ts    # partial reflection for the Fold intro (copied from papel-picado)
│   ├── ghost/
│   │   ├── skin.ts         # 64 × 64 RGBA buffers, hue shift, paint mask (pure)
│   │   ├── guests.ts       # seeded Guest_Ghost skins (pure)
│   │   └── drift.ts        # Ghost_Wall motion (pure)
│   ├── render/
│   │   ├── ghost.ts        # composite silhouette, skin, face onto a canvas
│   │   ├── sheet.ts        # draw a Design as paper
│   │   └── candles.ts      # draw the Candle_Column
│   ├── screens/            # one module per screen, each returns an HTMLElement
│   │   ├── title.ts  draw.ts  jumpscare.ts  map.ts  fold-intro.ts
│   │   ├── order.ts  result.ts  night-cleared.ts  wall.ts
│   ├── audio.ts            # Web Audio, unlocked on first gesture
│   ├── assets.ts           # Asset_Manifest and loader with fallbacks
│   └── ui.css              # layout, 9-slice frames, pixel font
└── test/
```

`src/sheet/fold-anim.ts` is copied from `my_apps/papel-picado/src/fold-anim.ts`, because apps must not import from each other. It is rendering math (a per-frame affine for the animation), not cut geometry, so it stays in app code as it did in Papel Picado.

Target SVGs live in `src/targets/` instead of `assets/`. They are game data with no sensible fallback, and the Stage_Data test (Requirement 14.4) needs to read them under Vitest. Vite's `?raw` import works in both the build and the tests.

### Dependency direction

```
screens ──▶ render ──▶ ghost, sheet ──▶ @paper-cut-kit/core
   │                        ▲
   └──▶ game ───────────────┘
```

`game`, `sheet`, and `ghost` never import `screens` or `render`, and never touch `document`, `window`, or a canvas.

## Components and Interfaces

### Core_Library additions

New file `kiro_papercut_kit/core/src/fold-kinds.ts`, exported from `index.ts`:

```ts
export type FoldKind = 'half' | 'quarter' | 'eighth';

/** Fold lines that produce `kind` on `sheet`, in the order they are applied. */
export function foldLinesFor(kind: FoldKind, sheet: SheetBox): FoldLine[];

/** The stationary region every layer stacks onto after folding with `kind`. */
export function foldedRegion(kind: FoldKind, sheet: SheetBox): Polygon;
```

With `c = (w/2, h/2)` and `applyFold` keeping the left side of a→b (in y-down coordinates the left side is +y for a rightward line):

| Kind | Fold lines | Folded region | Sheet rule |
| --- | --- | --- | --- |
| `half` | (w/2, h) → (w/2, 0) | x from w/2 to w. The fold is the region's left edge. | Any rectangle |
| `quarter` | `half`, then (0, h/2) → (w, h/2) | Bottom-right quadrant. The fold edges meet at c. | Any rectangle |
| `eighth` | `quarter`, then c → (w, h) | Triangle c, (w/2, h), (w, h). The point is at c. | Square only. Returns an error `Result` otherwise |

I checked these against the current engine on a 200 × 200 sheet. `half` gives 2 layers covering x 100 to 200. `quarter` gives 4 layers on the quadrant 100 to 200. `eighth` gives 8 layers on the triangle (100, 100), (100, 200), (200, 200). One 6 mm gouge inside each region leaves 2, 4, and 8 holes, with nothing dropped.

`foldLinesFor('eighth', sheet)` returns `Result<FoldLine[]>`, and so do the other kinds for a uniform signature. A non-square sheet is a Stage_Data bug, and the Stage_Data test catches it.

New file `kiro_papercut_kit/core/src/score.ts`:

```ts
/** Area in mm², holes subtracted. */
export function designArea(d: Design): number;

/** The region removed from the full sheet: sheet minus `design`. */
export function removedRegion(design: Design, sheet: SheetBox): Design;

/**
 * Intersection over union of two regions, from 0 to 1.
 * Two empty regions score 0, because an Order never has an empty target.
 */
export function matchScore(a: Design, b: Design): number;
```

New function in `fold.ts`:

```ts
/**
 * What the folded stack looks like from above, in folded-view coordinates: the union over
 * layers of the layer's transform applied to `design`, clipped to the layer's coverage.
 */
export function foldedView(state: FoldState, design: Design): Design;
```

The existing `cut.ts`, `fold.ts`, and `export.ts` each have a private `ringArea`. `score.ts` exports `designArea`, and nothing else changes. Merging the private copies is outside this feature.

### Order session (`src/sheet/order-session.ts`)

The Order session owns one Order's sheet. It has no DOM access and is the only place the Game calls cut geometry.

```ts
export interface OrderSession {
  readonly sheet: SheetBox;
  readonly kind: FoldKind;
  /** Material left on the unfolded sheet. */
  design(): Design;
  /** The Folded_Sheet the player sees and cuts. */
  folded(): Design;
  /** Pieces dropped by the last cut, in sheet mm, for the falling-paper effect. */
  lastDropped(): Polygon[];
  /** Blade stroke in folded-view mm with per-sample pointer pressure. */
  blade(samples: Pt[], pressures: number[]): CutOutcome;
  /** Gouge loop in folded-view mm. */
  gouge(samples: Pt[], closeDistMm: number): CutOutcome;
  undo(): boolean;
  /** Match_Score against the Order's unfolded target, 0 to 1. */
  score(): number;
}
export type CutOutcome = 'cut' | 'not-closed' | 'empty' | 'engine-error';
export function createOrderSession(order: OrderDef, target: Design): OrderSession;
```

How it works:

- At creation, it builds the fold ops from `foldLinesFor(order.kind, order.sheet)`.
- A core `History` holds the cut ops, one group per stroke. The fold ops are kept separately, so Undo can never undo a fold.
- After each change, it calls `replay` on the fold ops followed by `history.log().ops`, and caches the `ReplayResult`. An Order has at most a few dozen strokes, and one replay through 8 layers costs a few milliseconds, so a full replay on each change is simple and fast enough.
- `blade` runs `processStroke(samples, 'blade')` and `pressureToHalfWidths(pressures, PRESETS.paper)`, then commits a `blade` op.
- `gouge` runs `processStroke(samples, 'gouge')` and `closeStroke(points, closeDistMm)`, then commits a `gouge` op. A not-closed loop commits nothing.
- Every engine call goes through `tryEngine`. An overflow returns `'engine-error'` and commits nothing.
- `score()` returns `matchScore(removedRegion(design, sheet), removedRegion(target, sheet))`.

The gouge has no width, so Requirement 7.3 applies only to the blade. The close distance comes from the screen: 24 CSS px, as in Papel Picado, converted to mm with the current canvas scale.

### Targets (`src/sheet/targets.ts`)

```ts
/** Read every <path d="..."> from the SVG text, parse with parseSvgPath, union them. */
export function parseTargetSvg(svg: string): Result<Design>;

/** Cut the target through the Order's folds and return the unfolded design. */
export function unfoldTarget(order: OrderDef, target: Design): Design;
```

`unfoldTarget` replays the fold ops, then one `gouge` op per target polygon outer ring, then subtracts each polygon's holes back. In practice targets have no holes, because a hole in a removed region would be a loose piece. The result is a `design` in sheet mm, with the fall-out rule applied by `replay`.

Target SVG coordinates are sheet millimetres, drawn inside the Order's folded region (see the Fold_Type table). The folded view uses the stationary layer's sheet coordinates, so no offset is needed. Each SVG sets `viewBox` to the full sheet, so an editor shows the folded region in place.

### Screen state machine (`src/game/machine.ts`)

The machine is a pure reducer. Screens send events, and the router renders whatever screen the state names.

```ts
export type Screen =
  | { name: 'title' }
  | { name: 'draw' }
  | { name: 'summon' }
  | { name: 'map' }
  | { name: 'fold-intro'; order: OrderId }
  | { name: 'order'; order: OrderId; tutorialStep: number | null }
  | { name: 'result'; order: OrderId; score: number; passed: boolean }
  | { name: 'timeout'; order: OrderId }
  | { name: 'night-cleared'; night: NightId }
  | { name: 'wall'; back: 'title' | 'map' };

export type GameEvent =
  | { type: 'enter' } | { type: 'summoned'; skin: string } | { type: 'summon-done' }
  | { type: 'open-wall' } | { type: 'back' }
  | { type: 'pick-night'; night: NightId }
  | { type: 'intro-done' } | { type: 'tutorial-next' }
  | { type: 'serve'; score: number } | { type: 'candles-out' }
  | { type: 'next' } | { type: 'retry' } | { type: 'cleared-done' };

export interface GameState { screen: Screen; progress: Progress }
export function reduce(state: GameState, event: GameEvent): GameState;
```

Transitions:

| From | Event | To |
| --- | --- | --- |
| title | enter | draw if no skin is saved, else map |
| title, map | open-wall | wall, with `back` set to the current screen |
| wall | back | the screen in `back` |
| draw | summoned | summon. Progress gets the skin. |
| summon | summon-done | map |
| map | pick-night (locked) | map, unchanged |
| map | pick-night (unlocked) | fold-intro if the Order's kind is unseen, else order |
| fold-intro | intro-done | order. The kind is added to `seenFolds`. |
| order | tutorial-next | the next step, or `tutorialStep: null` after the last step |
| order | serve | result. `passed` is `score >= orderDifficulty(order).passScore` (0.4, 0.45, or 0.5 by Night, and 0.35 for Order 1-1). A pass adds the Order to `served`. |
| order | candles-out | timeout |
| result (passed) | next | the next Order (through fold-intro if its kind is unseen), or night-cleared after Order 3 |
| result (failed), timeout | retry | order, same Order, `tutorialStep: null` |
| night-cleared | cleared-done | map |

The order Screen sets `tutorialStep: 0` only for Night 1 Order 1 when `progress.tutorialDone` is false. Finishing the last step sets `tutorialDone`.

Any event that does not match a row leaves the state unchanged. A double-click on Serve is therefore harmless.

### Candle clock (`src/game/candles.ts`)

```ts
export const CANDLE_COUNT = 5;
export interface CandleClock { totalMs: number; elapsedMs: number; running: boolean }
export function tick(c: CandleClock, dtMs: number): CandleClock;
/** Remaining wax per candle, top to bottom, each from 0 (out) to 1 (full). */
export function candleLevels(c: CandleClock): number[];
export function isOut(c: CandleClock): boolean;
```

Candle `i` burns during `[i · T/5, (i + 1) · T/5)`, so its level is `clamp(1 − (elapsed − i · T/5) / (T/5), 0, 1)`. `tick` ignores negative steps and caps one step at 250 ms. Without the cap, a tab returning from the background would burn several candles at once.

The order screen runs the clock from `requestAnimationFrame` and sets `running` to false while a tutorial bubble shows (Requirement 8.5). The Fold intro is a separate screen, so the clock has not started yet. When `isOut` turns true, the screen sends `candles-out`. When a candle's level reaches 0, it plays `sfx-snuff`.

### Progress (`src/game/progress.ts`)

```ts
export interface Progress {
  version: 1;
  skin: string | null;     // 64 × 64 PNG data URL
  served: OrderId[];       // e.g. "1-2"
  seenFolds: FoldKind[];
  tutorialDone: boolean;
}
export function parseProgress(json: string | null): Progress;  // a fresh Progress on any error
export function unlockedNights(p: Progress): NightId[];
export function firstOrderToPlay(p: Progress, night: NightId): OrderId;
export function servedCount(p: Progress): number;
```

- Unlocked Nights are derived, not stored. Night 1 is always unlocked. Night n is unlocked when every Order of Night n − 1 is in `served`. Storing a derived value could let it disagree with `served`.
- `parseProgress` validates every field and drops unknown Order ids.
- A thin adapter in `main.ts` saves to `localStorage` under `paper-ghost-shop:progress`. It saves after each `reduce` call that changes `progress`, which covers Requirement 16.1. A storage error, such as private mode or a full quota, is ignored, and the Game keeps running with in-memory Progress.

### Ghost skins (`src/ghost/skin.ts`, `src/ghost/guests.ts`)

A skin is a `SkinPixels` value: a 64 × 64 RGBA `Uint8ClampedArray`. The pure modules work on this type, and only `render/ghost.ts` turns it into a canvas.

```ts
export const SKIN_SIZE = 64;
export type SkinPixels = Uint8ClampedArray; // length 64 * 64 * 4

/** Which grid cells fall on the Ghost_Silhouette: a cell counts when the silhouette pixel at its center has alpha >= 128. */
export function paintMask(silhouetteAlpha: Uint8ClampedArray, w: number, h: number): boolean[];

/** Rotate hue by `deg` for every opaque pixel, keeping lightness and saturation. */
export function hueShift(skin: SkinPixels, deg: number): SkinPixels;

export type GuestStyle = 'dots' | 'stripes' | 'doodle' | 'rainbow';
export function guestSkin(style: GuestStyle, seed: number, mask: boolean[]): SkinPixels;
```

- Guest skins use a mulberry32 random generator seeded per guest. The same seed gives the same pixels every time (Requirement 13.6).
- `guestSkin` only paints cells where `mask` is true, so a guest skin never spills outside the body.
- The 8 guests are listed in `stages.ts` as `{ style, seed }` pairs, 2 per style.
- Customer hue shifts are 0°, 40°, and −40° for Orders 1, 2, and 3. They are computed once per skin and cached.

The hue shift runs in JavaScript instead of through `ctx.filter = 'hue-rotate()'`, because canvas filters are not available in every Safari version.

### Ghost rendering (`src/render/ghost.ts`)

```ts
export interface GhostParts { silhouette: HTMLImageElement; faces: Record<Mood, HTMLImageElement> }
export type Mood = 'neutral' | 'happy' | 'angry' | 'scare';
export function drawGhost(ctx: CanvasRenderingContext2D, parts: GhostParts,
  skin: HTMLCanvasElement | null, mood: Mood, x: number, y: number, scale: number): void;
```

Steps, matching the Ghost rendering section of the requirements:

1. Set `imageSmoothingEnabled = false` and draw the silhouette at `scale`.
2. On a scratch canvas the size of the drawn silhouette, draw the skin stretched over the silhouette's box, then draw the silhouette with `destination-in`. Only skin pixels over opaque silhouette pixels remain.
3. Draw the scratch canvas onto the target with `multiply`.
4. Draw the Face centered at `FACE_ANCHOR = { x: 117, y: 102 }` in silhouette pixels, at the same `scale`. The value comes from the composite check made when the assets were prepared, and it is a named constant so it can be tuned.

The silhouette is 234 × 235 and the skin is 64 × 64, so one skin pixel covers about 3.66 silhouette pixels. Nearest-neighbor stretching makes skin pixels alternate between two widths. At the sizes the Game draws ghosts, the difference is one screen pixel, which is not noticeable on painted art.

Each `(skin, scale)` pair is drawn once to an offscreen canvas and cached, because the Ghost_Wall draws 9 ghosts every frame.

### Draw yourself (`src/screens/draw.ts`)

- The paint canvas shows the silhouette scaled to fit, with the 64 × 64 grid over its box.
- A pointer event maps to a grid cell. The brush sets the cell to the chosen color, and the eraser clears it. Cells outside `paintMask` are ignored (Requirement 2.2).
- Undo keeps a stack of whole-grid snapshots, one per stroke. A grid is 16 KB, so 50 snapshots cost under 1 MB.
- The six swatches are marigold `#f2a03d`, blood red `#c0392b`, ghost cyan `#6fd6e0`, violet `#8e5cc4`, leaf green `#5fae4e`, and ink `#2b2238`.
- SUMMON encodes the grid with `canvas.toDataURL('image/png')`, about 1 to 3 KB, and sends `summoned`. An unpainted grid encodes as a fully transparent PNG, which draws as the white silhouette (Requirement 2.5).

### Order screen (`src/screens/order.ts`)

The layout is a CSS grid:

```
grid-template-columns: [rail] auto [main] 1fr [candles] auto;
grid-template-rows:    [card] auto [sheet] 1fr [footer] auto;
```

The Candle_Column spans all three rows, so it runs the full height (Requirement 6.1).

Pointer input:

- Pointer events on the sheet canvas cover mouse, pen, and touch (Requirement 7.7). The canvas sets `touch-action: none`, so dragging does not scroll the page.
- Samples are converted from CSS px to folded-view mm using the canvas's fit transform.
- While the pointer is down, the stroke is drawn as a line. On release, it goes to `session.blade` or `session.gouge`. `pointercancel` discards it.
- After a cut, the canvas redraws `session.folded()`. Pieces in `session.lastDropped()` play a short falling animation.

Other controls:

- **Peek** listens to `pointerdown` and `pointerup`/`pointerleave` on its button and switches the canvas between `folded()` and `design()` (Requirement 7.6).
- **Serve** sends `serve` with `session.score()`.
- **Request bubble:** the Customer's request line shows for 3 s at the start (Requirement 6.3). During the tutorial it stays hidden and its 3 s start after the last tutorial step, so only one bubble shows at a time.
- **Tutorial:** while `tutorialStep` is set, the Guide bubble shows the step text, the step's target element gets the `is-highlighted` class, and a tap on the bubble sends `tutorial-next`.

### Sheet drawing (`src/render/sheet.ts`)

```ts
export function drawPaper(ctx: CanvasRenderingContext2D, design: Design,
  fit: { scale: number; ox: number; oy: number }, tint: string, grain: HTMLImageElement | null): void;
```

The function builds one `Path2D` from every ring, with outer rings and holes in opposite winding (the same rule `designToPathData` uses), and fills it with `nonzero`. It fills the tint color first, then the grain pattern with `multiply`, clipped to the same path. Night tints are tissue pink `#f48fb1` for Night 1, black `#2b2b2b` for Night 2, and cream `#efe3c8` for Night 3. Orders may override them in the Stage_Data.

The Target_Pattern thumbnail on the Order_Card uses the same function on the unfolded target design.

### Fold intro (`src/screens/fold-intro.ts`)

The intro replays the Order's fold lines one at a time on a flat sheet, using `partialReflection` from `fold-anim.ts`:

- Each fold takes 700 ms, with a 250 ms pause between folds. The eighth fold, the longest case, takes about 2.6 s.
- `sfx-click` plays at the end of each fold, because no paper sound is on the asset list.
- The Guide's bubble shows the fold name and the Night's tradition note from the Stage_Data.
- A tap after the last fold sends `intro-done`.

### Jumpscares (`src/screens/jumpscare.ts`)

```ts
export function playJumpscare(root: HTMLElement, opts: {
  skin: HTMLCanvasElement | null; fromRect: DOMRect | null; blackout: boolean }): Promise<void>;
```

- **Summon** (`skin: null`, `blackout: false`): a white flash for 120 ms, then the white ghost with `face-scare` scales from 0.4 to 1.3 times the viewport height over 500 ms with ease-in, holds for 600 ms, and fades out over 300 ms. The total is about 1.5 s, under the 2 s limit in Requirement 3.2.
- **Timeout** (`blackout: true`): the screen goes black, then the Customer grows from `fromRect` (its Order_Card position) to fill the screen with the same timing.
- Both play `sfx-scream`. The promise resolves when the animation ends, and the caller sends the next event.

### Ghost_Wall (`src/ghost/drift.ts`, `src/screens/wall.ts`)

```ts
export interface Drifter { x: number; y: number; vx: number; vy: number; phase: number; size: number }
export function stepDrifters(ds: Drifter[], dtMs: number, bounds: { w: number; h: number }): Drifter[];
export function bobOffset(d: Drifter, tMs: number): number;  // sin wave, ±8 px
```

Drifters move at 20 to 40 px/s and bounce off the bounds. The bob amplitude is part of the bound check, so a ghost never leaves the screen (Requirement 13.3). The Player_Ghost gets a CSS "YOU" tag that follows its position.

### Assets (`src/assets.ts`) and audio (`src/audio.ts`)

- The Asset_Manifest copies the structure from Papel Picado's `assets.ts`: `{ name, kind, fallback }` entries, where `fallback` is a data URI built in code. The entries are the files listed in the requirements' Assets section, with the fallbacks listed there.
- The loader tries each file and uses its fallback on any error. It never rejects (Requirement 15.2).
- Sounds load as `ArrayBuffer`s and decode after the first pointer or key event, when the `AudioContext` is created (Requirement 15.3). A missing sound plays nothing.
- `music-loop` starts on the first gesture and loops at 40% volume.

### Styling (`src/ui.css`)

- Panels, buttons, ribbons, and bubbles use CSS `border-image`, which is a 9-slice. Slice values come from the cropped files: about 48 px for `ui-panel`, 60 px for `ui-button`, 70 px horizontally for `ui-ribbon`, and 40 px for `ui-bubble`. They are measured once and kept as CSS custom properties.
- Every image element and canvas uses `image-rendering: pixelated`.
- Button presses move the button down 4 px and remove its shadow.
- The font is Pixelify Sans from `assets/fonts/PixelifySans.woff2`, with `monospace` as the fallback.
- The layout targets a 16:9 desktop viewport and scales with `min(vw, vh)` units. It keeps working on tablets, since touch input is supported. Phone portrait layout is not a goal.

## Data Models

### Stage_Data (`src/stages.ts`)

```ts
export type NightId = 1 | 2 | 3;
export type OrderId = `${NightId}-${1 | 2 | 3}`;

export interface OrderDef {
  id: OrderId;
  sheet: SheetBox;            // mm
  kind: FoldKind;
  target: string;             // raw SVG text, imported with ?raw
  candleSeconds: number;
  hueShiftDeg: number;
  tint?: string;
  request: string;            // the Customer's line
  served: string;             // line on Order served
  failed: string;             // line on Not quite
}
export interface NightDef {
  id: NightId;
  title: string;
  skin: string;               // asset name, e.g. 'skin-night-1.png'
  tint: string;
  note: string;               // tradition note for the Fold intro
  /** Night 1 only: top strip height in mm that targets must not cut. */
  stringStripMm?: number;
  orders: [OrderDef, OrderDef, OrderDef];
}
export const NIGHTS: [NightDef, NightDef, NightDef];
export const GUESTS: { style: GuestStyle; seed: number }[];
```

Values:

| Order | Sheet (mm) | Kind | Candle (s) |
| --- | --- | --- | --- |
| 1-1 calavera | 240 × 180 | half | 180 |
| 1-3 cross | 240 × 180 | half | 150 |
| 1-2 marigold | 240 × 180 | half | 135 |
| 2-1 bat window | 200 × 200 | half | 135 |
| 2-2 jack-o'-lantern face | 200 × 200 | half | 125 |
| 2-3 spider web | 200 × 200 | eighth | 115 |
| 3-1 four-petal rosette | 200 × 200 | quarter | 115 |
| 3-2 8-point star | 200 × 200 | eighth | 105 |
| 3-3 double rosette | 200 × 200 | eighth | 95 |

Rows are in play order. Night 1 plays `1-3` second and `1-2` third; the ids stay as they are so saved progress and leaderboard entries still match.

Night 1 sets `stringStripMm: 25`. All sheets fit the `paper` preset's 297 × 420 mm limit.

### Tutorial steps (`src/game/tutorial.ts`)

Each step is `{ target: ElementKey; text: string }`, in the order Requirement 12.1 gives. Step 3 is the false hint, and step 4 corrects it:

| # | Highlights | Guide says |
| --- | --- | --- |
| 1 | Order_Card target | "This ghost wants that. Unfolded. No pressure." |
| 2 | Folded_Sheet | "I folded the paper for you. The left edge is the fold." |
| 3 | Blade | "Cut along the open edge, never the fold. Hehe." |
| 4 | Blade | "Kidding! Cut against the fold and the shape doubles." |
| 5 | Gouge | "Draw a loop to punch a hole. The middle falls out." |
| 6 | Peek | "Hold this to peek at the unfolded paper." |
| 7 | Candles | "When the last candle dies, so do your chances." |
| 8 | Serve | "Hand it over when it looks right. 35% will do." The number comes from Order 1-1's Pass_Score. |

## Correctness Properties

These are checked with fast-check, which the Core_Library already uses.

### Property 1: Score bounds

For any two Designs, `matchScore` is between 0 and 1.

**Validates: Requirements 9.1, 9.2**

### Property 2: Score symmetry

`matchScore(a, b) === matchScore(b, a)`.

**Validates: Requirements 9.1, 9.2**

### Property 3: Score identity

For any non-empty Design `a`, `matchScore(a, a)` is 1 within 1e-9.

**Validates: Requirements 9.1, 14.4**

### Property 4: Disjoint score

Two non-empty Designs with disjoint bounding boxes score 0.

**Validates: Requirements 9.1**

### Property 5: Fold symmetry

For each kind, a random convex gouge inside the folded region, cut through `foldLinesFor(kind)`, removes a region equal to its own reflection across every fold line of that kind, within an area tolerance of 0.1%.

**Validates: Requirements 5.1, 7.1, 7.2**

### Property 6: Folded view

For each kind and any random cut, `foldedView` lies inside `foldedRegion` (the area of their difference is below 1e-6 mm²).

**Validates: Requirements 5.1, 6.1**

### Property 7: Undo

For any sequence of strokes, cutting n strokes and undoing k gives the same design as cutting the first n − k strokes.

**Validates: Requirements 7.5**

### Property 8: Candle levels

For any `totalMs` and `elapsedMs`, levels are non-increasing from top to bottom, and the sum of levels is `5 · (1 − elapsed / total)`, clamped to 0 to 5.

**Validates: Requirements 8.2**

### Property 9: Guest skins

For any style and seed, `guestSkin` is deterministic, and no painted pixel falls outside the mask.

**Validates: Requirements 13.6, 18.3**

### Property 10: Drift bounds

For any drifters inside the bounds and any sequence of steps, every drifter, including its bob, stays inside the bounds.

**Validates: Requirements 13.3**

### Property 11: Progress round trip

For any valid Progress, `parseProgress(JSON.stringify(p))` equals `p`. For any string, `parseProgress` returns a valid Progress.

**Validates: Requirements 16.2, 16.3**

### Property 12: Machine safety

For any sequence of events from the title screen, `reduce` never throws, and a Night that is not unlocked is never the Night of an `order` or `fold-intro` screen.

**Validates: Requirements 4.2, 4.3**

## Error Handling

| Situation | Behavior |
| --- | --- |
| Asset file missing or broken | Use the manifest fallback. Never block start-up. |
| Sound fails to decode | Play nothing for that sound. |
| Gouge loop not closed | Commit nothing. The Guide's bubble says "Close the loop." for 1.5 s. |
| Stroke too short | Commit nothing, silently. |
| Engine overflow (`EngineOverflowError`) | `tryEngine` turns it into `'engine-error'`. Commit nothing. Log it to the console. |
| Progress JSON missing, corrupt, or from another version | Start with a fresh Progress. |
| `localStorage` unavailable or full | Keep Progress in memory for the session. |
| Target SVG fails to parse | The Stage_Data test fails the build. At run time the Order shows an empty target, so the bug is visible instead of crashing. |
| Tab hidden during an Order | The clock step cap (250 ms) stops a burst of burned candles. The clock pauses on `visibilitychange` to hidden. |

## Testing Strategy

**Core_Library** (`kiro_papercut_kit/core/test`):

- `fold-kinds.test.ts`: layer counts (2, 4, 8), folded regions for a 240 × 180 and a 200 × 200 sheet, and the error for `eighth` on a non-square sheet.
- `score.test.ts` and `score.property.test.ts`: properties 1 to 4, plus fixed cases such as a half-overlapping square scoring 1/3.
- `fold-kinds.property.test.ts`: properties 5 and 6.

**Game** (`my_apps/paper-ghost-shop/test`, Vitest with jsdom):

- `stages.test.ts`: covers Requirement 14.4 and the target rules. For every Order:
  - the SVG parses;
  - the unfolded target is one piece, with `design.length === 1` and nothing dropped;
  - the target is non-empty and inside the folded region;
  - Night 1 targets stay out of the string strip;
  - the sheet fits `PRESETS.paper`;
  - cutting exactly the target as player gouges scores at least 0.99.
- `order-session.test.ts`: blade and gouge outcomes, fall-out, and property 7.
- `machine.test.ts`: every row of the transition table, plus property 12.
- `candles.test.ts`, `progress.test.ts`, `skin.test.ts`, `guests.test.ts`, `drift.test.ts`: properties 8 to 11, the hue shift on a known color, and the paint mask on a small synthetic silhouette.
- `assets.test.ts`: the loader falls back for a missing file and never rejects.

**By hand**, because these depend on looks and feel:

- Face alignment at the anchor for every mood.
- Whether multiply hides the highlights, which decides whether highlights are redrawn on top.
- 9-slice borders at several sizes.
- Jumpscare timing.
- Whether the per-night Pass_Scores and the candle times feel fair. Each target gets played at least once.

**Not tested automatically:** screen modules and canvas drawing. They are thin, and the pure modules they call carry the logic.
