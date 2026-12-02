---
inclusion: always
---

# Craft rules

Material limits for the built-in presets. All values are in millimetres (mm). These values must equal the `PRESETS` table in `kiro_papercut_kit/core/src/presets.ts`. A sync test enforces this. When you change one, change the other in the same change.

| Preset | Min_Feature_Width (mm) | Min_Bridge_Width (mm) | Max sheet (W x H mm) | Default blade width (mm) |
| --- | --- | --- | --- | --- |
| paper | 0.8 | 1.0 | 297 x 420 | 0.5 |
| cardstock | 1.5 | 2.0 | 305 x 305 | 0.8 |
| pumpkin | 6 | 8 | 300 x 250 | 3 |

## Terms

- **Min_Feature_Width**: the narrowest part of a design that can survive cutting. Anything thinner is a thin feature.
- **Min_Bridge_Width**: the narrowest connecting strip a bridge may have when it joins an island to the rest of the sheet.
- **Max sheet**: the largest sheet width and height the preset supports.
- **Default blade width**: the cut width used when the user does not set one.

## Rules for agents

- Do not hard-code these numbers in app or MCP code. Read them from `PRESETS` in `kiro_papercut_kit/core`.
- Every design must be a single connected piece after cutting. Use bridges to join islands, and keep each bridge at least Min_Bridge_Width wide.
