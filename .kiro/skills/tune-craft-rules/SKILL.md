---
name: tune-craft-rules
description: Change Material_Preset values in core PRESETS and update the craft-rules steering doc to match in the same change.
---

# Tune craft rules

The Material_Preset limits live in two places that must always match: the `PRESETS` table in `kiro_papercut_kit/core/src/presets.ts` and the table in `.kiro/steering/craft-rules.md`. Change both in the same change.

## Steps

1. Edit the values in `PRESETS` in `kiro_papercut_kit/core/src/presets.ts`: Min_Feature_Width, Min_Bridge_Width, max sheet (W x H), and default blade width, all in mm.
2. Edit the table in `.kiro/steering/craft-rules.md` to the same values and units.
3. Run `pnpm --filter @paper-cut-kit/core test -- --run`. The sync test must pass. It fails if the two tables differ.
4. Do not hard-code the numbers anywhere else. App and MCP code read them from `PRESETS`.
5. Run `pnpm test` from the repo root to confirm nothing else depended on the old values.
