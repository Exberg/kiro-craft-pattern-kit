/**
 * Export pipeline for Papel_Picado_Studio (Req 7.3, 7.4, 19.5, 22.4, 22.8). Pure logic, no DOM:
 * bridges the unfolded Design, validates it, and builds the Cutting_SVG plus the report text.
 */
import { addBridges, serialize, toCuttingSvg, validate } from '@paper-cut-kit/core';
import type {
  BridgeRecord,
  Design,
  Finding,
  MaterialPreset,
  OperationLog,
  SheetBox,
  ValidationReport,
} from '@paper-cut-kit/core';
export interface ExportSuccess {
  ok: true;
  /** The unfolded design with Bridges inserted. */
  design: Design;
  bridgeCount: number;
  report: ValidationReport;
  svg: string;
  warnings: string[];
  /** Panel lines: piece count, verdict, one line per finding. */
  summary: string[];
}
export interface ExportFailure {
  ok: false;
  error: string;
  summary: string[];
}
export type ExportResult = ExportSuccess | ExportFailure;
const FINDING_LABELS: Record<Finding['kind'], string> = {
  island: 'Floating island',
  'thin-feature': 'Thin feature',
  'narrow-bridge': 'Narrow bridge',
  'sheet-size': 'Sheet too large',
};
export function describeFinding(f: Finding): string {
  const at = `at (${f.location.x.toFixed(1)}, ${f.location.y.toFixed(1)}) mm`;
  const measured =
    f.measuredMm !== undefined && f.limitMm !== undefined
      ? `: ${f.measuredMm.toFixed(2)} mm, limit ${f.limitMm.toFixed(2)} mm`
      : '';
  return `${FINDING_LABELS[f.kind]} ${at}${measured}`;
}
/** Validation_Report summary lines for the panel: piece count, verdict, and each finding. */
export function summarizeReport(report: ValidationReport, bridgeCount = 0): string[] {
  const lines = [
    `Pieces: ${report.pieceCount}`,
    `Bridges added: ${bridgeCount}`,
    `Findings: ${report.findings.length}`,
    report.passing ? 'Result: PASS, ready to cut' : 'Result: FAIL, see findings',
  ];
  for (const f of report.findings) lines.push(`- ${describeFinding(f)}`);
  return lines;
}
/** Bridge, validate, and render the Cutting_SVG for the unfolded `design`. */
export function runExport(design: Design, sheet: SheetBox, preset: MaterialPreset): ExportResult {
  const bridged = addBridges(design, sheet, preset);
  if (!bridged.ok) {
    const where = bridged.islands.map((p) => `(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`).join(', ');
    return {
      ok: false,
      error: bridged.error,
      summary: [`Export blocked: ${bridged.error}`, ...(where ? [`Unbridgeable islands at ${where} mm`] : [])],
    };
  }
  const unfolded = bridged.value.design;
  const records: BridgeRecord[] = bridged.value.ops.map((o) => ({ a: o.a, b: o.b, widthMm: o.widthMm }));
  const report = validate(unfolded, sheet, preset, records);
  const out = toCuttingSvg(unfolded, sheet);
  const warnings = out.warning ? [out.warning] : [];
  return {
    ok: true,
    design: unfolded,
    bridgeCount: records.length,
    report,
    svg: out.svg,
    warnings,
    summary: [...summarizeReport(report, records.length), ...warnings.map((w) => `Warning: ${w}`)],
  };
}
/** `<base>-<preset>.oplog.json`, so the file can be dropped in the Design_Folder (Req 22.8). */
export function oplogFileName(log: OperationLog, base = 'papel-picado'): string {
  return `${base}-${log.presetName}.oplog.json`;
}
/** Operation_Log JSON text for the `.oplog.json` download. */
export function oplogJson(log: OperationLog): string {
  return serialize(log);
}
