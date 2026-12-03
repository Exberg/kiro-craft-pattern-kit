![Kiro Paper Cut Kit Banner](xmedia/banner.webp)

# The Paper Ghost Shop

**A browser game about folk paper cutting, built on the Kiro Paper Cut Kit geometry engine.**

You died, and the afterlife put you to work in a small paper shop that opens at midnight. Ghosts line up at the counter. They can't hold scissors anymore, but they still want the paper cuts they loved when they were alive. Cut each order before the candles burn out. Get it right and the ghost rests. Let the last candle die and the ghost comes for you.

## How to play

1. **Draw yourself.** You're a ghost now. Paint your skin on a 64 × 64 pixel grid over the Kiro ghost shape. Your ghost joins the other apprentices on the ghost wall.
2. **Take an order.** Each customer shows the pattern they want, unfolded. The sheet arrives already folded. The first time a night uses a new fold, the sheet folds itself on screen so you see how the real craft is done.
3. **Cut.** The Blade cuts along your stroke through every layer. The Gouge removes the area inside a loop you draw. Undo removes your last cut, and holding Peek shows the sheet unfolded.
4. **Serve.** The game unfolds your sheet and scores it against the target. A score of 70% or higher satisfies the ghost. Below that, or if the candles run out, you retry the same order.

| Night | Tradition | Sheet | Folds | Orders |
| --- | --- | --- | --- | --- |
| 1 | Día de Muertos papel picado | Tissue rectangle | In half | Calavera, marigold, cross |
| 2 | Halloween | Square | In half, then 8 wedges | Bat window, jack-o'-lantern face, spider web |
| 3 | Pennsylvania Dutch hex signs | Square | 4 wedges, then 8 wedges | Four-petal rosette, 8-point star, double rosette |

Progress is saved in the browser's local storage.

## Run it

Requires Node.js 20+ and pnpm 9+.

```sh
./setup.sh                         # or setup.bat on Windows: install, build, smoke test
pnpm --filter paper-ghost-shop dev # start the game
```

Other commands, from the repository root:

```sh
pnpm build   # build the engine and the game (static site in my_apps/paper-ghost-shop/dist)
pnpm test    # run every Vitest suite once
pnpm smoke   # build the engine and run its smoke script
```

The game ships without sound files. Every sound falls back to silence, so it plays without them.

## Repository layout

```
kiro_papercut_kit/core/   @paper-cut-kit/core: the geometry engine (pure TypeScript, no DOM)
my_apps/paper-ghost-shop/ the game (Vite, vanilla TypeScript, Canvas 2D)
.kiro/specs/              the Kiro specs for the engine and the game
xmedia/                   README images
```

## The engine

`@paper-cut-kit/core` does all the geometry. The game imports it only through the package entry point, and keeps rendering, input, sound, and game state in app code.

- **Cutting:** freehand strokes are smoothed and turned into cut polygons (`processStroke`, `closeStroke`, `applyBlade`, `applyGouge`). Pieces that no longer touch the sheet edge fall out.
- **Folding:** `foldLinesFor` returns the fold lines for half, quarter, and eighth folds. `applyFold` and `foldedView` cut through every layer and show the folded stack.
- **Replay:** every design is an operation log. `replay` rebuilds it, so the player's cuts and each target pattern go through the same code path.
- **Scoring:** `matchScore` compares the region removed by the player with the region removed by the target (intersection over union, 0 to 1).
- **Export:** cut designs convert to SVG, and `toPatternPdf` tiles them across A4 or Letter pages at real scale.

## Create your own app

Add a folder under `my_apps/` with a `package.json` that depends on `"@paper-cut-kit/core": "workspace:*"`, then run `pnpm install`. The workspace picks up every folder in `my_apps/`. Use `my_apps/paper-ghost-shop` as a reference for the Vite setup.

## Built with Kiro

Both parts were built from Kiro specs in `.kiro/specs/`. Each spec has requirements, a design, and a task list.

- `paper-cut-kit` covers the engine.
- `paper-ghost-shop` covers the game and the three functions it added to the engine: fold kinds, the folded view, and the match score.

Each task ends with a check that proves it is done. Correctness properties from the designs are tested with fast-check.

## License

MIT. See [LICENSE](LICENSE). The Pixelify Sans font is under the SIL Open Font License (`my_apps/paper-ghost-shop/assets/fonts/OFL.txt`).
