/**
 * Export pipeline for Pumpkin Carving Simulator. Pure logic, no DOM: builds the printable
 * carving pattern (PDF split across pages, plus a one-piece SVG) and the saved-design JSON.
 */
import { serialize, toPatternPdf, toPatternSvg } from '@paper-cut-kit/core';
import type { Design, OperationLog, PaperSize, SheetBox } from '@paper-cut-kit/core';

export interface PatternFiles {
  pdf: Uint8Array;
  svg: string;
  /** Pattern pages in the PDF, not counting the instruction page. */
  pages: number;
}

export async function buildPattern(
  design: Design,
  etched: Design,
  sheet: SheetBox,
  paper: PaperSize,
): Promise<PatternFiles> {
  const input = { design, etched, sheet };
  const { pdf, tilePages } = await toPatternPdf(input, { paper, title: 'My pumpkin pattern' });
  return { pdf, svg: toPatternSvg(input), pages: tilePages };
}

/** `<base>-<preset>.oplog.json`, so the file can be dropped in the Design_Folder. */
export function oplogFileName(log: OperationLog, base = 'pumpkin-carving-simulator'): string {
  return `${base}-${log.presetName}.oplog.json`;
}

export function oplogJson(log: OperationLog): string {
  return serialize(log);
}
