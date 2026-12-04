/**
 * Export pipeline for Papel_Picado_Studio. Pure logic, no DOM: builds the Cutting_SVG of the
 * unfolded design and the saved-design JSON.
 */
import { serialize, toCuttingSvg } from '@paper-cut-kit/core';
import type { Design, OperationLog, SheetBox } from '@paper-cut-kit/core';

/** Cutting_SVG of the unfolded design: one red hairline path per cut outline. */
export function cuttingSvg(design: Design, sheet: SheetBox): string {
  return toCuttingSvg(design, sheet);
}

/** `<base>-<preset>.oplog.json`, so the file can be dropped in the Design_Folder. */
export function oplogFileName(log: OperationLog, base = 'papel-picado'): string {
  return `${base}-${log.presetName}.oplog.json`;
}

export function oplogJson(log: OperationLog): string {
  return serialize(log);
}
