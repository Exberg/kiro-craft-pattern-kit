---
name: new-papercut-app
description: Scaffold a new Vite + vanilla TS craft app in my_apps/ on the Core_Library.
---

# New papercut app

Create a new app in `my_apps/<app-name>/` that builds on `kiro_papercut_kit/core`.

## Rules

- Import Engine code only from `@paper-cut-kit/core`. Never import from `kiro_papercut_kit/core/src/...` or `kiro_papercut_kit/mcp`.
- Keep geometry in the Core_Library. The app handles pointer input, rendering, asset loading, theming, and download only.
- Read preset limits from `PRESETS` in core. Do not hard-code them.

## Steps

1. Create `my_apps/<app-name>/` and a `package.json` modeled on `my_apps/papel-picado/package.json`: `"type": "module"`, scripts `dev` (`vite`), `build` (`vite build`), `test` (`vitest`), and the dependency `"@paper-cut-kit/core": "workspace:*"`. The root `pnpm-workspace.yaml` already includes `my_apps/*`.
2. Add `tsconfig.json`, `vite.config.ts`, and `index.html` (copy from `my_apps/papel-picado/`).
3. Create `src/main.ts` as the entry point. Wire Pointer Events (mouse, touch, pen, with pointer capture) to core functions.
4. Create the Asset_Folder `assets/` with placeholder files, and `src/assets.ts` with an Asset_Manifest and a loader. Each entry must have a built-in fallback. A missing or failed file must log a console warning and use the fallback, and startup must continue.
5. Create an empty Design_Folder `designs/` (add a `.gitkeep`). Saved_Designs (`*.oplog.json`, `*.svg`) go here.
6. Run `pnpm install` from the repo root.
7. Verify with the root scripts: `pnpm build` and `pnpm test` pass, and `pnpm --filter <app-name> dev` starts.
