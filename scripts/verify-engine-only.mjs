#!/usr/bin/env node
// Requirement 1.6: with the Demo_Apps deleted, the Engine must still install, build, and pass tests.
// Works on a temp copy of the repository. The real my_apps/ is never touched.
import { cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SKIP_NAMES = new Set(["node_modules", "dist", ".git"]);
const myApps = join(root, "my_apps");

const tmp = mkdtempSync(join(tmpdir(), "paper-cut-kit-engine-only-"));
const copy = join(tmp, "repo");

function cleanup() {
  rmSync(tmp, { recursive: true, force: true });
}

function run(args) {
  console.log(`\n$ pnpm ${args.join(" ")}  (in ${copy})`);
  const result = spawnSync("pnpm", args, {
    cwd: copy,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) {
    console.error(`\nengine-only check FAILED at: pnpm ${args.join(" ")}`);
    cleanup();
    process.exit(result.status ?? 1);
  }
}

mkdirSync(copy, { recursive: true });
cpSync(root, copy, {
  recursive: true,
  filter: (src) => {
    const rel = relative(root, src);
    if (rel === "") return true;
    if (SKIP_NAMES.has(basename(src))) return false;
    // Drop every child of my_apps/, keep the folder itself.
    if (dirname(src) === myApps) return false;
    if (rel.split(sep)[0] === "my_apps" && src !== myApps) return false;
    return true;
  },
});
mkdirSync(join(copy, "my_apps"), { recursive: true });

console.log(`Engine-only copy created at ${copy}`);

// The lockfile lists the Demo_Apps, so it must be allowed to change in the copy.
run(["install", "--offline", "--no-frozen-lockfile"]);
run(["build"]);
run(["test"]);

cleanup();
console.log("\nengine-only check passed");
