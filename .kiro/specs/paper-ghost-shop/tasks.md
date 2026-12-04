# Implementation Plan: The Paper Ghost Shop

## Overview

The plan builds the Game in `my_apps/paper-ghost-shop` on top of the Core_Library. Work goes in this order:

1. Repair the kit's tests after the steering files and skills were removed.
2. Add the three Core_Library functions the Game needs.
3. Scaffold the app, assets, and styles.
4. Build the pure game logic: Stage_Data and targets, the Order session, the state machine, candles, Progress, and skins.
5. Build the renderers and then the screens.
6. Wire everything together in `main.ts` and playtest.

Each pure module is tested before any screen uses it. All code is TypeScript. Tests use Vitest. Property tests use fast-check with at least 100 runs and are tagged `Feature: paper-ghost-shop, Property N`. Tasks marked `*` are optional property tests. Each task ends with a **Verify** line naming the command or check that proves it is done.

## Tasks

- [x] 1. Repair the kit after the steering and skills removal
  - [x] 1.1 Remove the tests that check the deleted files
    - Delete `kiro_papercut_kit/core/test/steering-sync.test.ts`. It reads `.kiro/steering/craft-rules.md`, which no longer exists.
    - In `kiro_papercut_kit/core/test/starter-kit.test.ts`, delete the "has exactly three Kiro_Skills" case. Keep the other cases.
    - Remove the comment in `kiro_papercut_kit/core/src/presets.ts` that says the values must match `craft-rules.md`.
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run` passes with no failed files
    - _Requirements: 17.2_

- [x] 2. Add the Core_Library functions
  - [x] 2.1 Add `fold-kinds.ts` with `FoldKind`, `foldLinesFor`, and `foldedRegion`
    - Use the fold lines and folded regions in the design's Fold_Type table.
    - `foldLinesFor('eighth', sheet)` returns an error `Result` for a non-square sheet.
    - Export both functions and the type from `src/index.ts`.
    - Add `test/fold-kinds.test.ts`: 2, 4, and 8 layers; the folded regions for 240 × 180 and 200 × 200 sheets; the non-square error.
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run fold-kinds` passes
    - _Requirements: 5.1, 17.2_
  - [x] 2.2 Add `foldedView(state, design)` to `fold.ts`
    - Union over layers of the layer transform applied to `design`, clipped to the layer's coverage.
    - Add example tests: an uncut sheet's folded view equals `foldedRegion` for each kind, and one gouge shows as one hole in the folded view.
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run fold` passes
    - _Requirements: 5.1, 7.1, 17.2_
  - [ ]* 2.3 Write property tests for folding
    - **Property 5: Fold symmetry**
    - **Property 6: Folded view**
    - Put them in `test/fold-kinds.property.test.ts`.
    - _Requirements: 5.1, 6.1, 7.1, 7.2_
  - [x] 2.4 Add `score.ts` with `designArea`, `removedRegion`, and `matchScore`
    - Two empty regions score 0.
    - Add `test/score.test.ts` with fixed cases: identical squares score 1, disjoint squares score 0, a half-overlapping pair of equal squares scores 1/3.
    - Export from `src/index.ts`.
    - Verify: `pnpm --filter @paper-cut-kit/core test -- --run score` passes, and `pnpm --filter @paper-cut-kit/core build` succeeds
    - _Requirements: 9.1, 9.2, 17.2_
  - [ ]* 2.5 Write property tests for the score
    - **Property 1: Score bounds**
    - **Property 2: Score symmetry**
    - **Property 3: Score identity**
    - **Property 4: Disjoint score**
    - Put them in `test/score.property.test.ts`.
    - _Requirements: 9.1, 9.2, 14.4_

- [x] 3. Checkpoint: Core_Library
  - Verify: `pnpm --filter @paper-cut-kit/core build` and `pnpm --filter @paper-cut-kit/core test -- --run` pass. Ask the user if anything is unclear before moving to the app.

- [x] 4. Scaffold the app
  - [x] 4.1 Create the package files
    - `package.json` named `paper-ghost-shop` with dependency `@paper-cut-kit/core: workspace:*`, dev dependencies `vite`, `vitest`, `jsdom`, `fast-check`, `typescript`, and scripts `dev`, `build: vite build`, `test: vitest`.
    - `vite.config.ts` with `base: './'`, `publicDir: 'assets'`, and `test.environment: 'jsdom'`. `tsconfig.json` copied from `my_apps/papel-picado`. A `src/vite-env.d.ts` that declares `*.svg?raw` imports.
    - `index.html` with one `#app` element, and `src/main.ts` that mounts a placeholder.
    - Create the folder layout from the design's Architecture section.
    - Verify: `pnpm install` at the root succeeds, and `pnpm --filter paper-ghost-shop build` writes `my_apps/paper-ghost-shop/dist/index.html`
    - _Requirements: 17.1, 17.3_
  - [x] 4.2 Add the font
    - Download Pixelify Sans from Google Fonts into `assets/fonts/PixelifySans.woff2` with its `OFL.txt`.
    - Verify: both files exist and `OFL.txt` names the SIL Open Font License
    - _Requirements: 15.1_
  - [x] 4.3 Write `src/ui.css`
    - CSS custom properties for the palette and 9-slice borders of `ui-panel`, `ui-button`, `ui-ribbon`, and `ui-bubble`, measured from the files.
    - Classes for panel, button (with the 4 px press-down), ribbon, bubble, tool slot, active tool slot, and `is-highlighted`.
    - `image-rendering: pixelated` on every image and canvas. The `@font-face` for Pixelify Sans with a `monospace` fallback.
    - Verify: open a scratch page in `pnpm --filter paper-ghost-shop dev` showing one of each frame at three sizes, and check the corners do not stretch
    - _Requirements: 6.4_

- [x] 5. Load assets and sound
  - [x] 5.1 Write `src/assets.ts`
    - The Asset_Manifest with every file in the requirements' Assets section and its fallback as a data URI built in code.
    - A loader that tries each file, uses the fallback on any error, and never rejects.
    - Add `test/assets.test.ts`: a missing file returns its fallback, and the loader resolves when every file fails.
    - Verify: `pnpm --filter paper-ghost-shop test -- --run assets` passes
    - _Requirements: 15.1, 15.2_
  - [x] 5.2 Write `src/audio.ts`
    - Fetch sounds as `ArrayBuffer`s at start. Create the `AudioContext` and decode on the first pointer or key event. `play(name)` does nothing for a missing or undecoded sound.
    - `music-loop` starts on the first gesture and loops at 40% volume.
    - Verify: with no sound files present, the dev build starts and clicks cause no console errors
    - _Requirements: 15.2, 15.3_

- [x] 6. Stage_Data and target patterns
  - [x] 6.1 Write `src/stages.ts`
    - `NightDef`, `OrderDef`, `NIGHTS`, and `GUESTS` from the design's Data Models section, with the sheet sizes, fold kinds, candle times, hue shifts, tints, Night 1's 25 mm string strip, the tradition notes, and request, served, and failed lines for every Order.
    - `GUESTS` lists 8 guests, 2 per style, each with a fixed seed.
    - Verify: `pnpm --filter paper-ghost-shop exec tsc --noEmit` passes
    - _Requirements: 14.1, 13.6_
  - [x] 6.2 Write `src/sheet/targets.ts`
    - `parseTargetSvg` reads every `<path d>` and parses it with `parseSvgPath`.
    - `unfoldTarget` cuts the target through the Order's folds with `replay`, so the fall-out rule applies.
    - Verify: a unit test parses a one-square SVG and unfolds it into 2 holes on a `half` sheet
    - _Requirements: 14.2, 14.3_
  - [x] 6.3 Draw the 9 target SVGs in `src/targets/`
    - `target-1-1.svg` to `target-3-3.svg`, in sheet millimetres, inside each Order's folded region, with `viewBox` set to the full sheet.
    - Every target is holes and edge notches in a sheet that stays in one piece. Night 1 targets stay out of the top 25 mm.
    - Verify: task 6.4 passes for all 9 targets, and each unfolded target looks like its name when drawn (checked by eye in task 12)
    - _Requirements: 14.1_
  - [x] 6.4 Write `test/stages.test.ts`
    - For every Order: the SVG parses; the unfolded target is one piece with nothing dropped; the target is non-empty and inside the folded region; Night 1 targets avoid the string strip; the sheet fits `PRESETS.paper`; cutting exactly the target as player gouges scores at least 0.99.
    - Verify: `pnpm --filter paper-ghost-shop test -- --run stages` passes
    - _Requirements: 14.3, 14.4_

- [x] 7. Order session
  - [x] 7.1 Write `src/sheet/order-session.ts`
    - Follow the design's Order session section: fold ops kept apart from a core `History` of cut ops, full `replay` after each change, `processStroke` and `pressureToHalfWidths(PRESETS.paper)` for Blade, `processStroke` and `closeStroke` for Gouge, `tryEngine` around engine calls, and `score()` through `matchScore`.
    - Add `test/order-session.test.ts`: a blade stroke on a `half` sheet cuts both layers; a closed gouge leaves a hole and its piece drops; an open gouge returns `'not-closed'` and commits nothing; Undo removes the last cut and never a fold; a session cut exactly to its target scores at least 0.99.
    - Verify: `pnpm --filter paper-ghost-shop test -- --run order-session` passes
    - _Requirements: 5.1, 7.1, 7.2, 7.3, 7.4, 7.5, 9.1, 9.2_
  - [ ]* 7.2 Write a property test for Undo
    - **Property 7: Undo**
    - _Requirements: 7.5_

- [x] 8. Game logic
  - [x] 8.1 Write `src/game/progress.ts`
    - `Progress`, `parseProgress`, `unlockedNights`, `firstOrderToPlay`, and `servedCount` from the design. Unlocked Nights are derived from `served`, never stored.
    - Add example tests: a fresh Progress has only Night 1 unlocked; serving all of Night 1 unlocks Night 2; corrupt JSON gives a fresh Progress.
    - Verify: `pnpm --filter paper-ghost-shop test -- --run progress` passes
    - _Requirements: 4.2, 4.4, 16.2, 16.3_
  - [ ]* 8.2 Write a property test for Progress
    - **Property 11: Progress round trip**
    - _Requirements: 16.2, 16.3_
  - [x] 8.3 Write `src/game/candles.ts`
    - `CANDLE_COUNT`, `tick` (ignores negative steps, caps a step at 250 ms, does nothing while not running), `candleLevels`, and `isOut`.
    - Add example tests: at half the total time, candles 1 and 2 are out, candle 3 is half, and candles 4 and 5 are full.
    - Verify: `pnpm --filter paper-ghost-shop test -- --run candles` passes
    - _Requirements: 8.1, 8.2, 8.5, 8.6_
  - [ ]* 8.4 Write a property test for candles
    - **Property 8: Candle levels**
    - _Requirements: 8.2_
  - [x] 8.5 Write `src/game/tutorial.ts`
    - The 8 steps from the design's tutorial table. Step 3 is the false hint and step 4 corrects it.
    - Verify: `pnpm --filter paper-ghost-shop exec tsc --noEmit` passes
    - _Requirements: 12.1, 12.4_
  - [x] 8.6 Write `src/game/machine.ts`
    - `Screen`, `GameEvent`, `GameState`, and `reduce`, following the design's transition table. Events that match no row leave the state unchanged. The tutorial starts only on Night 1 Order 1 while `tutorialDone` is false.
    - Add `test/machine.test.ts` with one case per table row, including a locked Night, an unseen fold kind going through `fold-intro`, a failed serve, a timeout retry, and Night cleared after Order 3.
    - Verify: `pnpm --filter paper-ghost-shop test -- --run machine` passes
    - _Requirements: 1.2, 1.3, 2.3, 2.4, 4.3, 4.4, 5.2, 9.3, 9.4, 9.5, 9.6, 10.3, 11.2, 12.3, 13.5_
  - [ ]* 8.7 Write a property test for the machine
    - **Property 12: Machine safety**
    - _Requirements: 4.2, 4.3_

- [x] 9. Ghost skins and drift
  - [x] 9.1 Write `src/ghost/skin.ts`
    - `SKIN_SIZE`, `SkinPixels`, `paintMask`, and `hueShift`.
    - Add example tests: `paintMask` on a small synthetic silhouette; `hueShift` of pure red by 120° gives pure green; transparent pixels stay transparent.
    - Verify: `pnpm --filter paper-ghost-shop test -- --run skin` passes
    - _Requirements: 2.2, 18.3, 18.4_
  - [x] 9.2 Write `src/ghost/guests.ts`
    - `guestSkin(style, seed, mask)` for the four styles, using a mulberry32 generator. Paint only masked cells.
    - Verify: a unit test shows two calls with the same arguments return equal pixels
    - _Requirements: 13.6_
  - [ ]* 9.3 Write a property test for guest skins
    - **Property 9: Guest skins**
    - _Requirements: 13.6, 18.3_
  - [x] 9.4 Write `src/ghost/drift.ts`
    - `Drifter`, `stepDrifters` (20 to 40 px/s, bouncing off the bounds with the bob included), and `bobOffset` (±8 px).
    - Verify: a unit test steps one drifter 1,000 times and it stays inside the bounds
    - _Requirements: 13.1, 13.3_
  - [ ]* 9.5 Write a property test for drift
    - **Property 10: Drift bounds**
    - _Requirements: 13.3_
  - [x] 9.6 Draw the 3 night customer skins
    - Write `scripts/make-night-skins.ts`. It holds each skin as 64 rows of palette characters and writes `assets/skin-night-1.png` (sugar skull), `skin-night-2.png` (pumpkin with vine), and `skin-night-3.png` (barn red with folk tulip) as 64 × 64 PNGs.
    - Verify: the script runs with `pnpm --filter paper-ghost-shop exec tsx scripts/make-night-skins.ts`, and the three PNGs are 64 × 64
    - _Requirements: 18.4_

- [x] 10. Checkpoint: pure logic
  - Verify: `pnpm --filter paper-ghost-shop test -- --run` passes. Ask the user if anything is unclear before building screens.

- [x] 11. Renderers and screens
  - [x] 11.1 Write `src/render/ghost.ts`
    - `drawGhost` with the four steps from the design: silhouette, skin clipped with `destination-in` on a scratch canvas, multiply, then the Face at `FACE_ANCHOR = { x: 117, y: 102 }`. Nearest-neighbor throughout. Cache per skin and scale. A null skin draws the white silhouette.
    - Verify: a scratch page shows the white ghost and the three night skins with every mood, and faces sit where the asset preview put them
    - _Requirements: 18.1, 18.2, 18.3, 18.5_
  - [x] 11.2 Write `src/render/sheet.ts` and `src/render/candles.ts`
    - `drawPaper` fills a Design with the tint and the `paper.webp` grain in multiply.
    - The candle renderer draws `candle-unlit` clipped from the top by each level, the 4-frame `flame` at the top of the wax while lit, and a stub with no flame when out.
    - Verify: a scratch page shows a cut sheet in each Night tint, and five candles at levels 1, 0.75, 0.5, 0.1, and 0
    - _Requirements: 8.3, 8.4_
  - [x] 11.3 Write the Title and Ghost_Wall screens
    - Title on `bg-night` with the ribbon title, a floating white ghost, ENTER, and a Ghost_Wall button.
    - Ghost_Wall on `bg-night` with the Player_Ghost (with a "YOU" tag) and the 8 Guest_Ghosts drifting, and BACK.
    - Verify: in the dev build, the wall shows 9 ghosts drifting and none leave the screen over a minute; without a saved skin it shows 8
    - _Requirements: 1.1, 13.1, 13.2, 13.3, 13.4, 13.5_
  - [x] 11.4 Write the Draw yourself screen
    - The silhouette with the 64 × 64 grid, brush, eraser, Undo (whole-grid snapshots), the six swatches, and SUMMON. Paint only cells inside `paintMask`. `face-neutral` draws on top.
    - SUMMON encodes the grid as a PNG data URL and sends `summoned`.
    - Verify: painting outside the body does nothing, Undo removes the last stroke, and SUMMON with no paint saves a transparent PNG
    - _Requirements: 2.1, 2.2, 2.3, 2.5_
  - [x] 11.5 Write the jumpscare
    - `playJumpscare` with the Summon and Timeout timings from the design, `face-scare`, and `sfx-scream`.
    - Verify: the Summon scare takes under 2 s, timed with the browser's performance panel
    - _Requirements: 2.4, 3.1, 3.2, 10.1_
  - [x] 11.6 Write the Night map
    - `bg-night` with a node on each stone clearing at the positions in the requirements, each a panel with the Night's first target thumbnail and `icon-lock` while locked. The served counter, the Player_Ghost, and a Ghost_Wall button.
    - Verify: with fresh Progress, only Night 1 opens; nodes sit on the clearings at 1280 × 720 and 1920 × 1080
    - _Requirements: 4.1, 4.2, 4.3_
  - [x] 11.7 Write the Fold intro
    - Animate each fold line with `partialReflection` (copied from `my_apps/papel-picado/src/fold-anim.ts`), 700 ms per fold with 250 ms pauses, the click sound at each fold end, and the Guide bubble with the fold name and tradition note. A tap after the last fold sends `intro-done`.
    - Verify: Night 2 Order 3 shows three folds ending on the wedge the Order screen then shows
    - _Requirements: 5.2, 5.3, 5.4_
  - [x] 11.8 Write the Order screen
    - The CSS grid from the design with the Order_Card, Tool_Rail (Blade, Gouge, Undo, Peek), the Folded_Sheet canvas, Serve, and the full-height Candle_Column.
    - Pointer events with `touch-action: none`, strokes mapped to folded-view mm, `pointercancel` discards a stroke, falling pieces animate from `lastDropped()`.
    - Peek on hold. The 3 s request bubble. The tutorial bubbles with highlights, which pause the candles. The candle clock on `requestAnimationFrame`, paused on `visibilitychange`, with `sfx-snuff` per candle and `candles-out` at the end.
    - A not-closed gouge shows "Close the loop." in the Guide bubble for 1.5 s.
    - Verify: Night 1 Order 1 runs the tutorial, a cut against the fold shows mirrored on Peek, and letting the candles burn out plays the Timeout jumpscare
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 7.1, 7.2, 7.4, 7.5, 7.6, 7.7, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 12.1, 12.2, 12.3_
  - [x] 11.9 Write the result, timeout, and Night cleared screens
    - Order served and Not quite with the unfolded cut, the Customer's happy or angry face, the Match_Score, and NEXT or RETRY.
    - The "THE CANDLES DIED" banner with RETRY after the Timeout jumpscare.
    - Night cleared with the ribbon and the three Customers drifting upward.
    - Verify: a serve at or above the night's Pass_Score shows ORDER SERVED, below it shows NOT QUITE, and RETRY starts the same Order with full candles
    - _Requirements: 9.3, 9.4, 9.5, 9.6, 10.2, 10.3, 11.1, 11.2_

- [x] 12. Wire up and playtest
  - [x] 12.1 Write `src/main.ts`
    - Load assets and Progress, create the `GameState`, and mount a router that renders the current screen and sends events to `reduce`.
    - Save Progress to `localStorage` under `paper-ghost-shop:progress` after every `reduce` that changes it. Ignore storage errors.
    - Verify: reloading the page mid-game keeps the Player_Ghost, served Orders, and unlocked Nights
    - _Requirements: 1.2, 1.3, 16.1, 16.2, 16.3_
  - [x] 12.2 Playtest every Order
    - Play all 9 Orders. Check each target looks like its name, the per-night Pass_Scores and candle times feel fair, faces line up at the anchor, and whether multiply hides the highlights. Tune `stages.ts` and `FACE_ANCHOR`, and redraw highlights on top if needed.
    - Verify: `pnpm --filter paper-ghost-shop build` succeeds, `pnpm -r test -- --run` passes, and every Order can be passed by hand in the time given
    - _Requirements: 6.4, 9.3, 18.1_

## Notes

- Tasks marked `*` are optional property tests. The Stage_Data test (6.4) is required, because Requirement 14.4 asks for it.
- The old `my_apps/papel-picado` app stays untouched until the author decides whether to delete it.
- Sound files are supplied by the author. Until they arrive, the Game runs silently through the fallbacks.
