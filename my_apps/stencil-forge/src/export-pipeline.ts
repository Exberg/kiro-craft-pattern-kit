/**
 * Export pipeline for Pumpkin Carving Simulator. Pure logic, no DOM: builds the printable
 * carving pattern (PDF split across pages, plus a one-piece SVG) and the saved-design JSON.
 */
import { engine, serialize, toPatternPdf, toPatternSvg } from '@paper-cut-kit/core';
import type { Design, OperationLog, PaperSize, Pt, SheetBox } from '@paper-cut-kit/core';
import { fullSheetDesign, PUMPKIN_SHEET } from './mask';

export interface PatternFiles {
  pdf: Uint8Array;
  svg: string;
  /** Pattern pages in the PDF, not counting the instruction page. */
  pages: number;
}

export function buildPatternPdf(design: Design, etched: Design, sheet: SheetBox, paper: PaperSize) {
  return toPatternPdf(printableSurface(design, etched, sheet), { paper, title: 'My pumpkin pattern' });
}

export function buildPatternSvg(design: Design, etched: Design, sheet: SheetBox): string {
  return toPatternSvg(printableSurface(design, etched, sheet));
}

/** Print only the parts containing artwork, with the original template size as a minimum. */
function printableSurface(design: Design, etched: Design, sheet: SheetBox) {
  if (sheet.w <= PUMPKIN_SHEET.w && sheet.h <= PUMPKIN_SHEET.h) return { design, etched, sheet };
  const cuts = engine.difference(fullSheetDesign(sheet), design);
  const points = [...cuts, ...etched].flatMap(({ outer }) => outer);
  const centreX = (sheet.w - PUMPKIN_SHEET.w) / 2;
  const centreY = (sheet.h - PUMPKIN_SHEET.h) / 2;
  let x0 = centreX;
  let y0 = centreY;
  let x1 = centreX + PUMPKIN_SHEET.w;
  let y1 = centreY + PUMPKIN_SHEET.h;
  if (points.some(({ x, y }) => x < x0 || x > x1 || y < y0 || y > y1)) {
    x0 = sheet.w; y0 = sheet.h; x1 = 0; y1 = 0;
    for (const { x, y } of points) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y);
      x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    const margin = 8;
    x0 = Math.max(0, Math.floor(x0 - margin)); y0 = Math.max(0, Math.floor(y0 - margin));
    x1 = Math.min(sheet.w, Math.ceil(x1 + margin)); y1 = Math.min(sheet.h, Math.ceil(y1 + margin));
  }
  const bounds: Design = [{ outer: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], holes: [] }];
  const offset = (p: Pt) => ({ x: p.x - x0, y: p.y - y0 });
  const crop = (polygons: Design) => engine.intersect(polygons, bounds).map(({ outer, holes }) => ({
    outer: outer.map(offset), holes: holes.map((ring) => ring.map(offset)),
  }));
  return { design: crop(design), etched: crop(etched), sheet: { w: x1 - x0, h: y1 - y0 } };
}

export async function buildPattern(
  design: Design,
  etched: Design,
  sheet: SheetBox,
  paper: PaperSize,
): Promise<PatternFiles> {
  const { pdf, tilePages } = await buildPatternPdf(design, etched, sheet, paper);
  return { pdf, svg: buildPatternSvg(design, etched, sheet), pages: tilePages };
}

/** `<base>-<preset>.oplog.json`, so the file can be dropped in the Design_Folder. */
export function oplogFileName(log: OperationLog, base = 'pumpkin-carving-simulator'): string {
  return `${base}-${log.presetName}.oplog.json`;
}

export function oplogJson(log: OperationLog): string {
  return serialize(log);
}
