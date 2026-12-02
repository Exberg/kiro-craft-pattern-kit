// Validate_Command: validates every Saved_Design in an app's designs/ folder (Req 22.3, 22.5-22.7).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { ValidationReport } from "@paper-cut-kit/core";
import { validateTool } from "./tools.js";

export interface CliResult {
  exitCode: number;
  lines: string[];
}

function presetOfLog(text: string): string {
  const name = (JSON.parse(text) as { presetName?: unknown }).presetName;
  if (typeof name !== "string") throw new Error("operation log has no presetName");
  return name;
}

/** Validates the app folder's saved designs. `appFolder` is already resolved to an absolute path. */
export function runValidate(appFolder: string, appLabel: string, svgPreset = "paper"): CliResult {
  const dir = join(appFolder, "designs");
  const files = existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith(".oplog.json") || f.endsWith(".svg"))
        .sort()
    : [];
  if (files.length === 0) {
    return { exitCode: 0, lines: [`no saved designs in ${appLabel}/designs`] };
  }
  const lines: string[] = [];
  let exitCode = 0;
  for (const file of files) {
    try {
      const text = readFileSync(join(dir, file), "utf8");
      const isLog = file.endsWith(".oplog.json");
      const result = isLog
        ? validateTool({ operationLog: text, preset: presetOfLog(text) })
        : validateTool({ svg: text, preset: svgPreset });
      if (!result.ok) throw new Error(result.message);
      const report = result.data.report as ValidationReport;
      const islands = report.findings.filter((f) => f.kind === "island").length;
      const thin = report.findings.filter((f) => f.kind === "thin-feature").length;
      lines.push(`${file}: islands=${islands} thinFeatures=${thin} ${report.passing ? "pass" : "fail"}`);
    } catch (e) {
      lines.push(`${file}: error: ${(e as Error).message}`);
      exitCode = 1;
    }
  }
  return { exitCode, lines };
}

function main(argv: string[]): number {
  let preset: string | undefined;
  let app: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--preset") preset = argv[++i];
    else if (a.startsWith("--preset=")) preset = a.slice("--preset=".length);
    else if (a !== "--" && app === undefined) app = a;
  }
  if (!app) {
    console.error("usage: validate-app <app folder> [--preset <name>]");
    return 1;
  }
  const base = process.env.INIT_CWD ?? process.cwd();
  const folder = isAbsolute(app) ? app : resolve(base, app);
  const label = app.replace(/[\\/]+$/, "") || basename(folder);
  const r = runValidate(folder, label, preset);
  for (const l of r.lines) console.log(l);
  return r.exitCode;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
