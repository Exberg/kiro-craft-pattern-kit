---
name: fix-uncuttable-design
description: Make a Cutting_SVG cuttable using the MCP check_cuttable and add_bridges tools, then confirm it passes.
---

# Fix an uncuttable design

Use the `paper-cut-kit` MCP_Server tools. Do not edit geometry by hand.

## Steps

1. Load the Cutting_SVG markup (mm units) and choose the Material_Preset: `paper`, `cardstock`, or `pumpkin`.
2. Call `check_cuttable` with `svg` and `preset`. Read the piece count, island locations, and pass/fail.
3. If it passes, stop.
4. If Islands are found, call `add_bridges` with the same `svg` and `preset`. It returns a new SVG and the piece count. Each bridge is at least Min_Bridge_Width wide.
5. If `add_bridges` returns an error listing islands it could not reconnect, move or enlarge those islands in the design so a bridge fits within the sheet, then repeat from step 2.
6. Call `check_cuttable` on the new SVG. Repeat steps 4 to 6 until the result passes with one piece.
7. Optionally call `validate` to check for thin features narrower than Min_Feature_Width, and fix them the same way.
8. Save the passing SVG to the app's `designs/` folder. Report the final piece count and pass result.
