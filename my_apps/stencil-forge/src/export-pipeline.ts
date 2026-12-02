/**
 * Export pipeline for Stencil_Forge (Req 17.6, 22.8). Pure logic, no DOM: bridges the flat
 * stencil, validates it, and builds the Printable_Stencil files plus the report summary text.
 */
import { addBridges, serialize, toPrintablePdf, toPrintableSvg, validate } from '@paper-cut-kit/core';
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
  /** The flat stencil with Bridges inserted. */
  design: Design;
  bridgeCount: number;
  report: ValidationReport;
  svg: string;
  pdf: Uint8Array;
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
    report.passing ? 'Result: PASS, ready to print' : 'Result: FAIL, see findings',
  ];
  for (const f of report.findings) lines.push(`- ${describeFinding(f)}`);
  return lines;
}
/** Bridge, validate, and render the Printable_Stencil for `design` (Req 17.6). */
export async function runExport(
  design: Design,
  sheet: SheetBox,
  preset: MaterialPreset,
): Promise<ExportResult> {
  const bridged = addBridges(design, sheet, preset);
  if (!bridged.ok) {
    const where = bridged.islands.map((p) => `(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`).join(', ');
    return {
      ok: false,
      error: bridged.error,
      summary: [`Export blocked: ${bridged.error}`, ...(where ? [`Unbridgeable islands at ${where} mm`] : [])],
    };
  }
  const flat = bridged.value.design;
  const records: BridgeRecord[] = bridged.value.ops.map((o) => ({ a: o.a, b: o.b, widthMm: o.widthMm }));
  const report = validate(flat, sheet, preset, records);
  const svg = toPrintableSvg(flat, sheet);
  const pdf = await toPrintablePdf(flat, sheet);
  const warnings = [svg.warning, pdf.warning].filter((w): w is string => !!w);
  return {
    ok: true,
    design: flat,
    bridgeCount: records.length,
    report,
    svg: svg.svg,
    pdf: pdf.pdf,
    warnings,
    summary: [...summarizeReport(report, records.length), ...warnings.map((w) => `Warning: ${w}`)],
  };
}
/** `<preset>.oplog.json`, so the file can be dropped in the Design_Folder (Req 22.8). */
export function oplogFileName(log: OperationLog, base = 'stencil-forge'): string {
  return `${base}-${log.presetName}.oplog.json`;
}
/** Operation_Log JSON text for the `.oplog.json` download. */
export function oplogJson(log: OperationLog): string {
  return serialize(log);
}
