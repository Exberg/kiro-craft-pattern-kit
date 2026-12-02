> **Superseded in part.** Islands, bridges, Ghost_Bridges, the Validation_Report, Min_Feature_Width, Min_Bridge_Width, the MCP_Server, and the Validate_Hook have been removed from the kit. Pieces your cuts fully surround now fall out, and a scrape (`etch`) tool replaces bridges. `.kiro/steering/craft-rules.md` describes the current behavior. Ignore requirements and tasks below that mention the removed features.

# Requirements Document

## Introduction

Paper Cut Kit is a Kiroween 2026 Skeleton Crew submission. The Project has two parts:

1. **The Starter_Kit** (the product). A developer clones the repository and gets everything needed to build paper-cutting craft apps with Kiro:
   - `.kiro/`: Steering_Docs, hooks, Kiro_Skills, and `settings/mcp.json` that registers the MCP_Server.
   - Installation files: `setup.sh` (macOS and Linux) and `setup.bat` (Windows). Each script checks Node.js and pnpm, installs dependencies, runs the Smoke_Test, and prints next steps.
   - `kiro_papercut_kit/`: the Engine folder. Developers use the Engine but do not need to edit it. The Engine contains two separate packages:
     - `kiro_papercut_kit/core`: the Core_Library, a pure TypeScript geometry engine (no DOM, no UI framework) covering shapes, cuts, folds, island detection, bridge generation, validation, stroke cleanup, live cut preview, and export.
     - `kiro_papercut_kit/mcp`: the MCP_Server, a stdio server built on `@modelcontextprotocol/sdk` that exposes cuttability checks, bridge insertion, and validation reports as tools.
   - `README.md`: walks the developer through clone → run setup → try the two Demo_Apps → delete the Demo_Apps and create a new app in `my_apps/` through a Kiro spec.

2. **Two Demo_Apps** in `my_apps/`. They show that the Starter_Kit works for different crafts, and they let the Project author check that the Engine behaves as intended without reading code. They are examples, not the product:
   - `my_apps/stencil-forge` (Pumpkin Stencil Forge): carve a stencil onto a shader-rendered fake-3D pumpkin and export a printable flat stencil.
   - `my_apps/papel-picado` (Papel Picado Studio): fold tissue paper around a fixed fold line, cut through the folded stack, and unfold to reveal a symmetric design.

The repository layout follows Kiro-InteractionKit:

```
kiro_papercut_kit/
  core/        Core_Library (pure geometry engine)
  mcp/         MCP_Server (MCP stdio server)
my_apps/
  stencil-forge/
    assets/
    designs/
  papel-picado/
    assets/
    designs/
.kiro/         steering, hooks, skills, settings/mcp.json, specs
setup.sh
setup.bat
README.md
```

pnpm workspaces list `kiro_papercut_kit/*` and `my_apps/*`. Demo_Apps use vanilla TypeScript with Vite and no UI framework, deploy as static sites (GitHub Pages or Vercel), and use a thin WebGL helper (regl or twgl, not Three.js). Each Demo_App loads user-replaceable art and sound files from its own Asset_Folder and falls back to built-in defaults when a file is missing. For this prototype the Starter_Kit ships original Placeholder_Assets in each Asset_Folder. Each app keeps Saved_Designs in its own Design_Folder, and the Validate_Hook checks them on save. Theming targets Halloween and Día de Muertos.

Out of scope: 3D kirigami and pop-ups, physics simulation, cutting-machine drivers, text input, image tracing, and AI pattern generation inside the Core_Library. Stretch goals (not required for completion): layered multi-depth stencils, multi-page tiling, and MCP pattern generation or repair.

## Glossary

- **Project**: The complete Kiroween 2026 submission repository: the Starter_Kit plus the two Demo_Apps.
- **Starter_Kit**: The reusable part of the Project that a developer clones and keeps: the `.kiro/` folder, the Setup_Scripts, the Engine, the root workspace configuration, and the README.
- **Engine**: The `kiro_papercut_kit/` folder containing the Core_Library and the MCP_Server.
- **Core_Library**: The `kiro_papercut_kit/core` package; pure TypeScript geometry code with no dependency on the DOM, browser APIs, or any UI framework.
- **MCP_Server**: The `kiro_papercut_kit/mcp` package; a Model Context Protocol server built on `@modelcontextprotocol/sdk` that wraps Core_Library functions as tools.
- **Apps_Folder**: The `my_apps/` folder, where Demo_Apps and developer-created apps live.
- **Demo_App**: Either Stencil_Forge or Papel_Picado_Studio.
- **Stencil_Forge**: The `my_apps/stencil-forge` Demo_App (Pumpkin Stencil Forge).
- **Papel_Picado_Studio**: The `my_apps/papel-picado` Demo_App.
- **Asset_Folder**: The `assets/` folder inside a Demo_App folder (`my_apps/<app>/assets/`), holding user-replaceable image and sound files.
- **Asset_Manifest**: The list, kept in each Demo_App's source, of asset file names the Demo_App looks for in its Asset_Folder, with the built-in fallback used for each.
- **Asset_Loader**: The Demo_App component that loads files named in the Asset_Manifest from the Asset_Folder and applies fallbacks.
- **Placeholder_Asset**: An original, simple SVG or PNG file created for this prototype and shipped in an Asset_Folder, intended to be replaced by the developer's own art.
- **Setup_Script**: Either `setup.sh` (macOS and Linux) or `setup.bat` (Windows) at the repository root.
- **Smoke_Test**: A short check run by the Setup_Scripts that builds the Engine, runs a sample Design through cut, Bridge insertion, and validation in the Core_Library, and confirms the result has a piece count of 1.
- **Steering_Docs**: Markdown files under `.kiro/steering/` that guide Kiro agents working in the Project.
- **Design_Folder**: The `designs/` folder inside an app folder (`my_apps/<app>/designs/`), holding Saved_Designs.
- **Saved_Design**: A serialized Operation_Log file (`*.oplog.json`) or a Cutting_SVG file (`*.svg`) stored in a Design_Folder.
- **Validate_Command**: The `validate-app` script of the MCP_Server package; it validates every Saved_Design in one app folder.
- **Validate_Hook**: A Kiro hook under `.kiro/hooks/` that runs the Validate_Command on the app folder of a file saved under `my_apps/**`.
- **MCP_Config**: The file `.kiro/settings/mcp.json` that registers the MCP_Server for Kiro.
- **Kiro_Skill**: An agent-loadable instruction file at `.kiro/skills/<skill-name>/SKILL.md` with `name` and `description` frontmatter.
- **Sheet**: The rectangular base material of a Design, defined in sheet coordinates with a width and height in millimetres.
- **Design**: The current geometric state of a Sheet after replaying an Operation_Log; represented as polygons with holes.
- **Operation**: A single serializable edit record (for example a gouge cut, blade cut, fold, unfold, or Bridge insertion) with all parameters needed for deterministic replay.
- **Operation_Log**: An ordered JSON list of Operations, together with the Sheet definition and Material_Preset identifier, from which the Design is rebuilt.
- **Commit_Group**: The set of Operations committed together by one user action (for example a cut and the Bridges inserted for the cut), undone and redone as a single step.
- **Replayer**: The Core_Library component that rebuilds a Design from an Operation_Log.
- **Integer_Coordinates**: Fixed-point integer coordinates used for boolean and offset operations, obtained by scaling sheet coordinates by a documented scale factor.
- **Geometry_Engine**: The polygon boolean and offset backend used by the Core_Library (candidate: a JS/WASM port of Clipper2 supporting booleans, offsets, PolyTree output, and Integer_Coordinates).
- **Shape_Parser**: The Core_Library component that converts SVG path data and polygon point lists into Core_Library polygons.
- **Cutter**: The Core_Library component that subtracts cut regions from a Design, including blade width offsets.
- **Folder**: The Core_Library component that manages fold lines, mirror transforms, and Layers.
- **Fold_Transform**: An affine reflection across a fold line expressed in sheet coordinates.
- **Layer**: One sheet-thickness of a folded stack, defined by a composed transform from the unfolded Sheet to the folded view and a covered region in folded-view coordinates.
- **Island**: A connected solid piece of the Design that is not connected to the largest solid piece (the main piece) and would fall out when cut.
- **Island_Detector**: The Core_Library component that identifies Islands in a Design.
- **Bridge**: A solid strip of material added to the Design to reconnect an Island to the main piece.
- **Bridge_Builder**: The Core_Library component that computes and inserts Bridges.
- **Validator**: The Core_Library component that checks a Design against a Material_Preset and returns a Validation_Report.
- **Validation_Report**: A structured result listing the piece count, Island locations, thin features, narrow Bridges, and sheet-size violations, each with a location and measured value.
- **Material_Preset**: A named set of craft limits (minimum feature width, minimum bridge width, maximum sheet size, default blade width); the built-in presets are `paper`, `cardstock`, and `pumpkin`.
- **Min_Feature_Width**: The smallest allowed width of any solid region in the Design, in millimetres, taken from the active Material_Preset.
- **Min_Bridge_Width**: The smallest allowed width of any Bridge, in millimetres, taken from the active Material_Preset.
- **Exporter**: The Core_Library component that serializes a Design to output formats.
- **Cutting_SVG**: An SVG file containing only cut paths in millimetre units, suitable for import into cutting-machine software. The root `width` and `height` attributes give the Sheet size in millimetres, and each `<path>` element is one cut boundary.
- **Printable_Stencil**: An SVG or PDF document at 1:1 scale showing solid regions and cut regions for manual cutting.
- **Gouge_Tool**: An input tool where the user draws a closed lasso stroke whose enclosed region is removed from the Design.
- **Blade_Tool**: An input tool where the user draws an open stroke that becomes a thin cut of a set width.
- **Stroke_Processor**: The Core_Library component that converts raw stroke samples in sheet coordinates into a cleaned polyline or polygon by applying Ramer–Douglas–Peucker simplification followed by Chaikin or Catmull-Rom smoothing.
- **Auto_Close_Distance**: The maximum distance, in CSS pixels on screen, between the last and first sample of a Gouge_Tool stroke for the stroke to be closed automatically.
- **Cut_Previewer**: The Core_Library component that computes a provisional Design, its Islands, and Ghost_Bridges from an in-progress stroke without changing the Operation_Log.
- **Live_Preview**: The in-progress feedback state shown by a Demo_App while a pointer is down during a cut, including Island highlighting and Ghost_Bridges.
- **Ghost_Bridge**: A provisional Bridge computed during Live_Preview that is not yet part of the Design.
- **Pumpkin_Renderer**: The Stencil_Forge fragment shader that draws a fake-3D pumpkin on a single flat quad from an ellipsoid normal model and a Mask_Texture.
- **Stencil_Coordinates**: Two-dimensional coordinates on the flat stencil Sheet mapped from pumpkin longitude and latitude.
- **Carvable_Region**: The area of the pumpkin surface where carving is allowed: longitude within ±60° and latitude within ±50° of the front-face center.
- **Mask_Texture**: The WebGL texture produced by rasterizing the Design onto an offscreen canvas and used by the Pumpkin_Renderer.
- **Fold_Line**: The fixed vertical line at the horizontal center of the Papel_Picado_Studio viewport.
- **View_Rotation**: The rotation angle applied to the displayed paper or pumpkin; a view transform only.
- **Snap_Angles**: The rotation snapping increments 15°, 22.5°, and 45°.
- **Unfolded_Preview**: The corner panel in Papel_Picado_Studio that shows the Design in unfolded sheet coordinates.

## Requirements

### Requirement 1: Repository layout and workspaces

**User Story:** As a developer who clones the Starter_Kit, I want a predictable folder layout with the Engine separate from my apps, so that I know where my code goes and what I can leave alone.

#### Acceptance Criteria

1. THE Starter_Kit SHALL place the Core_Library at `kiro_papercut_kit/core` and the MCP_Server at `kiro_papercut_kit/mcp`, as two separate TypeScript packages.
2. THE Project SHALL place Stencil_Forge at `my_apps/stencil-forge` and Papel_Picado_Studio at `my_apps/papel-picado`, each as a separate TypeScript package.
3. THE Starter_Kit SHALL include at the repository root the `.kiro/` folder, `setup.sh`, `setup.bat`, `README.md`, and a pnpm workspace configuration that lists `kiro_papercut_kit/*` and `my_apps/*`.
4. WHEN a new package folder is added under `my_apps/`, THE Starter_Kit SHALL include the new package in the pnpm workspace without edits to the workspace configuration.
5. THE Starter_Kit SHALL provide a root script that builds every workspace package and a root script that runs every workspace test suite in a single non-watch execution.
6. WHEN the Demo_Apps are deleted from `my_apps/`, THE Starter_Kit SHALL build and pass the root test script with only the Engine packages present.

### Requirement 2: Engine boundaries

**User Story:** As a developer building on the Engine, I want the geometry core kept pure and apps kept thin, so that any craft app reuses the same tested code.

#### Acceptance Criteria

1. THE Core_Library SHALL compile with a TypeScript configuration that excludes the `DOM` library types.
2. THE Core_Library SHALL declare zero runtime dependencies on browser APIs or UI frameworks.
3. THE Demo_App SHALL import Engine code only from the `kiro_papercut_kit/core` package.
4. THE Demo_App SHALL perform all geometric computation (booleans, offsets, stroke cleanup, Live_Preview computation, Island detection, Bridge generation, validation, export) by calling Core_Library public functions.
5. THE Demo_App SHALL be built with Vite and vanilla TypeScript, with zero UI framework dependencies.
6. WHEN the build script completes, THE Project SHALL produce for each Demo_App a static output directory deployable to GitHub Pages or Vercel without a server runtime.
7. THE Demo_App SHALL perform asset loading in Demo_App code, and THE Core_Library SHALL contain zero asset loading code.

### Requirement 3: Setup scripts

**User Story:** As a developer who just cloned the Starter_Kit, I want one setup command per platform, so that I reach a working state without reading build instructions.

#### Acceptance Criteria

1. THE Starter_Kit SHALL provide `setup.sh` for macOS and Linux and `setup.bat` for Windows, each performing the same steps in the same order.
2. WHEN a Setup_Script runs, THE Setup_Script SHALL check that Node.js version 20 or later and pnpm version 9 or later are installed.
3. IF Node.js or pnpm is missing or below the required version, THEN THE Setup_Script SHALL print the missing tool, the required version, and an installation link, and exit with a non-zero status.
4. WHEN the tool checks pass, THE Setup_Script SHALL install all workspace dependencies with pnpm.
5. WHEN dependency installation succeeds, THE Setup_Script SHALL run the Smoke_Test.
6. IF dependency installation or the Smoke_Test fails, THEN THE Setup_Script SHALL print the failing step and exit with a non-zero status.
7. WHEN the Smoke_Test passes, THE Setup_Script SHALL print next steps that include the command to start each Demo_App present in `my_apps/` and a pointer to the README section on creating a new app.
8. WHEN a Setup_Script is run a second time on an already set-up repository, THE Setup_Script SHALL complete with the same result as the first run.

### Requirement 4: README

**User Story:** As a developer new to the Starter_Kit, I want a README that walks me from clone to my own app, so that I can start building quickly.

#### Acceptance Criteria

1. THE README SHALL present the getting-started flow in this order: clone the repository, run the Setup_Script for the developer's platform, try the two Demo_Apps, delete the Demo_Apps, and create a new app in `my_apps/` through a Kiro spec.
2. THE README SHALL state that the Starter_Kit is the product and that the Demo_Apps are examples that can be deleted.
3. THE README SHALL describe the repository layout, including the purpose of `kiro_papercut_kit/core`, `kiro_papercut_kit/mcp`, `my_apps/`, the Asset_Folder and Design_Folder inside each app, and each subfolder of `.kiro/`.
4. THE README SHALL list each Kiro_Skill with its name and a one-sentence purpose.
5. THE README SHALL explain how to replace Placeholder_Assets: the Asset_Folder location, the expected file names from each Asset_Manifest, the supported file formats, and the fallback used when a file is missing.
6. THE README SHALL include an example spec prompt for a third craft app (bat garland or lantern wrap) that reuses the Core_Library without new geometry code.
7. THE README SHALL document the evaluated Geometry_Engine choice, including support for booleans, offsets, PolyTree hole and Island output, and Integer_Coordinates.

### Requirement 5: Shape input parsing

**User Story:** As an app developer, I want to load SVG paths and polygons into the Core_Library, so that templates and strokes share one representation.

#### Acceptance Criteria

1. WHEN SVG path data containing move, line, cubic Bézier, quadratic Bézier, arc, and close commands is supplied, THE Shape_Parser SHALL return closed polygons whose vertices lie within 0.05 mm of the source curves.
2. WHEN a list of polygon points in sheet coordinates is supplied, THE Shape_Parser SHALL return a closed polygon with the same vertices.
3. IF SVG path data is malformed, THEN THE Shape_Parser SHALL return an error result that identifies the character offset of the first invalid token.
4. THE Shape_Parser SHALL convert sheet coordinates to Integer_Coordinates and back with a round-trip error of at most one Integer_Coordinates unit.

### Requirement 6: Cutting operations

**User Story:** As a crafter, I want my lasso and blade strokes removed from the sheet accurately, so that the result matches what I drew.

#### Acceptance Criteria

1. WHEN a gouge Operation with a closed polygon is applied, THE Cutter SHALL subtract the polygon region from the Design using the Geometry_Engine boolean difference.
2. WHEN a blade Operation with an open polyline and a blade width is applied, THE Cutter SHALL offset the polyline by half the blade width on each side with round end caps and subtract the resulting region from the Design.
3. WHERE a blade Operation specifies per-sample pressure widths, THE Cutter SHALL vary the offset width along the polyline according to the per-sample widths.
4. THE Cutter SHALL clip every cut region to the Sheet bounds before subtraction.
5. IF a cut Operation produces a zero-area cut region, THEN THE Cutter SHALL leave the Design unchanged and return a no-op result.

### Requirement 7: Operation log and deterministic replay

**User Story:** As a crafter, I want undo and small save files, so that I can experiment freely and share designs.

#### Acceptance Criteria

1. THE Core_Library SHALL represent every Design edit as an Operation appended to an Operation_Log.
2. WHEN an Operation_Log is replayed, THE Replayer SHALL produce a Design whose Integer_Coordinates are identical across repeated replays of the same Operation_Log.
3. WHEN an undo is requested, THE Replayer SHALL rebuild the Design from the Operation_Log with the last Commit_Group removed.
4. WHEN a redo is requested after an undo, THE Replayer SHALL restore the most recently undone Commit_Group and rebuild the Design.
5. THE Core_Library SHALL serialize an Operation_Log to JSON and parse the JSON back into an Operation_Log that replays to an identical Design.
6. THE Core_Library SHALL include a schema version number in every serialized Operation_Log.
7. IF a serialized Operation_Log has an unknown schema version or an invalid Operation, THEN THE Core_Library SHALL return an error result that identifies the index of the first invalid Operation.

### Requirement 8: Folding, layers, and unfolding

**User Story:** As a papel picado maker, I want folds tracked as transforms, so that one cut repeats symmetrically across every layer.

#### Acceptance Criteria

1. WHEN a fold Operation with a fold line in sheet coordinates is applied, THE Folder SHALL add a Fold_Transform that reflects the folded half across the fold line.
2. WHILE k fold Operations are active, THE Folder SHALL maintain up to 2^k Layers, each with a composed transform and a covered region.
3. WHEN a cut Operation is applied to a folded stack, THE Folder SHALL map the cut region through the inverse transform of each Layer and clip the mapped region to the Layer's covered region before passing the region to the Cutter.
4. THE Folder SHALL support fold lines at arbitrary angles relative to the Sheet edges.
5. WHEN an unfold Operation is applied, THE Folder SHALL remove the most recent active fold and update the Layers in last-in-first-out order.
6. WHEN all folds are removed by unfold Operations, THE Folder SHALL return a Design in unfolded sheet coordinates that contains every cut mapped through every Layer.
7. THE Folder SHALL drop Layers whose covered region has zero area.

### Requirement 9: Island detection

**User Story:** As a crafter, I want to know which pieces would fall out, so that I don't lose parts of my design.

#### Acceptance Criteria

1. WHEN a Design is analysed, THE Island_Detector SHALL return the main piece and every Island, each as a polygon with holes, using Geometry_Engine PolyTree output.
2. THE Island_Detector SHALL select as the main piece the solid piece with the largest area.
3. WHEN a Design contains exactly one solid piece, THE Island_Detector SHALL return an empty Island list.

### Requirement 10: Bridge generation

**User Story:** As a crafter, I want detached pieces automatically reattached with thin strips, so that the stencil stays in one piece.

#### Acceptance Criteria

1. WHEN Bridge insertion is requested on a Design with Islands, THE Bridge_Builder SHALL add, for each Island, a Bridge along the shortest segment between the Island boundary and the boundary of the connected solid material.
2. THE Bridge_Builder SHALL create every Bridge with a width greater than or equal to the Min_Bridge_Width of the active Material_Preset.
3. WHEN Bridge insertion completes, THE Bridge_Builder SHALL return a Design whose Island_Detector piece count equals 1.
4. WHEN Bridge insertion completes, THE Bridge_Builder SHALL record each inserted Bridge as an Operation in the Operation_Log.
5. IF an Island cannot be reconnected with a Bridge of at least Min_Bridge_Width inside the Sheet bounds, THEN THE Bridge_Builder SHALL return an error result that lists the unreconnectable Island locations.
6. WHEN Bridge insertion is requested on a Design with no Islands, THE Bridge_Builder SHALL return the Design unchanged.

### Requirement 11: Validation and material presets

**User Story:** As a crafter, I want my design checked against the limits of my material, so that the design survives cutting.

#### Acceptance Criteria

1. THE Validator SHALL provide the built-in Material_Presets `paper`, `cardstock`, and `pumpkin`, each defining Min_Feature_Width, Min_Bridge_Width, maximum sheet size, and default blade width in millimetres.
2. WHEN a Design is validated, THE Validator SHALL return a Validation_Report containing the piece count and the location of every Island.
3. WHEN a Design is validated, THE Validator SHALL report every solid region narrower than the Min_Feature_Width, with the region location and measured width.
4. WHEN a Design is validated, THE Validator SHALL report every Bridge narrower than the Min_Bridge_Width, with the Bridge location and measured width.
5. IF the Sheet exceeds the maximum sheet size of the active Material_Preset, THEN THE Validator SHALL report a sheet-size violation with the Sheet dimensions and the limit.
6. WHEN a Design has one piece, no thin features, no narrow Bridges, and no sheet-size violation, THE Validator SHALL mark the Validation_Report as passing.
7. WHERE a custom Material_Preset is supplied, THE Validator SHALL apply the custom limits in place of the built-in limits.

### Requirement 12: Export

**User Story:** As a crafter, I want to export my design for a cutting machine or for printing, so that I can make the design in real life.

#### Acceptance Criteria

1. WHEN Cutting_SVG export is requested, THE Exporter SHALL produce an SVG document with width and height in millimetres and one path per cut boundary.
2. WHEN Printable_Stencil export is requested, THE Exporter SHALL produce an SVG document at 1:1 millimetre scale showing solid regions filled and cut regions unfilled.
3. WHEN Printable_Stencil export is requested in PDF format, THE Exporter SHALL produce a PDF document at 1:1 millimetre scale with the same content as the Printable_Stencil SVG.
4. WHEN preview export is requested, THE Exporter SHALL produce a renderer-neutral polygon list in sheet coordinates for Demo_App rendering.
5. WHEN a Cutting_SVG produced by the Exporter is parsed by the Shape_Parser, THE Shape_Parser SHALL return cut boundaries within 0.05 mm of the exported Design.
6. IF export is requested on a Design whose Validation_Report shows more than one piece, THEN THE Exporter SHALL include a warning in the export result that lists the Island count.

### Requirement 13: Stroke cleanup in the Core_Library

**User Story:** As an app developer, I want stroke cleanup in the Core_Library, so that every app gets the same smooth cuts without copying code.

#### Acceptance Criteria

1. WHEN raw stroke samples in sheet coordinates are supplied, THE Stroke_Processor SHALL apply Ramer–Douglas–Peucker simplification followed by Chaikin or Catmull-Rom smoothing and return a polyline or polygon in sheet coordinates.
2. WHEN a closed-stroke request is supplied with samples whose last point lies within a given closing distance of the first point, THE Stroke_Processor SHALL return a closed polygon.
3. IF a closed-stroke request is supplied with samples whose last point lies farther than the given closing distance from the first point, THEN THE Stroke_Processor SHALL return a not-closed error result.
4. IF a closed stroke self-intersects, THEN THE Stroke_Processor SHALL resolve the polygon with a non-zero fill rule.
5. WHERE per-sample pressure values are supplied, THE Stroke_Processor SHALL return per-sample blade widths in the range of Min_Feature_Width to three times the default blade width of the active Material_Preset.

### Requirement 14: Live cut preview in the Core_Library

**User Story:** As a crafter, I want to see what would fall out before I commit a cut, so that I can adjust my stroke.

#### Acceptance Criteria

1. WHEN an in-progress stroke is supplied, THE Cut_Previewer SHALL return the provisional Design, the provisional Islands, and one Ghost_Bridge per provisional Island, leaving the Operation_Log unchanged.
2. THE Cut_Previewer SHALL return a result within 33 ms for a Design with up to 2,000 vertices.
3. WHEN a preview is committed, THE Cut_Previewer SHALL return the cut Operation and the Bridge Operations as one Commit_Group.

### Requirement 15: Pointer input and live feedback in Demo_Apps

**User Story:** As a crafter on mouse, touch, or pen, I want natural drawing input with live feedback, so that cutting feels like using a knife.

#### Acceptance Criteria

1. THE Demo_App SHALL capture strokes with Pointer Events for mouse, touch, and pen input, recording position and pressure per sample.
2. WHEN a Gouge_Tool stroke ends with the last sample within the Auto_Close_Distance of the first sample on screen, THE Demo_App SHALL submit the stroke to the Stroke_Processor as a closed stroke and commit the resulting gouge Operation.
3. IF a Gouge_Tool stroke ends with the last sample farther than the Auto_Close_Distance from the first sample on screen, THEN THE Demo_App SHALL discard the stroke and display a message that the lasso was not closed.
4. WHEN a Blade_Tool stroke ends, THE Demo_App SHALL commit a blade Operation using the default blade width of the active Material_Preset.
5. WHERE pressure-sensitive blade width is enabled, THE Demo_App SHALL commit blade Operations with per-sample widths from the Stroke_Processor.
6. WHILE a pointer is down with the Gouge_Tool or Blade_Tool active, THE Demo_App SHALL request a Cut_Previewer result at least 30 times per second and render each provisional Island with a red glow and each Ghost_Bridge in a style distinct from committed Bridges.
7. WHEN the pointer is released, THE Demo_App SHALL commit the Commit_Group returned by the Cut_Previewer to the Operation_Log as a single undoable step.
8. WHEN the pointer is cancelled by a pointercancel event, THE Demo_App SHALL discard the Live_Preview and leave the Operation_Log unchanged.

### Requirement 16: Pumpkin rendering (Stencil_Forge)

**User Story:** As a Halloween crafter, I want to see my stencil glowing on a pumpkin, so that I can judge the carving before I cut.

#### Acceptance Criteria

1. THE Pumpkin_Renderer SHALL draw the pumpkin with one fragment shader on a single flat quad using regl or twgl.
2. THE Pumpkin_Renderer SHALL compute per-pixel ellipsoid normals and surface coordinates with longitude equal to atan2(x, z) plus the View_Rotation and latitude equal to asin(y).
3. THE Pumpkin_Renderer SHALL apply rib shading proportional to cos(n · longitude) with a configurable rib count n.
4. WHERE the Mask_Texture marks a pixel as carved, THE Pumpkin_Renderer SHALL render a dark interior lit by a candle glow whose intensity varies over time.
5. THE Pumpkin_Renderer SHALL render a wall-thickness rim at carved edges by sampling the Mask_Texture at an offset coordinate.
6. WHERE back-wall glow is enabled, THE Pumpkin_Renderer SHALL render light on the interior back wall by sampling the Mask_Texture at longitude plus π.
7. WHEN the user drags on empty pumpkin space with no carving tool active, THE Stencil_Forge SHALL rotate the View_Rotation through a full 360° range.
8. THE Stencil_Forge SHALL render at a frame rate of at least 30 frames per second on a 1080p viewport.

### Requirement 17: Carving on the pumpkin (Stencil_Forge)

**User Story:** As a Halloween crafter, I want to carve directly on the pumpkin, so that the design fits the curved surface.

#### Acceptance Criteria

1. WHEN a pointer sample lands on the pumpkin, THE Stencil_Forge SHALL map the screen position to longitude and latitude through the inverse of the Pumpkin_Renderer projection and then to Stencil_Coordinates.
2. IF a pointer sample maps outside the Carvable_Region, THEN THE Stencil_Forge SHALL clamp the sample to the Carvable_Region boundary.
3. THE Stencil_Forge SHALL display the Carvable_Region boundary as a visible outline on the pumpkin.
4. WHEN a cut Operation is committed, THE Stencil_Forge SHALL rasterize the Design onto an offscreen canvas and upload the result as the Mask_Texture before the next rendered frame.
5. THE Stencil_Forge SHALL use the `pumpkin` Material_Preset by default.
6. WHEN the user requests export, THE Stencil_Forge SHALL export a Printable_Stencil of the flat stencil with Bridges inserted and the Validation_Report summary shown.

### Requirement 18: Folding interaction (Papel_Picado_Studio)

**User Story:** As a Día de Muertos crafter, I want to fold tissue paper at any angle, so that I can create radial and mirrored patterns.

#### Acceptance Criteria

1. THE Papel_Picado_Studio SHALL display the Fold_Line as a fixed vertical line at the horizontal center of the viewport.
2. WHEN the user performs a two-finger twist, a Shift+scroll, or a drag on the rotation handle, THE Papel_Picado_Studio SHALL change the View_Rotation of the paper.
3. WHEN a rotation gesture ends, THE Papel_Picado_Studio SHALL snap the View_Rotation to the nearest multiple of the selected Snap_Angle.
4. THE Papel_Picado_Studio SHALL store all Design geometry in sheet coordinates and apply View_Rotation as a view transform only.
5. WHEN a pointer sample is captured, THE Papel_Picado_Studio SHALL convert the screen position to sheet coordinates with the inverse view matrix.
6. WHEN the user presses the Fold button, THE Papel_Picado_Studio SHALL submit a fold Operation along the Fold_Line expressed in sheet coordinates and animate the half flipping over within 600 ms.
7. WHEN the user presses the Fold button on an already folded stack, THE Papel_Picado_Studio SHALL add another fold Operation to the stack.
8. IF a fold Operation would leave a Layer count above 64, THEN THE Papel_Picado_Studio SHALL reject the fold and display the Layer limit.

### Requirement 19: Cutting and unfolding (Papel_Picado_Studio)

**User Story:** As a Día de Muertos crafter, I want to cut the folded stack and see the unfolded result, so that I enjoy the reveal.

#### Acceptance Criteria

1. WHEN a cut Operation is committed on a folded stack, THE Papel_Picado_Studio SHALL apply the cut through every Layer using the Folder.
2. WHILE the paper is folded, THE Papel_Picado_Studio SHALL render the Unfolded_Preview in a corner of the viewport, updated after each committed Operation.
3. WHEN the user presses the Unfold button, THE Papel_Picado_Studio SHALL submit unfold Operations, animate the folds reversing in last-in-first-out order, and display the full unfolded Design.
4. THE Papel_Picado_Studio SHALL use the `paper` Material_Preset by default.
5. WHEN the user requests export, THE Papel_Picado_Studio SHALL export a Cutting_SVG of the unfolded Design with Bridges inserted.

### Requirement 20: User-supplied app assets

**User Story:** As a developer making the app my own, I want to drop my own textures, backgrounds, icons, and sounds into a folder, so that I can restyle an app without editing code.

#### Acceptance Criteria

1. THE Demo_App SHALL keep an Asset_Folder at `my_apps/<app>/assets/` and an Asset_Manifest that lists every expected asset file name and the fallback for each name.
2. WHEN a Demo_App starts, THE Asset_Loader SHALL load every file named in the Asset_Manifest that is present in the Asset_Folder.
3. THE Asset_Loader SHALL accept SVG, PNG, JPEG, and WebP files for images and MP3, OGG, and WAV files for sounds.
4. IF a file named in the Asset_Manifest is missing or fails to load, THEN THE Asset_Loader SHALL apply the built-in fallback for that name, log a console warning naming the file, and continue starting the Demo_App.
5. WHEN a developer replaces an asset file with a file of the same name and rebuilds, THE Demo_App SHALL display or play the replacement file with zero source code changes.
6. WHEN the build script completes, THE Project SHALL include every Asset_Folder file in the corresponding Demo_App static output directory.
7. THE Stencil_Forge Asset_Folder SHALL contain Placeholder_Assets for the pumpkin skin texture, the scene background, the candle glow, and the tool and action UI icons.
8. THE Papel_Picado_Studio Asset_Folder SHALL contain Placeholder_Assets for the tissue paper color swatches, the papel picado banner string, the scene background, and the tool and action UI icons.
9. THE Project SHALL create every Placeholder_Asset as original art in SVG or PNG format.

### Requirement 21: MCP server tools

**User Story:** As a Kiro user, I want MCP tools for checking and fixing designs, so that agents can verify cuttability without running an app.

#### Acceptance Criteria

1. THE MCP_Server SHALL expose a `check_cuttable` tool that accepts Cutting_SVG markup and a Material_Preset name and returns the piece count, Island locations, and pass or fail status.
2. THE MCP_Server SHALL expose an `add_bridges` tool that accepts Cutting_SVG markup and a Material_Preset name and returns Cutting_SVG markup with Bridges inserted and the resulting piece count.
3. THE MCP_Server SHALL expose a `validate` tool that accepts Cutting_SVG markup or a serialized Operation_Log and a Material_Preset name and returns the full Validation_Report as structured JSON and a human-readable text summary.
4. THE MCP_Server SHALL compute all tool results by calling Core_Library functions.
5. IF a tool receives malformed SVG markup, an invalid Operation_Log, or an unknown Material_Preset name, THEN THE MCP_Server SHALL return an MCP tool error with a message naming the invalid input.
6. THE MCP_Server SHALL run over the stdio transport of `@modelcontextprotocol/sdk`.
7. THE MCP_Config SHALL register the MCP_Server with a command that starts the MCP_Server from the repository root after the Setup_Script completes.
8. WHERE the pattern generation stretch goal is implemented, THE MCP_Server SHALL expose a pattern generation tool whose output passes the `check_cuttable` tool for the requested Material_Preset.

### Requirement 22: Kiro steering, hooks, and saved designs

**User Story:** As a developer extending the Starter_Kit with Kiro, I want steering, a validate-on-save hook, and a fixed place for saved designs, so that agents follow craft rules and the architecture and every saved design is checked automatically.

#### Acceptance Criteria

1. THE Starter_Kit SHALL include a craft-rules Steering_Doc that lists the Min_Feature_Width, Min_Bridge_Width, maximum sheet size, and default blade width for each built-in Material_Preset.
2. THE Starter_Kit SHALL include an architecture Steering_Doc that states the folder layout, that apps in `my_apps/` import Engine code only from `kiro_papercut_kit/core`, that the Core_Library stays free of DOM, UI framework, and asset loading code, and that asset loading belongs in app code.
3. WHEN a file under `my_apps/**` is saved, THE Validate_Hook SHALL run the Validate_Command on the app folder that contains the saved file and report the Island count and thin-feature count of each Saved_Design.
4. THE Demo_App SHALL apply Halloween or Día de Muertos visual theming.
5. WHEN the Validate_Command runs on an app folder, THE Validate_Command SHALL validate every Saved_Design in the app's Design_Folder with the same handler as the MCP_Server `validate` tool, using the Material_Preset named in each Operation_Log and the `paper` Material_Preset for Cutting_SVG files unless a preset option is given, and print the file name, Island count, and thin-feature count for each Saved_Design.
6. IF the app folder has no Design_Folder or the Design_Folder contains no Saved_Designs, THEN THE Validate_Command SHALL print that no saved designs were found and exit with a zero status.
7. IF a Saved_Design is malformed, THEN THE Validate_Command SHALL print the file name and the error message, validate the remaining Saved_Designs, and exit with a non-zero status.
8. WHEN the user requests export, THE Demo_App SHALL offer a download of the current Operation_Log as a `.oplog.json` file that can be saved into the Design_Folder.
9. THE Project SHALL include one sample Saved_Design in the Design_Folder of each Demo_App.

### Requirement 23: Kiro skills

**User Story:** As a developer working with a Kiro agent, I want task-specific skills, so that the agent extends the Starter_Kit the right way for common jobs.

#### Acceptance Criteria

1. THE Starter_Kit SHALL store each Kiro_Skill at `.kiro/skills/<skill-name>/SKILL.md` with `name` and `description` frontmatter, where `name` equals the folder name.
2. THE Starter_Kit SHALL include a `new-papercut-app` Kiro_Skill that instructs the agent to scaffold a new Vite and vanilla TypeScript app in `my_apps/` that imports `kiro_papercut_kit/core`, includes an Asset_Folder with an Asset_Manifest and fallbacks, includes an empty Design_Folder, and builds and runs with the root scripts.
3. THE Starter_Kit SHALL include an `add-cut-tool` Kiro_Skill that instructs the agent to implement a new carving tool as Core_Library functions with Vitest tests and then call the new functions from app code.
4. THE Starter_Kit SHALL include a `tune-craft-rules` Kiro_Skill that instructs the agent to change Material_Preset values in the Core_Library and update the craft-rules Steering_Doc to the same values in the same change.
5. THE Starter_Kit SHALL include a `fix-uncuttable-design` Kiro_Skill that instructs the agent to call the MCP_Server `check_cuttable` tool, call the `add_bridges` tool when Islands are found, and confirm a passing `check_cuttable` result.
6. THE Starter_Kit SHALL limit the shipped Kiro_Skills to the four skills named in this requirement.

### Requirement 24: Testing

**User Story:** As a maintainer, I want unit, property-based, and smoke tests, so that the core invariants hold for any design and setup works on a fresh clone.

#### Acceptance Criteria

1. THE Core_Library SHALL include Vitest unit tests for each module: shapes, cut, fold, islands, bridges, validate, stroke, preview, and export.
2. THE Core_Library SHALL include fast-check property tests asserting that, for generated Designs, Bridge insertion yields a piece count of 1 and every Bridge width is at least the Min_Bridge_Width.
3. THE Core_Library SHALL include fast-check property tests asserting that replaying a generated Operation_Log twice yields identical Designs and that a JSON round trip preserves the replayed Design.
4. THE Core_Library SHALL include fast-check property tests asserting that, for a generated fold sequence and cut, the unfolded Design is symmetric under every Fold_Transform.
5. THE MCP_Server SHALL include tests that call each tool with valid and invalid inputs and check the returned results.
6. THE Starter_Kit SHALL expose the Smoke_Test as a root script that the Setup_Scripts call.
7. THE Demo_App SHALL include a test asserting that the Asset_Loader applies the fallback when a file named in the Asset_Manifest is missing.
