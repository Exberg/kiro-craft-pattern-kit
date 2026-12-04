![Kiro Paper Cut Kit Banner](xmedia/banner.webp)

# The Paper Ghost Shop

**A haunted paper-cutting game that runs in your browser, built with Kiro.**

**[Play it in your browser →](https://paper-ghost-shop.vercel.app/)**

You died, and the afterlife put you to work in a small paper shop that opens at midnight. Ghosts line up at the counter. They can't hold scissors anymore, but they still want the paper cuts they loved when they were alive. Cut each order before the candles burn out. Get it right and the ghost rests. Let the last candle die and the ghost comes for you.

The paper behaves like real paper. Every sheet is folded the way the craft is done, each stroke cuts through every layer, and pieces that lose their hold fall away. When you serve an order, the shop unfolds your sheet and compares it with the ghost's pattern. You only see the symmetry once you open it up, the same as at a real table.

There are three nights and three folk traditions: Día de Muertos papel picado, Halloween, and Pennsylvania Dutch hex signs. You also paint your own ghost, hang it on a shared wall, and post your cuts to a leaderboard where the server replays every cut to check the score.

<table>
<tr>
<td align="center"><img src="xmedia/1.png" alt="Title screen: a white ghost floats over a moonlit graveyard under The Paper Ghost Shop sign, with an Enter button" width="242" /></td>
<td align="center"><img src="xmedia/3.png" alt="Draw yourself screen: a painted pixel ghost with a color palette, under a You're dead, draw yourself banner" width="242" /></td>
<td align="center"><img src="xmedia/2.png" alt="Target pattern: a pink papel picado sheet with a calavera skull cut out" width="242" /></td>
</tr>
<tr>
<td align="center"><sub>The shop opens at midnight</sub></td>
<td align="center"><sub>You're dead. Draw yourself.</sub></td>
<td align="center"><sub>A ghost's order: the papel picado calavera</sub></td>
</tr>
</table>

## How to play

1. **Draw yourself.** You're a ghost now. Paint your skin on a 64 × 64 pixel grid over the Kiro ghost shape. Your ghost appears on your Ghost Wall, where you can choose to share it with other players.
2. **Take an order.** Each customer shows the pattern they want, unfolded. The sheet arrives already folded. The first time a night uses a new fold, the sheet folds itself on screen so you see how the real craft is done.
3. **Cut.** The Blade cuts along your stroke through every layer. The Gouge removes the area inside a loop you draw. Undo removes your last cut, and holding Peek shows the sheet unfolded.
4. **Serve.** The game unfolds your sheet and scores it against the target. If the cut falls short, or the candles run out, you retry the same order.

| Night | Tradition | Sheet | Folds | Orders |
| --- | --- | --- | --- | --- |
| 1 | Día de Muertos papel picado | Tissue rectangle | In half | Calavera, cross, marigold |
| 2 | Halloween | Square | In half, then 8 wedges | Bat window, jack-o'-lantern face, spider web |
| 3 | Pennsylvania Dutch hex signs | Square | 4 wedges, then 8 wedges | Four-petal rosette, 8-point star, double rosette |

Progress is saved in the browser's local storage.

**Pause** stops the candles during an order. Resume keeps the current cut and candle time. Restart Order gives you a fresh sheet and full candles. Quit to Title discards the current cut and keeps your completed orders.

## Run it

Requires Node.js 20+ and pnpm 9+.

```sh
pnpm install
pnpm dev         # start the game
pnpm build       # static site in dist/
pnpm test        # run the engine and game tests once
pnpm typecheck   # type-check the game and its tests
```

The bundled music and effects are listed in the [audio credits](assets/audio-credits.md).

## Leaderboards

Open **Leaderboard** from the title screen or night map. After serving an order, choose **Publish score** to share the cut and a public nickname. A stage board keeps each browser guest's best submitted cut. The overall board requires a published score for all nine stages and ranks players by their average. Every entry opens the original cut at up to 300% zoom. The overall viewer includes a stage picker for all nine cuts.

The leaderboard uses the recorded cutting operations to calculate scores on the server. Existing local saves still unlock the same nights and stages. Cuts created before the leaderboard was added must be replayed and published to appear in the rankings.

For local play with a database, enable `PAPER_GHOST_LOCAL_LEADERBOARD=1` when running `pnpm dev` or `pnpm preview`. The embedded Postgres database persists to `.leaderboard-local/`. Its data stays on the local machine.

## Community Ghost Wall

The wall samples up to nine shared ghosts when opened and shows your own custom ghost alongside them. Sample guests fill empty spaces. Click a community ghost to see their completion percentage and zoom into their published leaderboard artwork. Click **You** and choose **Share my ghost** to publish your custom skin and completion count under your nickname. Completion updates after serving an order. Entries on the leaderboard retain their separate score verification.

## Built with Kiro

The whole project came from two Kiro specs in `.kiro/specs/`. Each spec has a requirements document, a design document, and a task list. Kiro wrote the code task by task, and I reviewed each step against the spec.

### Spec 1: `paper-cut-kit`, the engine

The project started as a Skeleton Crew-style starter kit modeled on [Kiro InteractionKit](https://github.com/Harpita-P/Kiro-InteractionKit). The plan was a paper-cutting engine that other developers could build on, with an MCP server, steering files, a validate-on-save hook, Kiro skills, and two demo apps.

- **Requirements:** cutting, folding, fall-out detection, replay, SVG and PDF export, and stroke smoothing, written as numbered acceptance criteria.
- **Design:** picks the libraries (Clipper2 for polygon math, pdf-lib for export), defines the integer coordinate model and the fold model, and lists 13 correctness properties such as "replay is deterministic" and "unfolding reproduces the per-layer cut union".
- **Tasks:** all 86 tasks are complete. Each correctness property became a fast-check property test.

### Spec 2: `paper-ghost-shop`, the game

Halfway through, I decided a finished, polished game would make a better entry than a template. I wrote a second spec in Kiro's requirements-first workflow, and it turned the kit into The Paper Ghost Shop:

- The first tasks removed the steering files and skills that only made sense for a template, and repaired the tests that depended on them.
- The design records the decision to change the engine even though the kit's own steering said not to. The game needed three new engine functions: `foldLinesFor`, `foldedView`, and `matchScore`.
- The design dropped WebGL for Canvas 2D because every image is pixel art. That removed a dependency and a shader.
- 12 more correctness properties cover the game: score bounds and symmetry, fold symmetry, undo, candle levels, guest skins, ghost drift, the progress save round trip, and the screen state machine.

The repository was flattened from a monorepo into one app after the specs were written, so some paths in the specs (`kiro_papercut_kit/core`, `my_apps/`) now live at `src/core` and the repository root.

### What made specs work for this project

- **Every task ends with a Verify line**, which names the command or test that proves the task is done. Kiro had to show a passing check before moving on.
- **The properties were planned before the code.** Paper-cutting geometry has edge cases that example tests miss, such as slivers, cuts on a fold line, and pieces that barely touch. Writing the invariants in the design meant fast-check searched for those cases from the first task.
- **The game logic was built and tested before any screen used it.** The task order kept the state machine, candles, order session, and progress as pure modules, so the screens only had to draw them.

Today the suite has 322 tests in 49 files. 12 of the files are property tests.

## Architecture

The code has three layers. Each layer imports only from the layers below it.

```
  screens, render, audio      DOM and Canvas 2D: one module per screen, pixel-art drawing, sound
            │
  game, sheet, ghost          pure game logic: screen state machine, candle clock, order session,
            │                 progress saves, ghost skins and drift (no DOM, tested directly)
            │
  core                        pure geometry engine: cut, fold, replay, score, export (no DOM)
```

`test/core/boundary.test.ts` enforces the bottom boundary. It fails if the engine uses a browser API or imports anything from the game.

### One order, end to end

```
night's fold kind ──▶ foldLinesFor ──▶ fold ops ───────────┐
                                                           ├──▶ replay ──┬──▶ foldedView ──▶ what you see while cutting
your strokes ──▶ processStroke / closeStroke ──▶ cut ops ──┘             └──▶ unfolded design ──▶ Peek, result screen
                                                                                   │
target SVG ──▶ parseSvgPath ──▶ gouge ops, replayed through the same folds ──▶ target design
                                                                                   │
                                  orderMatchScore(your removed area, target's removed area) ──▶ score
```

The target pattern is cut through the same folds and the same `replay` code as your strokes. Both follow the same fall-out rule, so the comparison is fair by construction.

### Leaderboard verification

The client never sends a score. A published entry contains the operation log of the cut. `server/leaderboard.ts` parses the log, replays it with the same engine, and computes the score on the server. A forged score has nothing to attach to. The same log draws the artwork in the leaderboard viewer, so the image you zoom into is the cut that was scored.

## The engine

`src/core` does all the geometry. The game calls it only through `src/core/index.ts`.

- **Integer coordinates:** sheet millimetres are stored as integers at 1000 units per mm (`toInt`, `toMm`). Boolean operations on integers give exact, repeatable results, which replay and server scoring depend on.
- **Swappable backend:** polygon math runs through a `GeometryEngine` interface (difference, union, intersect, offset, and nesting tree). Clipper2 is the current implementation. If a coordinate leaves the safe integer range, the engine throws a typed error, and `tryEngine` turns it into an error result.
- **Cutting:** freehand strokes are simplified and smoothed into cut polygons (`processStroke`, `closeStroke`). The Blade offsets the stroke into a cut with round ends (`applyBlade`). The Gouge removes the inside of a loop (`applyGouge`). Pieces that no longer touch the sheet edge fall out (`dropLoosePieces`).
- **Folding:** `foldLinesFor` returns the fold lines for half, quarter, and eighth folds. `applyFold` tracks each layer as a reflection. A cut on the folded stack is mapped through every layer, and `foldedView` draws the stack as you would see it.
- **Replay:** every design is an operation log with a schema version (`createLog`, `append`, `serialize`, `parse`). `replay` rebuilds the sheet from the log. Undo, Peek, scoring, and the leaderboard viewer all read from it.
- **Scoring:** `matchScore` measures exact overlap between removed areas. `orderMatchScore` also gives partial credit to cuts close to the target, checks how much of the target you covered, and counts stray cuts against you.
- **Export:** designs convert to SVG (`toCuttingSvg`), and `toPatternPdf` tiles a pattern across A4 or Letter pages at real scale, so you can print one and cut it with real scissors.

## Repository layout

```
src/           the game (Vite, vanilla TypeScript, Canvas 2D)
src/core/      the geometry engine (pure TypeScript, no DOM)
src/targets/   the 9 target patterns, as SVG in sheet millimetres
api/           the Vercel leaderboard and Ghost Wall endpoint
server/        score verification and PostgreSQL access
db/            database schema for deployment
test/          game tests
test/core/     engine tests
assets/        images and font, served from the site root
scripts/       generators for src/targets/ and the night skins
.kiro/specs/   the Kiro specs for the engine and the game
xmedia/        README images
```

To regenerate the targets or the night skins, run `pnpm exec tsx scripts/make-targets.ts` or `pnpm exec tsx scripts/make-night-skins.ts`.

## License

MIT. See [LICENSE](LICENSE). The Pixelify Sans font is under the SIL Open Font License (`assets/fonts/OFL.txt`).
