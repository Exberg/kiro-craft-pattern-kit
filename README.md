<!-- ASSET PLACEHOLDER: replace every file under xmedia/ with your own banner, screenshots, and GIFs. -->

![Kiro Paper Cut Kit Banner](xmedia/Github-Banner.png)

# Kiro Paper Cut Kit

A clean, starter-friendly template for building paper-cutting and carving craft apps with Kiro.

Kiro Paper Cut Kit gives developers a lightweight, flexible foundation for turning **cut strokes, folds, and material limits** into real, cuttable designs.

This code skeleton removes all the complexity of **polygon booleans, offset math, island detection, and bridge generation** and gives you a clear TypeScript **Core_Library** you can plug directly into papercraft apps, stencil tools, and cutting-machine exporters.

Want to build a **papel picado app where one cut repeats through a folded stack**? Make a **pumpkin stencil that glows where you carve**? Or design a **bat garland that exports as a single connected piece** for a cutting machine? Speed up development and build creative apps with the Kiro Paper Cut Kit.

The Starter_Kit is the product: the Engine, the `.kiro/` folder, the setup scripts, and this README. The two Demo_Apps in `my_apps/` (`papel-picado` and `stencil-forge`) are examples. You can delete both and the Engine still builds and tests.

---

## Featured Applications Built With Kiro Paper Cut Kit

### 1. Papel Picado Studio (Fold, Cut, Unfold) 🎃

<table>
<tr>
<td align="center">

<!-- ASSET PLACEHOLDER: app screenshot and demo GIF -->
<img src="xmedia/Papel-Picado-App.png" height="200" style="margin-right:8px;" />
<img src="xmedia/Papel-Picado-Demo.gif" height="200" />

</td>
</tr>

<tr>
<td>

<strong>A fold-and-cut tissue paper studio</strong> where you fold the sheet around a fixed fold line, cut through the whole stack, and unfold to reveal a symmetric design.<br><br>

Gouge a closed lasso, slice with the blade, fold and unfold, undo and redo, then export a Cutting_SVG. Live preview shows islands in red and ghost bridges before you commit a cut.<br><br>

**Run the App →** [**Test the Featured Applications**](#2-test-the-featured-applications)<br><br>
</td>
</tr>
</table>

---

### 2. Stencil Forge (Pumpkin Carving) 🔪

<table>
<tr>
<td align="center" style="white-space:nowrap;">

<!-- ASSET PLACEHOLDER: app screenshot and demo GIFs -->
<img src="xmedia/Stencil-Forge-App.png" height="180" style="display:inline-block;margin-right:8px;" />
<img src="xmedia/Stencil-Forge-Carve.gif" height="180" style="display:inline-block;margin-right:8px;" />
<img src="xmedia/Stencil-Forge-Export.gif" height="180" style="display:inline-block;" />

</td>
</tr>

<tr>
<td>

<strong>A shader-rendered fake-3D pumpkin</strong> that you carve directly on the surface, then export as a flat printable stencil at 1:1 scale.<br><br>

Carve with the gouge or blade on the pumpkin's front face:
<ul>
<li><strong>Gouge</strong> → carve a closed region</li>
<li><strong>Blade</strong> → carve a thin cut</li>
<li><strong>Drag empty space</strong> → rotate the pumpkin 360°</li>
<li><strong>Export</strong> → download the flat stencil SVG or PDF</li>
</ul>

Carved areas glow with a candle flicker from inside, and islands are bridged automatically so the stencil stays one piece.<br><br>

**Try the App →** <a href="#2-test-the-featured-applications">Test the Featured Applications</a>

</td>
</tr>
</table>

# Get Started with Paper Cut Kit

## 1. Clone and Open in Kiro IDE

```bash
git clone https://github.com/Exberg/kiro-papercut-kit.git
cd kiro-papercut-kit

./setup.sh   # macOS / Linux
setup.bat    # Windows
```

Requirements: Node.js 20 or later and pnpm 9 or later.

The setup script checks your tool versions, runs `pnpm install`, and runs the Smoke_Test (`pnpm smoke`), which builds the Engine, runs a sample design through cut, bridge insertion, and validation, and confirms the result has `pieces: 1`. Running it again gives the same result. It ends by printing the command to start each app.

If Node.js or pnpm is missing or too old, the script prints the required version and an install link and exits non-zero.

---

## 2. Test the Featured Applications

After completing the setup above, you can run the 2 apps inside the `my_apps` folder.

### 🎃 Run Papel Picado Studio (Fold, Cut, Unfold)

```bash
pnpm --filter papel-picado dev
```

### 🔪 Run Stencil Forge (Pumpkin Stencil)

```bash
pnpm --filter stencil-forge dev
```

Both apps are built on the same Core_Library: cutting, bridging, validation, and export, plus folding in Papel Picado Studio. To customize the art, replace the files in each app's `assets/` folder (see [Replace the Placeholder_Assets](#replace-the-placeholder_assets)).

---

## 3. Leverage Kiro's Superpowers

This starter kit is designed to work with the Kiro IDE, which automates key parts of building papercraft apps.

### **Skills**
Kiro uses the 4 skills in `.kiro/skills/` to scaffold new apps, add cut tools, repair uncuttable designs, and retune material limits. Ask for a new craft app and the `new-papercut-app` skill scaffolds the Vite + vanilla TypeScript project on the Core_Library — you don't have to set up the workspace or copy geometry code.

### **Hooks**
Kiro uses the hook in `.kiro/hooks/` to validate saved designs automatically. Whenever a file under `my_apps/**` is saved, it runs `validate-app` on that app folder and reports the island count and thin-feature count of each Saved_Design in `designs/`.

### **Steering Docs**
The Steering Docs in `.kiro/steering/` guide Kiro on layer boundaries and material limits. `architecture.md` keeps geometry in the Core_Library and apps thin. `craft-rules.md` lists the Material_Preset limits and must match the `PRESETS` table in core — a sync test enforces this.

### **MCP**
Through MCP in `.kiro/settings/mcp.json`, Kiro connects to the **paper-cut-kit** MCP server, giving it tools to check and repair designs:

- `check_cuttable` — report piece count, island locations, and pass/fail for a Cutting_SVG
- `add_bridges` — insert bridges so a design becomes one connected piece
- `validate` — return the full Validation_Report for a Cutting_SVG or a serialized Operation_Log

The MCP server performs no geometry of its own; it calls Core_Library functions. No API key is needed — it runs locally over stdio.

### **Spec**
Kiro uses a **spec-driven** workflow: you describe what your app should do and how cuts should behave, and Kiro converts that into a full design and task plan. This keeps your architecture clean and ensures the geometry stays in the Core_Library.

---

## 4. Preview the Engine

Before building a new app, check that the Engine works. The Smoke_Test runs a sample design through a ring cut, bridge insertion, and validation in the Core_Library:

```bash
pnpm smoke    # expects "pieces: 1"
```

To run every test suite in the workspace (unit tests and fast-check property tests):

```bash
pnpm test
```

A full list of Core_Library functions can be found [here](#core-library-api). Now, let's build a new Paper Cut Kit app with Kiro by creating a spec!

---

## 5. Start a New Project & Create a Spec

Delete the 2 existing applications in the `my_apps` folder:

```bash
rm -rf my_apps/papel-picado my_apps/stencil-forge
pnpm install
pnpm build
pnpm test
```

`pnpm-workspace.yaml` lists `kiro_papercut_kit/*` and `my_apps/*`, so an empty `my_apps/` is valid. The Engine (`kiro_papercut_kit/core` and `kiro_papercut_kit/mcp`) does not depend on any app.

Next, create a new folder for your app. In the Kiro IDE, create a new spec from the **Specs** panel in the left sidebar using the **+** button, or open the command palette and search for "New Spec." When writing a spec, keep it focused and clear. Describe what the app does, how cuts should behave, and which Material_Preset it uses.

### Example Spec for a Bat Garland App 🦇

```text
Build "Bat Garland", a craft app in my_apps/bat-garland/ for cutting a row of
bats from a folded strip of cardstock (a lantern wrap works the same way: a
band that wraps around a cylinder).

- Use the new-papercut-app skill to scaffold the app.
- Reuse the Core_Library for all geometry: applyFold/unfold for the repeat,
  applyGouge/applyBlade for the bat outlines, detectIslands and addBridges
  for connectivity, validate with the "cardstock" preset, and toCuttingSvg
  for the export. Do not write any new geometry code. If a needed operation
  is missing, stop and ask first.
- The app handles only pointer input, rendering, asset loading, and download.
- Add assets/ with an Asset_Manifest and built-in fallbacks, and designs/ with
  one Saved_Design.
- Run check_cuttable on the exported SVG and fix any islands with add_bridges.
```

After creating your spec, Kiro will use the Skills, Hooks, Steering Docs, and MCP integration to design and build your app. All development occurs inside the `my_apps` folder, and any assets (images, audio) should be placed in your app's `assets` directory.

---

## 6. Run Your App

```bash
pnpm --filter <app-name> dev
```

That's all it takes!

---

## Repository Layout

```
.
├── kiro_papercut_kit/      # the Engine: use it, do not edit it
│   ├── core/               # Core_Library: pure geometry, no DOM or asset code
│   └── mcp/                # MCP_Server: stdio server that calls Core_Library
├── my_apps/                # Demo_Apps and your own apps
│   └── <app>/
│       ├── assets/         # Asset_Folder: images and sounds plus fallbacks
│       └── designs/        # Design_Folder: Saved_Designs (*.oplog.json, *.svg)
├── .kiro/
│   ├── settings/           # mcp.json registers the paper-cut-kit MCP server
│   ├── steering/           # craft-rules.md (material limits), architecture.md (boundaries)
│   ├── skills/             # the four Kiro skills
│   ├── hooks/              # validate-on-save hook for my_apps/**
│   └── specs/              # feature specs, including this kit's own
├── setup.sh / setup.bat    # install and Smoke_Test
├── pnpm-workspace.yaml
└── package.json
```

- `kiro_papercut_kit/core`: small pure functions for shapes, cuts, folds, islands, bridges, presets, validation, and export. Apps import only from this package.
- `kiro_papercut_kit/mcp`: exposes `check_cuttable`, `add_bridges`, and `validate` over stdio. It performs no geometry of its own.
- `my_apps/`: each app is a Vite and vanilla TypeScript project. The `assets/` folder holds its images and sounds. The `designs/` folder holds the Saved_Designs that the hook validates.
- `.kiro/settings`: `mcp.json` registers the `paper-cut-kit` MCP server.
- `.kiro/steering`: `craft-rules.md` lists the Material_Preset limits and `architecture.md` lists the layer boundaries. Both are always in the agent's context.
- `.kiro/skills`: the skills listed below.
- `.kiro/hooks`: a hook that runs `validate-app` on `my_apps/<app>` whenever a file under `my_apps/**` is saved and reports island and thin-feature counts.
- `.kiro/specs`: the specs that drive feature work.

## Kiro Skills

| Skill | Purpose |
| --- | --- |
| `new-papercut-app` | Scaffold a new Vite and vanilla TypeScript craft app in `my_apps/` on the Core_Library. |
| `add-cut-tool` | Add a new carving tool as Core_Library functions with Vitest tests, then call them from app code. |
| `fix-uncuttable-design` | Make a Cutting_SVG cuttable using the MCP `check_cuttable` and `add_bridges` tools, then confirm it passes. |
| `tune-craft-rules` | Change Material_Preset values in core `PRESETS` and update the craft-rules steering doc to match in the same change. |

## Core_Library API

Apps import only from `@paper-cut-kit/core`. The main exports, grouped by job:

| Job | Functions |
| --- | --- |
| Shapes | `parseSvgPath`, `parsePolygon` |
| Cutting | `applyGouge`, `applyBlade` |
| Folding | `applyFold`, `unfold`, `cutRegionThroughFold`, `initialFoldState`, `reflectAcross` |
| Strokes | `processStroke`, `closeStroke`, `rdp`, `chaikin`, `pressureToHalfWidths`, `resolveNonZero` |
| Islands & bridges | `detectIslands`, `addBridges`, `shortestSegment` |
| Operation log | `createLog`, `append`, `serialize`, `parse`, `replay`, `applyOperation`, `History` |
| Validation | `PRESETS`, `getPreset`, `validate` |
| Export | `toCuttingSvg`, `toPrintableSvg`, `toPrintablePdf`, `toPreview`, `parseCuttingSvg` |
| Live preview | `computeProvisional` |

## Replace the Placeholder_Assets

Each app loads its assets from its own Asset_Folder, `my_apps/<app>/assets/`. To replace a placeholder, put a file with the exact manifest name in that folder. The manifest is the `MANIFEST` array in the app's `src/assets.ts`.

Supported formats:

- Images: `svg`, `png`, `jpg`, `jpeg`, `webp`
- Sounds: `mp3`, `ogg`, `wav`

Keep the file name, including the extension, as listed below. To use a different name or format, edit the entry in `src/assets.ts`.

`papel-picado` (`my_apps/papel-picado/assets/`):

- `tissue-swatches.svg`
- `banner-string.svg`
- `scene-bg.svg`
- `icon-gouge.svg`
- `icon-blade.svg`
- `icon-fold.svg`
- `icon-unfold.svg`
- `icon-export.svg`
- `icon-undo.svg`
- `icon-redo.svg`

`stencil-forge` (`my_apps/stencil-forge/assets/`):

- `scene-bg.svg`
- `icon-gouge.svg`
- `icon-blade.svg`
- `icon-rotate.svg`
- `icon-export.svg`
- `icon-undo.svg`
- `icon-redo.svg`
- `pumpkin-skin.png`
- `candle-glow.png`

Fallback: if a file is missing, has an unsupported extension, or fails to decode, the loader logs a `console.warn` that names the file and uses the entry's built-in fallback (a solid color or a simple icon). A missing asset never stops the app from starting. A missing sound becomes a silent one-sample buffer.

## Material Presets

The built-in presets in `PRESETS` (all values in millimetres). These match `.kiro/steering/craft-rules.md`; a sync test fails if the two tables differ.

| Preset | Min feature width | Min bridge width | Max sheet (W x H) | Default blade width |
| --- | --- | --- | --- | --- |
| `paper` | 0.8 | 1.0 | 297 x 420 | 0.5 |
| `cardstock` | 1.5 | 2.0 | 305 x 305 | 0.8 |
| `pumpkin` | 6 | 8 | 300 x 250 | 3 |

Do not hard-code these numbers in app or MCP code. Read them from `PRESETS`.

## Geometry_Engine

The Core_Library uses `clipper2-ts`, a TypeScript port of Clipper2. It was chosen because it covers everything the kit needs:

- Booleans: union, difference, intersection, and xor of polygons. These are the cut operations.
- Offsets: inflate and deflate paths with round or miter joins. These give blade width and thin-feature detection.
- PolyTree output: the result keeps outer boundaries and holes as a tree, so the kit can tell holes from islands (pieces disconnected from the sheet).
- Integer_Coordinates: Clipper works on integers, so the Core_Library converts millimetres to integers with `SCALE = 1000` (1 unit = 0.001 mm) and converts back on output.

It is pure TypeScript with no WebAssembly load step, so the same core runs in the browser apps, the Node MCP server, and Vitest with identical behavior. Only the engine adapter touches `clipper2-ts`. The rest of the Core_Library depends on the `GeometryEngine` interface, so a faster backend can be swapped in later without touching callers.

## Useful Commands

```bash
pnpm build    # build every workspace package
pnpm test     # run every test suite
pnpm smoke    # run the Smoke_Test (expects pieces: 1)
```
