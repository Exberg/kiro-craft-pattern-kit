// Pure MCP tool handlers. All geometry is delegated to @paper-cut-kit/core (Req 21.4).
import {
  addBridges,
  detectIslands,
  getPreset,
  parse,
  parseCuttingSvg,
  replay,
  toCuttingSvg,
  validate,
  type BridgeRecord,
  type Design,
  type MaterialPreset,
  type Pt,
  type SheetBox,
  type ValidationReport,
} from "@paper-cut-kit/core";

export type ToolInput = "svg" | "operationLog" | "preset";

export type ToolResult =
  | { ok: true; text: string; data: Record<string, unknown> }
  | { ok: false; input: ToolInput; message: string };

const fail = (input: ToolInput, detail: string): ToolResult => ({
  ok: false,
  input,
  message: `Invalid ${input}: ${detail}`,
});

type Loaded<T> = { ok: true; value: T } | { ok: false; result: ToolResult };

function loadPreset(name: string): Loaded<MaterialPreset> {
  const r = getPreset(name);
  return r.ok ? { ok: true, value: r.value } : { ok: false, result: fail("preset", r.error) };
}

function loadSvg(svg: string): Loaded<{ sheet: SheetBox; design: Design }> {
  const r = parseCuttingSvg(svg);
  if (r.ok) return { ok: true, value: r.value };
  return { ok: false, result: fail("svg", `${r.error} (offset ${r.offset})`) };
}

const pt = (p: Pt) => ({ x: p.x, y: p.y });

export function checkCuttable(args: { svg: string; preset: string }): ToolResult {
  const preset = loadPreset(args.preset);
  if (!preset.ok) return preset.result;
  const doc = loadSvg(args.svg);
  if (!doc.ok) return doc.result;
  const { sheet, design } = doc.value;
  const { main, islands } = detectIslands(design);
  const pieceCount = main.outer.length === 0 ? 0 : 1 + islands.length;
  const islandLocations = islands.map((i) => pt(i.outer[0] ?? { x: 0, y: 0 }));
  const report = validate(design, sheet, preset.value, []);
  const passing = report.passing;
  return {
    ok: true,
    text: `${passing ? "PASS" : "FAIL"}: ${pieceCount} piece(s), ${islands.length} island(s)`,
    data: { passing, pieceCount, islands: islandLocations },
  };
}

export function addBridgesTool(args: { svg: string; preset: string }): ToolResult {
  const preset = loadPreset(args.preset);
  if (!preset.ok) return preset.result;
  const doc = loadSvg(args.svg);
  if (!doc.ok) return doc.result;
  const { sheet, design } = doc.value;
  const r = addBridges(design, sheet, preset.value);
  if (!r.ok) {
    return {
      ok: false,
      input: "svg",
      message: `Invalid svg: ${r.error}`,
    };
  }
  const { design: bridged, ops } = r.value;
  const pieceCount = detectIslands(bridged).islands.length + (bridged.length > 0 ? 1 : 0);
  return {
    ok: true,
    text: `Added ${ops.length} bridge(s); ${pieceCount} piece(s)`,
    data: { svg: toCuttingSvg(bridged, sheet).svg, bridgeCount: ops.length, pieceCount },
  };
}

function summarize(report: ValidationReport): string {
  const lines = [
    `Pieces: ${report.pieceCount}`,
    `Result: ${report.passing ? "PASS" : "FAIL"}`,
    `Findings: ${report.findings.length}`,
  ];
  for (const f of report.findings) {
    const m =
      f.measuredMm !== undefined && f.limitMm !== undefined
        ? `: ${f.measuredMm.toFixed(2)} mm, limit ${f.limitMm.toFixed(2)} mm`
        : "";
    lines.push(`- ${f.kind} at (${f.location.x.toFixed(1)}, ${f.location.y.toFixed(1)}) mm${m}`);
  }
  return lines.join("\n");
}

export function validateTool(args: {
  svg?: string;
  operationLog?: string;
  preset: string;
}): ToolResult {
  const preset = loadPreset(args.preset);
  if (!preset.ok) return preset.result;
  let sheet: SheetBox;
  let design: Design;
  let bridges: BridgeRecord[] = [];
  if (args.operationLog !== undefined) {
    const parsed = parse(args.operationLog);
    if (!parsed.ok) return fail("operationLog", parsed.error);
    let replayed;
    try {
      replayed = replay(parsed.value);
    } catch (e) {
      return fail("operationLog", (e as Error).message);
    }
    sheet = parsed.value.sheet;
    design = replayed.design;
    for (const op of parsed.value.ops) {
      if (op.type === "bridge") bridges.push({ a: op.a, b: op.b, widthMm: op.widthMm });
    }
  } else if (args.svg !== undefined) {
    const doc = loadSvg(args.svg);
    if (!doc.ok) return doc.result;
    ({ sheet, design } = doc.value);
  } else {
    return fail("svg", "provide either svg or operationLog");
  }
  const report = validate(design, sheet, preset.value, bridges);
  return { ok: true, text: summarize(report), data: { report } };
}
