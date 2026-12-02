import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { runValidate } from "../src/cli-validate.js";

const root = resolve(import.meta.dirname, "../../..");
const hasApp = (name: string) => existsSync(join(root, "my_apps", name, "designs"));
const LINE = /^sample\.oplog\.json: islands=\d+ thinFeatures=\d+ (pass|fail)$/;

describe("validate-app", () => {
  it.skipIf(!hasApp("stencil-forge"))("prints counts for the stencil-forge sample", () => {
    const r = runValidate(join(root, "my_apps/stencil-forge"), "my_apps/stencil-forge");
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0]).toMatch(LINE);
    expect(r.exitCode).toBe(0);
  });

  it.skipIf(!hasApp("papel-picado"))("prints counts for the papel-picado sample", () => {
    const r = runValidate(join(root, "my_apps/papel-picado"), "my_apps/papel-picado");
    expect(r.lines[0]).toMatch(LINE);
  });

  it("exits 0 with a message when the app has no designs/", () => {
    const app = mkdtempSync(join(tmpdir(), "app-"));
    const r = runValidate(app, "my_apps/empty");
    expect(r).toEqual({ exitCode: 0, lines: ["no saved designs in my_apps/empty/designs"] });
  });

  it("reports malformed and valid files and exits 1", () => {
    const app = mkdtempSync(join(tmpdir(), "app-"));
    mkdirSync(join(app, "designs"));
    writeFileSync(join(app, "designs", "bad.oplog.json"), "{not json");
    writeFileSync(
      join(app, "designs", "good.oplog.json"),
      JSON.stringify({ schemaVersion: 1, sheet: { w: 100, h: 100 }, presetName: "paper", ops: [] }),
    );
    const r = runValidate(app, "my_apps/t");
    expect(r.exitCode).toBe(1);
    expect(r.lines.some((l) => l.startsWith("bad.oplog.json: error:"))).toBe(true);
    expect(r.lines.some((l) => /^good\.oplog\.json: islands=\d+ thinFeatures=\d+ (pass|fail)$/.test(l))).toBe(true);
  });
});
