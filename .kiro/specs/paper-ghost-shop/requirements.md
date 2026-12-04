# Requirements Document

## Introduction

The Paper Ghost Shop is a Kiroween 2026 Costume Contest submission. It is a browser game about folk paper cutting, built on the Core_Library in `kiro_papercut_kit/core`. It replaces the Papel Picado Studio demo app.

### Premise

You died, and the afterlife put you to work in a small paper shop that opens at midnight. Ghosts line up at the counter. They can't hold scissors anymore, but they still want the paper cuts they loved when they were alive: a papel picado banner for Día de Muertos, a bat for Halloween, a hex sign for the barn door. You cut each order before the candles burn out. Get it right and the ghost rests. Let the last candle die and the ghost comes for you.

Your first job is to draw yourself, because you're a ghost now too. Every ghost in the game has the same shape, the Kiro ghost, and your drawing becomes your ghost's skin. Your ghost floats on the shop's ghost wall with the other apprentices.

### How the game teaches the craft

Players never fold paper themselves. Each sheet arrives already folded. The first time a night uses a new fold, the sheet folds itself on screen so the player sees how the real craft is folded. The player cuts the folded sheet, and the game unfolds it to show the symmetric result.

### Decisions in this draft

- The app lives in a new folder, `my_apps/paper-ghost-shop`. The old `my_apps/papel-picado` stays until the new app works, then the author decides whether to delete it.
- Every ghost (player, customers, guest ghosts, the guide) uses the same Ghost_Silhouette with a different Ghost_Skin and a Face for its mood.
- A jumpscare is a ghost scaled up to fill the screen with the scare Face. The game has no separate jumpscare image.
- The spec author draws the Customer skins as 64 × 64 pixel grids, in the same format a player paints. The Game generates Guest_Ghost skins in code at run time.
- The paper sheet is drawn in code: a flat color per Order, tinted over the `paper.webp` grain texture.
- A failed order (timeout or a score below the night's Pass_Score) is replayed. The night does not move on until the order passes.
- The ghost wall shows the player's ghost and Guest_Ghosts that ship with the app. A shared online gallery is out of scope.
- Night 3 uses a square sheet, so the Core_Library's fall-out rule (which tests contact with the sheet's bounding rectangle) works without changes.

### Out of scope

User-controlled folding, a shared online ghost gallery or any backend, accounts, a no-scares mode, printing, the pumpkin app, and README or submission write-up changes.

## Screens

### Visual style

The style is soft pixel art with the layout habits of Clash Royale and Clash of Clans. The supplied assets set the look:

- Pixel art with a dark purple outline. Every image scales with nearest-neighbor sampling, so pixels stay sharp.
- Cream panels and buttons with gold trim, a purple ribbon with gold edges for titles, and a cream speech bubble.
- Big icon buttons with a press-down effect. Few words on screen. Icons and numbers carry most information, and dialogue appears in one speech bubble at a time.
- Warm candlelight and ghost-cyan accents on a dark purple-black background.
- The display font is Pixelify Sans (Google Fonts, SIL Open Font License), which matches the pixel art.

### Screen flow

```
Title ──▶ Draw yourself ──▶ Summon jumpscare ──▶ Night map
                                                    │
         ┌──────────────────────────────────────────┘
         ▼
   [Fold intro] ──▶ Order ──┬──▶ Order served ──▶ next order or Night cleared ──▶ Night map
         ▲                  ├──▶ Not quite (below pass)  ──▶ retry same order ──┐
         │                  └──▶ Timeout jumpscare ──▶ retry same order ────────┤
         └──────────────────────────────────────────────────────────────────────┘

Title or Night map ──▶ Ghost wall ──▶ back
```

The Fold intro appears only the first time a fold type is used. The tutorial is the guide's bubbles over the first order of Night 1, not a separate screen.

### 1. Title

```
╭──────────────────────────────────────────────╮
│                                              │
│          ╔═════════════════════════╗         │
│          ║   THE PAPER GHOST SHOP  ║         │
│          ╚═════════════════════════╝         │
│                    .-.                       │
│                   (o o)                      │
│                   | O |                      │
│                   '~~~'                      │
│                                              │
│              ╭──────────────╮                │
│              │   ▶  ENTER   │                │
│              ╰──────────────╯                │
│                                 [ghost wall] │
╰──────────────────────────────────────────────╯
```

### 2. Draw yourself

The Ghost_Silhouette fills the canvas with a 64 × 64 paint grid over it. The brush fills whole grid pixels. Paint stays inside the silhouette, and the neutral Face always draws on top. How skins are drawn is described in the Ghost rendering section.

```
╭──────────────────────────────────────────────╮
│      ═══ YOU'RE DEAD. DRAW YOURSELF. ═══     │
│                                              │
│  ╭────╮          ╭──────────╮                │
│  │ ✎  │         ╱            ╲               │
│  ╰────╯        │   ●      ●   │              │
│  ╭────╮        │              │              │
│  │ ⌫  │        │  Ghost_      │              │
│  ╰────╯        │  Silhouette  │              │
│  ╭────╮        │              │              │
│  │ ↶  │         ╲╱╲╱╲╱╲╱╲╱╲╱╲╱               │
│  ╰────╯                                      │
│  ● ● ● ● ● ●       ╭────────────╮            │
│  colors            │  SUMMON ☠  │            │
│                    ╰────────────╯            │
╰──────────────────────────────────────────────╯
```

### 3. Summon jumpscare

The plain white Kiro ghost with the scare Face fills the screen with a flash and a scream. Then the player's ghost floats in and the game continues to the Night map.

### 4. Night map

```
╭──────────────────────────────────────────────╮
│  (your ghost)                     ☠ 3/9      │
│                                              │
│        ╭───────╮                             │
│        │NIGHT 3│ 🔒  hex signs               │
│        ╰───┬───╯                             │
│            ╎                                 │
│        ╭───┴───╮                             │
│        │NIGHT 2│ 🔒  halloween               │
│        ╰───┬───╯                             │
│            ╎                                 │
│        ╭───┴───╮                             │
│        │NIGHT 1│ ▶  día de muertos           │
│        ╰───────╯                             │
│                                 [ghost wall] │
╰──────────────────────────────────────────────╯
```

The counter shows satisfied ghosts out of all orders. The map uses `bg-night.webp`, a graveyard path that rises toward a gate. The path has three stone clearings, and each Night node sits on one: Night 1 on the lowest clearing (about x 740, y 595 in the 1344 × 756 image), Night 2 on the middle one (about x 655, y 415), and Night 3 on the top one (about x 640, y 250). Each node is a ui-panel showing that Night's first Target_Pattern as a thumbnail, with `icon-lock` over it while locked.

### 5. Order (main game)

```
╭─────────────────────────────────────────╮╭─────╮
│ ╭─────╮ ╭──────────╮                    ││  )  │
│ │ .-. │ │  target  │  NIGHT 1 · 2/3     ││ |~| │
│ │(o o)│ │ unfolded │                    ││ |_| │
│ ╰─────╯ ╰──────────╯                    ││     │
╰─────────────────────────────────────────╯│  )  │
╭─────╮                                    ││ |~| │
│ ✂   │      ╭───────────────────╮         ││ |_| │
├─────┤      │                   │         ││     │
│ ◯   │      │   folded sheet    │         ││  )  │
├─────┤      │                   │         ││ |~| │
│ ↶   │      │                   │         ││ |_| │
├─────┤      ╰───────────────────╯         ││     │
│ 👁  │                                    ││  .  │
╰─────╯  ╭───╮                             ││ | | │
         │o o│< "Cut the fold edge. Hehe." ││ |_| │
         ╰───╯         ╭─────────────╮     ││     │
                       │   SERVE ✔   │     ││  x  │
                       ╰─────────────╯     ││ |_| │
                                           │╰─────╯
```

- Top: the Order_Card with the customer ghost, the Target_Pattern shown unfolded, and progress through the night.
- Left: the Tool_Rail with Blade (✂), Gouge (◯), Undo (↶), and Peek (👁).
- Center: the Folded_Sheet.
- Bottom: the guide's speech bubble and the Serve button.
- Right: the Candle_Column, running the full height of the screen.

### 6. Fold intro

A flat sheet folds itself step by step on the canvas. The guide's bubble names the fold and gives one line about the tradition. Then the order starts with the folded sheet.

### 7. Order served / Not quite

```
╭──────────────────────────────────────────────╮
│          ╔═══════════════════════╗           │
│          ║     ORDER SERVED      ║           │
│          ╚═══════════════════════╝           │
│                                              │
│      ╭──────────╮        .-.                 │
│      │ your cut │       (^ ^)   "Rest at     │
│      │ unfolded │       | ♥ |    last..."    │
│      ╰──────────╯       '~~~'                │
│                                              │
│                  ┃ 84% ┃                     │
│                                              │
│              ╭──────────────╮                │
│              │   NEXT  ▶    │                │
│              ╰──────────────╯                │
╰──────────────────────────────────────────────╯
```

Below the Pass_Score, the banner reads "NOT QUITE", the ghost looks angry, and the button reads RETRY.

### 8. Timeout jumpscare

The last candle goes out, the screen turns black, and the customer ghost, in its own skin with the scare Face, lunges at the camera with a scream. A "THE CANDLES DIED" banner and a RETRY button follow.

### 9. Night cleared

A "NIGHT 1 CLEARED" banner appears, the night's satisfied ghosts drift upward, and the next night unlocks on the Night map.

### 10. Ghost wall

Ghosts drift around the whole screen, bobbing up and down. They are not pinned to a grid. The player's ghost has a "YOU" tag.

```
╭──────────────────────────────────────────────╮
│        ═══ APPRENTICES OF THE SHOP ═══       │
│                                              │
│     .-.                        .-.           │
│    (o o)   ~           .-.    (o o)          │
│    |YOU|              (o o)   |   |   ~      │
│    '~~~'      .-.     |   |   '~~~'          │
│              (o o)    '~~~'                  │
│        ~     |   |               .-.         │
│              '~~~'      ~       (o o)        │
│                                 |   |        │
│                                 '~~~'        │
│                              ╭──────────╮    │
│                              │  BACK    │    │
│                              ╰──────────╯    │
╰──────────────────────────────────────────────╯
```

## Nights

| Night | Tradition | Sheet | Fold | Orders |
| --- | --- | --- | --- | --- |
| 1 | Día de Muertos papel picado | Tissue rectangle, top strip left uncut for the string | In half | 3 (calavera, cross, marigold) |
| 2 | Halloween | Paper square | Orders 1 and 2 in half, order 3 in 8 wedges | 3 (bat window, jack-o'-lantern face, spider web) |
| 3 | Hex signs and witch marks | Paper square | Order 1 in 4 wedges, orders 2 and 3 in 8 wedges | 3 (four-petal rosette, 8-point star, double rosette) |

Every Target_Pattern is a set of holes and edge notches in a sheet that stays in one piece. A shape kept as solid paper in the middle of the sheet would fall out under the Core_Library's fall-out rule, so no target asks for one.

Tradition notes shown in the Fold intro:

- Night 1: Families hang papel picado for Día de Muertos. Artisans cut it through stacks of tissue with chisels. Folding is the way people make it at home.
- Night 2: Halloween paper cuts, like bats and jack-o'-lanterns, are often made by folding paper and cutting through every layer at once.
- Night 3: Pennsylvania Dutch hex signs are a folk tradition of round barn designs. Many people describe them as protection from bad luck, and historians still disagree on whether they were protective or decorative.

Default candle time per order, in seconds. These live in the Stage_Data and are tuned by playtesting.

| Night | Order 1 | Order 2 | Order 3 |
| --- | --- | --- | --- |
| 1 | 180 | 150 | 135 |
| 2 | 135 | 125 | 115 |
| 3 | 115 | 105 | 95 |

## Ghost rendering

Every ghost is drawn from three parts. `ghost-silhouette.webp` is a white body with shading, highlights, and a dark outline, so it is the base, the mask, and the outline at once.

1. Draw the Ghost_Silhouette.
2. Clip the Ghost_Skin to the Ghost_Silhouette's opaque pixels, so paint never shows outside the body.
3. Draw the clipped Ghost_Skin over the Ghost_Silhouette in multiply mode. The outline stays dark, the shading shows through the color, and unpainted pixels leave the body white.
4. Draw the Face for the ghost's mood, centered horizontally at the Face_Anchor.

Rules that keep the parts lined up:

- A Ghost_Skin is a 64 × 64 PNG that covers the Ghost_Silhouette's bounding box. It scales up with nearest-neighbor sampling.
- Every Face is drawn at the same scale as the Ghost_Silhouette, so one image pixel in a Face covers the same screen area as one image pixel in the Ghost_Silhouette.
- If multiply mode hides the white highlights, the Game draws the highlights from the Ghost_Silhouette again on top. This is decided by looking at the result.
- A Customer's three Orders in a Night share the Night's skin with a different hue shift per Order, so they look like three different ghosts.
- The Guide uses a flat ghost-cyan skin drawn in code.

Faces by situation:

| Face | Used for |
| --- | --- |
| `face-neutral` | Player_Ghost, Guest_Ghosts, the Guide, and a waiting Customer |
| `face-happy` | A satisfied Customer, and the Guide after a false hint |
| `face-angry` | A Customer on the Not quite screen |
| `face-scare` | Both jumpscares |

## Glossary

- **Game**: The Paper Ghost Shop app in `my_apps/paper-ghost-shop`.
- **Core_Library**: The `kiro_papercut_kit/core` package.
- **Ghost_Silhouette**: The fixed Kiro-ghost body, with shading and outline and no face, that every ghost in the Game shares.
- **Ghost_Skin**: A 64 × 64 PNG painted over the Ghost_Silhouette. The player's skin comes from the Draw yourself screen. Customer skins ship with the Game. Guest_Ghost skins are generated in code.
- **Face**: A transparent image of eyes and mouth for one mood, drawn on top of the Ghost_Skin.
- **Face_Anchor**: The point on the Ghost_Silhouette where every Face is centered, about 45% down from the top of the body. Its exact value is set by eye against the art.
- **Jumpscare**: A ghost scaled up to fill the screen with `face-scare`, with a flash and the scream sound.
- **Player_Ghost**: The ghost the player draws.
- **Guide**: The mischievous ghost that speaks in speech bubbles during the tutorial and Fold intros.
- **Customer**: The ghost that places an order.
- **Guest_Ghost**: A ghost shown on the Ghost_Wall whose skin the Game generates in code from a fixed seed.
- **Ghost_Wall**: The screen where ghosts float around.
- **Night**: A stage of three Orders tied to one tradition.
- **Order**: One Customer request with a Target_Pattern, a Fold_Type, and a candle time.
- **Fold_Type**: One of `half`, `quarter` (4 wedges), or `eighth` (8 wedges), defined as a list of fold lines on the flat sheet.
- **Folded_Sheet**: The sheet after the Order's fold lines are applied with the Core_Library's `applyFold`. The player cuts only this.
- **Target_Pattern**: The cut region the Customer wants. It is authored as an SVG path in Folded_Sheet coordinates and unfolded by the Core_Library.
- **Player_Cut**: Everything removed from the unfolded sheet by the player's strokes, including pieces that fell out.
- **Match_Score**: The area of the intersection of Player_Cut and the unfolded Target_Pattern divided by the area of their union, as a percentage.
- **Pass_Score**: 40% on Night 1, 45% on Night 2, and 50% on Night 3. The first Order of Night 1 uses 35%.
- **Candle_Column**: The column of 5 candles on the right side of the Order screen that shows the remaining time.
- **Stage_Data**: The data file that lists Nights, Orders, sheets, Fold_Types, Target_Pattern files, Customers, candle times, and dialogue.
- **Asset_Manifest**: The list of asset files the Game loads, with the fallback for each.
- **Progress**: The unlocked Nights, served Orders, and the Player_Ghost skin, saved in the browser's local storage.

## Requirements

### Requirement 1: Title screen

**User Story:** As a player, I want a title screen, so that I know what game I opened and where to start.

#### Acceptance Criteria

1. WHEN the Game loads, THE Game SHALL show the Title screen with the title, a floating ghost, an ENTER button, and a Ghost_Wall button.
2. WHEN the player presses ENTER and no Player_Ghost is saved, THE Game SHALL open the Draw yourself screen.
3. WHEN the player presses ENTER and a Player_Ghost is saved, THE Game SHALL open the Night map.

### Requirement 2: Draw yourself

**User Story:** As a player, I want to paint my own ghost, so that the game has a character that is mine.

#### Acceptance Criteria

1. THE Draw yourself screen SHALL show the Ghost_Silhouette, a brush, an eraser, Undo, six color swatches, and a SUMMON button.
2. WHILE the player paints, THE Game SHALL fill whole pixels of a 64 × 64 grid, keep paint inside the Ghost_Silhouette, and draw `face-neutral` on top of the paint.
3. WHEN the player presses SUMMON, THE Game SHALL save the painted Ghost_Skin to Progress and play the Summon jumpscare.
4. WHEN the Summon jumpscare ends, THE Game SHALL show the Player_Ghost floating in and then open the Night map.
5. WHEN the player presses SUMMON without painting, THE Game SHALL save the unpainted silhouette as the Ghost_Skin.

### Requirement 3: Summon jumpscare

**User Story:** As a player, I want a scare when I summon my ghost, so that the game sets its tone in the first minute.

#### Acceptance Criteria

1. WHEN the Summon jumpscare plays, THE Game SHALL show the Ghost_Silhouette with no skin and `face-scare` scaled to fill the screen, with a flash and the scream sound.
2. THE Summon jumpscare SHALL last no longer than 2 seconds.

### Requirement 4: Night map

**User Story:** As a player, I want to see the nights and my progress, so that I know what is next.

#### Acceptance Criteria

1. THE Night map SHALL show Nights 1 to 3 on a path, the Player_Ghost, the number of served Orders out of all Orders, and a Ghost_Wall button.
2. THE Game SHALL unlock Night 1 at the start and unlock each later Night when the previous Night is cleared.
3. WHEN the player selects a locked Night, THE Game SHALL not start it.
4. WHEN the player selects an unlocked Night, THE Game SHALL start that Night's first unserved Order, or its first Order if all are served.

### Requirement 5: Pre-folded sheet and Fold intro

**User Story:** As a player, I want to see how the paper is folded without folding it myself, so that I learn the craft and spend my time cutting.

#### Acceptance Criteria

1. WHEN an Order starts, THE Game SHALL build the Folded_Sheet by applying the Order's Fold_Type fold lines to the flat sheet with the Core_Library's `applyFold`.
2. WHEN an Order uses a Fold_Type the player has not seen, THE Game SHALL play the Fold intro before the candles start.
3. WHILE the Fold intro plays, THE Game SHALL animate the flat sheet folding along each fold line in order and show the Guide's bubble with the fold name and the Night's tradition note.
4. THE Game SHALL not offer any control that folds or unfolds the sheet.

### Requirement 6: Order screen layout

**User Story:** As a player, I want a clear screen with few controls, so that I can focus on cutting against the clock.

#### Acceptance Criteria

1. THE Order screen SHALL show the Order_Card at the top, the Tool_Rail on the left, the Folded_Sheet in the center, the Serve button below the Folded_Sheet, and the Candle_Column on the right at full screen height.
2. THE Order_Card SHALL show the Customer, the Target_Pattern unfolded, and the Night number with the Order number out of 3.
3. WHEN an Order starts, THE Game SHALL show the Customer's request line in a speech bubble and hide it after 3 seconds. WHILE a tutorial bubble shows, THE Game SHALL hide the request bubble and start its 3 seconds after the tutorial ends.
4. THE Order screen SHALL follow the visual style in the Screens section.

### Requirement 7: Cutting

**User Story:** As a player, I want to cut through the folded paper, so that my cuts repeat across every layer like real fold-and-cut.

#### Acceptance Criteria

1. WHEN the player draws a stroke with Blade, THE Game SHALL cut the stroke through every layer of the Folded_Sheet using the Core_Library.
2. WHEN the player closes a loop with Gouge, THE Game SHALL remove the enclosed area through every layer using the Core_Library.
3. THE Game SHALL take blade and gouge widths from the `paper` entry of `PRESETS` in the Core_Library.
4. WHEN a cut leaves a piece that no longer reaches the sheet edge, THE Game SHALL remove that piece, as the Core_Library's `dropLoosePieces` returns it.
5. WHEN the player presses Undo, THE Game SHALL remove the most recent cut in the current Order.
6. WHILE the player holds Peek, THE Game SHALL show the unfolded sheet with the Player_Cut, and WHEN the player releases Peek, THE Game SHALL show the Folded_Sheet again.
7. THE Game SHALL accept mouse, pen, and touch input.

### Requirement 8: Candle timer

**User Story:** As a player, I want candles to show my time, so that the pressure is part of the scene instead of a number.

#### Acceptance Criteria

1. WHEN an Order's cutting starts, THE Game SHALL light all 5 candles in the Candle_Column.
2. WHILE an Order is in progress, THE Game SHALL burn the candles one at a time from top to bottom, each for one fifth of the Order's candle time.
3. WHILE a candle burns, THE Game SHALL draw `candle-unlit` clipped shorter from the top in proportion to its remaining time, and draw the animated `flame` at the top of the remaining wax.
4. WHEN a candle burns out, THE Game SHALL leave its holder and a stub without a flame, and play the candle snuff sound.
5. WHILE the Fold intro or the tutorial bubbles are showing, THE Game SHALL pause the candles.
6. WHEN the last candle burns out before the player presses Serve, THE Game SHALL play the Timeout jumpscare.

### Requirement 9: Serving and scoring

**User Story:** As a player, I want my cut judged against the order, so that I know how close I got.

#### Acceptance Criteria

1. WHEN the player presses Serve, THE Game SHALL stop the candles and compute the Match_Score between the Player_Cut and the unfolded Target_Pattern.
2. THE Core_Library SHALL provide the Match_Score computation as a pure function, and THE Game SHALL call it instead of computing areas itself.
3. WHEN the Match_Score is at or above the Pass_Score, THE Game SHALL show the Order served screen with the unfolded cut, the satisfied Customer, and the Match_Score, and mark the Order served in Progress.
4. WHEN the Match_Score is below the Pass_Score, THE Game SHALL show the Not quite screen with the unfolded cut, the angry Customer, the Match_Score, and a RETRY button.
5. WHEN the player presses RETRY, THE Game SHALL restart the same Order with a fresh Folded_Sheet and full candles.
6. WHEN the player presses NEXT, THE Game SHALL start the Night's next Order, or show Night cleared after the third Order.

### Requirement 10: Timeout jumpscare

**User Story:** As a player, I want running out of time to scare me, so that the timer feels like a threat.

#### Acceptance Criteria

1. WHEN the Timeout jumpscare plays, THE Game SHALL black out the screen, show the Customer with its own Ghost_Skin and `face-scare` growing from its normal size to fill the screen, and play the scream sound.
2. WHEN the Timeout jumpscare ends, THE Game SHALL show the "THE CANDLES DIED" banner and a RETRY button.
3. WHEN the player presses RETRY, THE Game SHALL restart the same Order with a fresh Folded_Sheet and full candles.

### Requirement 11: Night cleared

**User Story:** As a player, I want a reward when I finish a night, so that I want to play the next one.

#### Acceptance Criteria

1. WHEN the player serves the third Order of a Night, THE Game SHALL show the Night cleared banner and the Night's three Customers drifting upward.
2. WHEN the Night cleared screen closes, THE Game SHALL unlock the next Night in Progress and open the Night map.

### Requirement 12: Tutorial

**User Story:** As a new player, I want the Guide to show me how to play, so that I learn while playing the first order.

#### Acceptance Criteria

1. WHEN the player starts Night 1 Order 1 for the first time, THE Game SHALL show the Guide's tutorial bubbles in this order: the target, the folded sheet, Blade, Gouge, Peek, the candles, and Serve.
2. WHILE a tutorial bubble shows, THE Game SHALL highlight the element it describes.
3. WHEN the player taps a tutorial bubble, THE Game SHALL show the next bubble, and after the last bubble, THE Game SHALL start the candles.
4. THE Guide SHALL speak in a mischievous voice, including at least one false hint that the next bubble corrects.

### Requirement 13: Ghost wall

**User Story:** As a player, I want to see my ghost among other ghosts, so that my drawing feels like part of the world.

#### Acceptance Criteria

1. THE Ghost_Wall SHALL show the Player_Ghost and every Guest_Ghost drifting across the full screen with a bobbing motion.
2. THE Ghost_Wall SHALL mark the Player_Ghost with a "YOU" tag.
3. THE Ghost_Wall SHALL keep every ghost inside the screen bounds.
4. WHEN no Player_Ghost is saved, THE Ghost_Wall SHALL show only the Guest_Ghosts.
5. WHEN the player presses BACK, THE Game SHALL return to the screen that opened the Ghost_Wall.
6. THE Game SHALL generate each Guest_Ghost skin on a 64 × 64 canvas from that guest's fixed seed, so the same guest looks the same on every visit.

### Requirement 14: Stage data and target patterns

**User Story:** As the author, I want nights and orders defined as data, so that I can tune and add orders without changing game code.

#### Acceptance Criteria

1. THE Game SHALL read Nights, Orders, sheets, Fold_Types, Target_Pattern files, Customers, candle times, and dialogue from the Stage_Data.
2. THE Game SHALL parse each Target_Pattern SVG path with the Core_Library's `parseSvgPath`.
3. THE Game SHALL unfold each Target_Pattern with the Core_Library's `cutRegionThroughFold` and apply `dropLoosePieces`, so the target follows the same fall-out rule as the Player_Cut.
4. FOR ALL Target_Patterns in the Stage_Data, a test SHALL check that cutting exactly the Target_Pattern on the Folded_Sheet gives a Match_Score of at least 99%.

### Requirement 15: Assets and fallbacks

**User Story:** As the author, I want to replace art and sound files without breaking the game, so that I can add AI-generated assets as they are ready.

#### Acceptance Criteria

1. THE Game SHALL load every image and sound listed in the Asset_Manifest from `my_apps/paper-ghost-shop/assets`.
2. WHEN an asset file is missing or fails to load, THE Game SHALL use that asset's fallback and keep running.
3. THE Game SHALL start audio only after the player's first click or tap.

### Requirement 16: Progress

**User Story:** As a player, I want my ghost and progress kept, so that I can close the tab and continue later.

#### Acceptance Criteria

1. THE Game SHALL save Progress to local storage after the Player_Ghost is summoned, after each served Order, and after each cleared Night.
2. WHEN the Game loads with saved Progress, THE Game SHALL restore the Player_Ghost, unlocked Nights, and served Orders.
3. WHEN saved Progress cannot be parsed, THE Game SHALL start fresh.

### Requirement 17: Architecture

**User Story:** As the author, I want the game to follow the kit's boundaries, so that geometry stays tested in one place.

#### Acceptance Criteria

1. THE Game SHALL import Core_Library code only from `kiro_papercut_kit/core`, not from its `src` files.
2. THE Game SHALL keep all geometry, including folding, cutting, fall-out, and Match_Score, in the Core_Library.
3. THE Game SHALL use Vite and vanilla TypeScript, and build to a static site.

### Requirement 18: Ghost rendering

**User Story:** As a player, I want every ghost to look like the same creature in a different skin, so that my drawing looks like it belongs in the game.

#### Acceptance Criteria

1. THE Game SHALL draw every ghost with the steps in the Ghost rendering section: Ghost_Silhouette, then the clipped Ghost_Skin in multiply mode, then the Face at the Face_Anchor.
2. THE Game SHALL scale the Ghost_Silhouette, Ghost_Skins, and Faces with nearest-neighbor sampling.
3. THE Game SHALL not draw any Ghost_Skin pixel outside the Ghost_Silhouette's opaque pixels.
4. THE Game SHALL draw the three Customers of a Night from the Night's skin with a different hue shift for each Order.
5. WHEN a Ghost_Skin fails to load, THE Game SHALL draw that ghost with no skin, as the white Ghost_Silhouette.

## Assets

All asset files live in `my_apps/paper-ghost-shop/assets`. Every asset has a fallback so the Game runs before the art is ready.

### Supplied images

The author supplied these files in `assets-for-new/`. They were copied into the Game's asset folder with the changes listed. Sizes below are the originals.

Results of the changes:

- `ghost-silhouette`, `face-neutral`, `face-happy`, and `face-angry` were drawn with 8-pixel blocks. They were point-sampled at 1/8 to 234 × 235, 59 × 23, 84 × 23, and 56 × 27, so one image pixel is one art pixel.
- `face-scare` was drawn with 4-pixel blocks and was sampled at 1/4 to 119 × 61. Its art pixels are half the size of the other faces' pixels when drawn at the same scale.
- `ui-panel`, `ui-button`, and `ui-ribbon` were trimmed to 722 × 722, 842 × 364, and 926 × 260.
- The changed files are saved as lossless WebP.

| File | Size (px) | Use | Change before use | Fallback |
| --- | --- | --- | --- | --- |
| `ghost-silhouette.webp` | 1873 × 1882 | Every ghost | Scale down to its real pixel grid with nearest-neighbor. The current file is about 10 times its pixel size and 2 MB. | A drawn white rounded body with a dark outline |
| `face-neutral.webp` | 472 × 185 | See the Faces table | None | Two drawn dark ovals |
| `face-happy.webp` | 670 × 185 | See the Faces table | None | `face-neutral` |
| `face-angry.webp` | 450 × 218 | See the Faces table | None | `face-neutral` |
| `kiro-jumpscare.webp` | 474 × 242 | Both jumpscares | Rename to `face-scare.webp` | `face-angry` |
| `bg-shop.webp` | 1344 × 756 | Draw yourself, Fold intro, Order, and result screens | None | Flat purple-black |
| `bg-night.webp` | 1344 × 756 | Title, Night map, Night cleared, Ghost_Wall | None | Flat purple-black |
| `candle-unlit.webp` | 222 × 389 | Each candle in the Candle_Column | None | Drawn cream rectangle |
| `flame.webp` | 224 × 96 | Strip of 4 frames, 56 × 96 each, drawn on burning candles | None | Drawn orange teardrop |
| `candle-full-lit.webp` | 222 × 389 | Reference for where the flame sits on the wick | Not loaded by the Game | None |
| `paper.webp` | 256 × 256 | Grain under the sheet's tint color | None | Flat tint color with no grain |
| `ui-panel.webp` | 1024 × 1024 | Order_Card, Night nodes, result cards | Crop the transparent margin | Drawn cream rectangle with a gold border |
| `ui-button.webp` | 1024 × 1024 | Every button | Crop the transparent margin | Drawn cream rectangle with a dark border |
| `ui-ribbon.webp` | 1024 × 1024 | Title banners | Crop the transparent margin | Drawn purple rectangle |
| `ui-bubble.webp` | 740 × 415 | Speech bubbles | None | Drawn cream rounded rectangle |
| `icon-blade`, `icon-gouge`, `icon-undo`, `icon-peek`, `icon-serve`, `icon-brush`, `icon-eraser`, `icon-lock` (`.webp`) | About 128 × 128 | Tool_Rail, Draw yourself tools, locked Night nodes | None | Text label |

Panels, buttons, and ribbons are drawn as 9-slice images, so the corners keep their size and the middle stretches. The slice borders are measured from the cropped files.

### Skins drawn for the Game

These are 64 × 64 PNGs, the same format the player paints. The spec author writes them as pixel data and generates the PNGs with a script kept in the repo.

| File | Look | Fallback |
| --- | --- | --- |
| `skin-night-1.png` | Sugar-skull pattern for Día de Muertos | No skin |
| `skin-night-2.png` | Pumpkin orange with a green vine | No skin |
| `skin-night-3.png` | Barn red with a folk tulip | No skin |

### Guest_Ghost skins generated in code

Guest_Ghost skins are not files. When the Ghost_Wall opens, the Game paints each one on a 64 × 64 canvas, in the same format a player paints, so guests look like other players drew them. Each guest uses one of these pattern styles with its own random colors and placement:

| Style | Look |
| --- | --- |
| Polka dots | Round dots of one or two colors at random spots |
| Stripes | Horizontal or diagonal stripes, with a stray scribble on top |
| Doodle | A painted mustache and bow tie on a plain color |
| Rainbow | Uneven color bands, painted messily |

The Ghost_Wall shows 8 Guest_Ghosts, 2 of each style. A fixed random seed per guest keeps each guest's look the same every time the Ghost_Wall opens.

### Hand-authored vectors (SVG)

| File | Count | Notes |
| --- | --- | --- |
| `target-{night}-{order}.svg` | 9 | Cut region in sheet millimetres, drawn inside the Order's folded region. The Fold_Type is set in the Stage_Data. These live in `src/targets/`, not `assets/`, because they are game data with no fallback and the Stage_Data test reads them. |

### Still needed: sound (generated or royalty-free, license recorded in `assets/LICENSES.md`)

| File | Use | Fallback |
| --- | --- | --- |
| `sfx-scream.mp3` | Both jumpscares | Silence |
| `sfx-snuff.mp3` | Each candle burning out | Silence |
| `sfx-cut.mp3` | Blade and Gouge strokes | Silence |
| `sfx-served.mp3` | Order served and Night cleared | Silence |
| `sfx-angry.mp3` | Not quite | Silence |
| `sfx-click.mp3` | Button presses | Silence |
| `music-loop.mp3` | Background loop | Silence |

### Font

`PixelifySans` (`.woff2`) and its `OFL.txt` license file, from Google Fonts. Fallback: the browser's monospace font.

## Open risks

- **Kiro ghost art.** The Game uses the Kiro ghost as its shape and jumpscare. Kiro is the sponsor, but the rules say the video must not include third-party trademarks without permission. Check Kiro's brand guidelines before submitting.
- **Match_Score fairness.** The per-night Pass_Score may feel too strict or too loose for freehand cutting. Tune the Pass_Score and candle times by playtesting each Target_Pattern.
