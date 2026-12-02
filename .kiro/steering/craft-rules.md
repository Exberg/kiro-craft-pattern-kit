---
inclusion: always
---

# Craft rules

Material values for the built-in presets. All values are in millimetres (mm). These values must equal the `PRESETS` table in `kiro_papercut_kit/core/src/presets.ts`. A sync test enforces this. When you change one, change the other in the same change.

| Preset | Max sheet (W x H mm) | Default blade width (mm) | Default scrape width (mm) |
| --- | --- | --- | --- |
| paper | 297 x 420 | 0.5 | 2 |
| cardstock | 305 x 305 | 0.8 | 3 |
| pumpkin | 300 x 250 | 3 | 8 |

## Terms

- **Max sheet**: the largest sheet width and height the preset supports.
- **Default blade width**: the width of a cut-through stroke when the user does not set one.
- **Default scrape width**: the width of a scraper (etch) stroke. Scraping removes the surface only, so it never cuts a piece loose.

## How cutting works

- A cut goes all the way through. When cuts fully surround a piece so it no longer reaches the sheet edge, that piece falls out. The middle of a carved letter O falls out, and that is expected.
- To keep a shape that would fall out, scrape its outline instead of cutting it.
- There are no islands, bridges, or design checks. Do not add them back.

## Rules for agents

- Do not hard-code these numbers in app code. Read them from `PRESETS` in `kiro_papercut_kit/core`.
