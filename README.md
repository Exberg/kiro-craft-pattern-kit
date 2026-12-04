![Kiro Paper Cut Kit Banner](xmedia/banner.webp)

# The Paper Ghost Shop

**A browser game about folk paper cutting, built on the Kiro Paper Cut Kit geometry engine.**

You died, and the afterlife put you to work in a small paper shop that opens at midnight. Ghosts line up at the counter. They can't hold scissors anymore, but they still want the paper cuts they loved when they were alive. Cut each order before the candles burn out. Get it right and the ghost rests. Let the last candle die and the ghost comes for you.

## How to play

1. **Draw yourself.** You're a ghost now. Paint your skin on a 64 × 64 pixel grid over the Kiro ghost shape. Your ghost appears on your Ghost Wall, where you can choose to share it with other players.
2. **Take an order.** Each customer shows the pattern they want, unfolded. The sheet arrives already folded. The first time a night uses a new fold, the sheet folds itself on screen so you see how the real craft is done.
3. **Cut.** The Blade cuts along your stroke through every layer. The Gouge removes the area inside a loop you draw. Undo removes your last cut, and holding Peek shows the sheet unfolded.
4. **Serve.** The game unfolds your sheet and scores it against the target. The pass marks are 40%, 45%, and 50% across the three nights, and 35% for the first order of Night 1. Below the pass mark, or if the candles run out, you retry the same order.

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

## Deploy to Vercel

1. In Vercel, import [`Exberg/kiro-papercutgame`](https://github.com/Exberg/kiro-papercutgame) as a Git project. Use the repository root and the **Vite** framework preset. Keep the root selected so Vercel can build both the frontend and the function in `api/`. [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)

   | Project setting | Value |
   | --- | --- |
   | Production branch | `main` |
   | Root directory | Repository root |
   | Node.js version | `22.x` |
   | Install command | `pnpm install --frozen-lockfile` |
   | Build command | `pnpm build` |
   | Output directory | `dist` |

2. Connect a Neon Postgres database to the Vercel project. Check that the deployment environment has `DATABASE_URL` or `POSTGRES_URL` available to the server function. Configure Production and any Preview environment that needs shared rankings. [Neon for Vercel](https://vercel.com/marketplace/neon)
3. In the Neon SQL Editor, run [`db/leaderboard.sql`](db/leaderboard.sql) against the database branch used by that environment. The script creates the score and Ghost Wall tables and can be rerun on an existing leaderboard without losing entries. If a preview uses its own database branch, make sure that branch has the same schema.
4. Deploy or redeploy after connecting the database. Open `/api/leaderboard?board=overall` and `/api/leaderboard?view=ghosts` on the deployment URL. Both should return JSON with HTTP 200. A new database returns `{"rankings":[]}` and `{"ghosts":[]}` respectively.
5. Play and serve an order, publish its score, and reopen the cut from its stage leaderboard. Open **Ghost Wall → You → Share my ghost** to verify the profile write. Open the wall in a separate browser session to check that the shared ghost can be selected and its completion and artwork can be viewed.

If the API returns HTTP 503, verify the database variable, deployment environment, and schema, then check the Vercel function logs. The single-player game can run on a static host by serving `dist/`. Sharing and community rankings require the function and database.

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

## The engine

`src/core` does all the geometry. The game keeps rendering, input, sound, and game state in its own code and calls the engine through `src/core/index.ts`. `test/core/boundary.test.ts` checks that the engine uses no browser APIs and imports nothing from the game.

- **Cutting:** freehand strokes are smoothed and turned into cut polygons (`processStroke`, `closeStroke`, `applyBlade`, `applyGouge`). Pieces that no longer touch the sheet edge fall out.
- **Folding:** `foldLinesFor` returns the fold lines for half, quarter, and eighth folds. `applyFold` and `foldedView` cut through every layer and show the folded stack.
- **Replay:** every design is an operation log. `replay` rebuilds it, so the player's cuts and each target pattern go through the same code path.
- **Scoring:** `matchScore` measures exact overlap. `orderMatchScore` also gives partial credit to nearby cuts and checks how much of the target was covered.
- **Export:** cut designs convert to SVG, and `toPatternPdf` tiles them across A4 or Letter pages at real scale.

## Built with Kiro

Both parts were built from Kiro specs in `.kiro/specs/`. Each spec has requirements, a design, and a task list.

- `paper-cut-kit` covers the engine.
- `paper-ghost-shop` covers the game and the three functions it added to the engine: fold kinds, the folded view, and the match score.

Each task ends with a check that proves it is done. Correctness properties from the designs are tested with fast-check.

## License

MIT. See [LICENSE](LICENSE). The Pixelify Sans font is under the SIL Open Font License (`assets/fonts/OFL.txt`).
