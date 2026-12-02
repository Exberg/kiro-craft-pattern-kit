---
inclusion: always
---

# Architecture

## Folder layout

```
.
├── kiro_papercut_kit/      # the Engine (use it, do not edit it)
│   ├── core/               # Core_Library: pure geometry
│   └── mcp/                # MCP_Server: stdio MCP server wrapping core
├── my_apps/                # Demo_Apps and developer apps (Vite + vanilla TypeScript)
│   └── <app>/
│       ├── assets/         # Asset_Folder (assets plus Asset_Manifest and fallbacks)
│       └── designs/        # Design_Folder (Saved_Designs: *.oplog.json, *.svg)
├── .kiro/                  # steering, hooks, skills, settings/mcp.json, specs
├── setup.sh
└── setup.bat
```

## Boundaries

- Apps in `my_apps/` import Engine code only from `kiro_papercut_kit/core`. Do not import from `kiro_papercut_kit/core/src/...` internals or from `kiro_papercut_kit/mcp`.
- The Core_Library stays free of DOM, UI-framework, and asset-loading code. It must not use browser APIs, `document`, `window`, canvas, `fetch` for assets, or any UI library.
- Asset loading belongs in app code. Each app loads its own assets from its Asset_Folder and applies fallbacks when a file is missing.
- All geometry lives in the Core_Library as small pure functions. Apps handle platform concerns only: pointer input, rendering, canvas rasterization, theming, asset loading, and download.
- The MCP_Server performs no geometry of its own. It calls Core_Library functions.
- Dependencies point one way: apps and `mcp` depend on `core`. `core` depends on nothing except its geometry engine adapter.
