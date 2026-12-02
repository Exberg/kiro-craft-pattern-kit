import { PDFDocument } from 'pdf-lib';
import { clipperEngine as engine } from './engine-clipper.js';
import { detectIslands } from './islands.js';
import type { Design, Polygon, Pt, Ring, SheetBox } from './types.js';

/** Points per millimetre (1 pt = 1/72 in, 1 in = 25.4 mm). */
export const PT_PER_MM = 72 / 25.4;

export interface SvgExport {
  svg: string;
  warning?: string;
}
export interface PdfExport {
  pdf: Uint8Array;
  warning?: string;
}

/** Format a mm value with at most 3 decimals (the Integer_Coordinates grid), trimmed. */
export function fmt(v: number): string {
  const s = v.toFixed(3);
  const t = s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
  return t === '-0' ? '0' : t;
}

function signedArea(r: Ring): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i]!;
    const q = r[(i + 1) % r.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

/** The shared ring to path-data builder used by every SVG and PDF output. */
export function ringToPathData(ring: Ring): string {
  if (ring.length === 0) return '';
  const pts = ring.map((p: Pt) => `${fmt(p.x)} ${fmt(p.y)}`);
  return `M${pts[0]}${pts.slice(1).map((s) => `L${s}`).join('')}Z`;
}

/** Path data for a whole design: outer rings positive, holes negative, so any fill rule agrees. */
export function designToPathData(design: Design): string {
  const parts: string[] = [];
  for (const poly of design) {
    parts.push(ringToPathData(orient(poly.outer, true)));
    for (const h of poly.holes) parts.push(ringToPathData(orient(h, false)));
  }
  return parts.join('');
}

function orient(ring: Ring, positive: boolean): Ring {
  return signedArea(ring) >= 0 === positive ? ring : [...ring].reverse();
}

function sheetDesign(sheet: SheetBox): Design {
  return [
    {
      outer: [
        { x: 0, y: 0 },
        { x: sheet.w, y: 0 },
        { x: sheet.w, y: sheet.h },
        { x: 0, y: sheet.h },
      ],
      holes: [],
    },
  ];
}

/** Warning naming the Island count when the design has more than one piece (Req 12.6). */
function pieceWarning(design: Design): string | undefined {
  const { main, islands } = detectIslands(design);
  if (main.outer.length === 0 || islands.length === 0) return undefined;
  const n = islands.length;
  return `Design has ${1 + n} pieces: ${n} island${n === 1 ? '' : 's'} not connected to the main piece`;
}

function withWarning<T extends object>(base: T, warning: string | undefined): T & { warning?: string } {
  return warning ? { ...base, warning } : base;
}

function svgOpen(sheet: SheetBox): string {
  const w = fmt(sheet.w);
  const h = fmt(sheet.h);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">`;
}

/**
 * Cutting_SVG: mm width/height, one `<path>` per cut boundary. The cut region is
 * the sheet minus the design, and each of its rings (outer or hole) is one path.
 */
export function toCuttingSvg(d: Design, sheet: SheetBox): SvgExport {
  const cuts = engine.difference(sheetDesign(sheet), d);
  const paths: string[] = [];
  for (const poly of cuts) {
    paths.push(ringToPathData(poly.outer));
    for (const h of poly.holes) paths.push(ringToPathData(h));
  }
  const body = paths
    .map((p) => `<path d="${p}" fill="none" stroke="#ff0000" stroke-width="0.1"/>`)
    .join('');
  return withWarning({ svg: `${svgOpen(sheet)}${body}</svg>` }, pieceWarning(d));
}

/** Printable_Stencil SVG at 1:1 mm: solids filled, cuts unfilled (even-odd). */
export function toPrintableSvg(d: Design, sheet: SheetBox): SvgExport {
  const data = designToPathData(d);
  const body = data ? `<path d="${data}" fill="#000000" fill-rule="evenodd" stroke="none"/>` : '';
  return withWarning({ svg: `${svgOpen(sheet)}${body}</svg>` }, pieceWarning(d));
}

/** Printable_Stencil PDF: one page of sheet size in points, same path data as the SVG. */
export async function toPrintablePdf(d: Design, sheet: SheetBox): Promise<PdfExport> {
  const doc = await PDFDocument.create();
  const wPt = sheet.w * PT_PER_MM;
  const hPt = sheet.h * PT_PER_MM;
  const page = doc.addPage([wPt, hPt]);
  const data = designToPathData(d);
  if (data) {
    // Rings are oriented outer-positive/hole-negative, so pdf-lib's non-zero fill matches even-odd.
    page.drawSvgPath(data, { x: 0, y: hPt, scale: PT_PER_MM });
  }
  return withWarning({ pdf: await doc.save() }, pieceWarning(d));
}

/** Renderer-neutral polygons in sheet mm (Req 12.4). */
export function toPreview(d: Design): Polygon[] {
  return d.map((p) => ({
    outer: p.outer.map((v) => ({ x: v.x, y: v.y })),
    holes: p.holes.map((h) => h.map((v) => ({ x: v.x, y: v.y }))),
  }));
}
