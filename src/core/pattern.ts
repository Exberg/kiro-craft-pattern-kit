import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { clipperEngine as engine } from './engine-clipper.js';
import { PT_PER_MM, designToPathData, fmt } from './export.js';
import type { Design, Pt, SheetBox } from './types.js';

/** What a carving pattern shows: cut-through areas and scraped areas. */
export interface PatternInput {
  /** Material left after cutting. Everything else on the sheet is cut through. */
  design: Design;
  /** Scraped surface. */
  etched: Design;
  sheet: SheetBox;
}

export interface PatternRegions {
  /** Pattern size after scaling, mm. */
  size: SheetBox;
  /** Areas to cut all the way through. */
  cut: Design;
  /** Areas to scrape. */
  etch: Design;
  /** Diagonal stripes inside `etch`, so the pattern reads without colour. */
  stripes: Design;
}

export type PaperSize = 'letter' | 'a4';

export const PAPER_SIZES_MM: Record<PaperSize, SheetBox> = {
  letter: { w: 215.9, h: 279.4 },
  a4: { w: 210, h: 297 },
};

/** Blank border around each printed page, mm. Most home printers cannot print closer to the edge. */
export const PAGE_MARGIN_MM = 12;

const STRIPE_GAP_MM = 4;
const STRIPE_WIDTH_MM = 0.8;

const rect = (x: number, y: number, w: number, h: number): Design => [
  {
    outer: [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ],
    holes: [],
  },
];

function scaleDesign(d: Design, k: number): Design {
  if (k === 1) return d;
  const s = (p: Pt): Pt => ({ x: p.x * k, y: p.y * k });
  return d.map((p) => ({ outer: p.outer.map(s), holes: p.holes.map((h) => h.map(s)) }));
}

/** 45° stripes covering a `size` box. */
function stripesFor(size: SheetBox): Design {
  const out: Design = [];
  const span = size.w + size.h;
  const hw = STRIPE_WIDTH_MM / 2;
  for (let c = -size.h; c <= size.w; c += STRIPE_GAP_MM) {
    // Line x - y = c, from y = -1 to y = span; thickened sideways by hw.
    out.push({
      outer: [
        { x: c - 1 - hw, y: -1 },
        { x: c - 1 + hw, y: -1 },
        { x: c + span + hw, y: span },
        { x: c + span - hw, y: span },
      ],
      holes: [],
    });
  }
  return out;
}

/**
 * The regions a printed pattern draws, scaled by `scale` (1 = sheet millimetres). Scale the
 * pattern to fit a smaller or larger pumpkin.
 */
export function patternRegions(input: PatternInput, scale = 1): PatternRegions {
  const size = { w: input.sheet.w * scale, h: input.sheet.h * scale };
  const full = rect(0, 0, size.w, size.h);
  const design = scaleDesign(input.design, scale);
  const cut = engine.difference(full, design);
  const etch = input.etched.length ? engine.intersect(scaleDesign(input.etched, scale), design) : [];
  const stripes = etch.length ? engine.intersect(stripesFor(size), etch) : [];
  return { size, cut, etch, stripes };
}

const pathEl = (d: string, fill: string) => (d ? `<path d="${d}" fill="${fill}" fill-rule="nonzero"/>` : '');

/** Pattern SVG in mm: black = cut through, gray with stripes = scrape, dashed box = carving area. */
export function toPatternSvg(input: PatternInput, scale = 1): string {
  const r = patternRegions(input, scale);
  const w = fmt(r.size.w);
  const h = fmt(r.size.h);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">` +
    `<title>Carving pattern</title>` +
    `<desc>Black areas: cut all the way through. Gray striped areas: scrape off the skin only.</desc>` +
    `<rect x="0" y="0" width="${w}" height="${h}" fill="#ffffff" stroke="#888888" stroke-width="0.3" stroke-dasharray="3 2"/>` +
    pathEl(designToPathData(r.etch), '#c4c4c4') +
    pathEl(designToPathData(r.stripes), '#555555') +
    pathEl(designToPathData(r.cut), '#000000') +
    `</svg>`
  );
}

export interface Tile {
  /** 1-based row and column. */
  row: number;
  col: number;
  /** Tile box in pattern mm. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TileLayout {
  /** Page size in mm, already rotated to landscape when that needs fewer pages. */
  page: SheetBox;
  rows: number;
  cols: number;
  tiles: Tile[];
}

function gridFor(size: SheetBox, page: SheetBox): TileLayout {
  const cw = page.w - 2 * PAGE_MARGIN_MM;
  const ch = page.h - 2 * PAGE_MARGIN_MM;
  const cols = Math.max(1, Math.ceil(size.w / cw - 1e-9));
  const rows = Math.max(1, Math.ceil(size.h / ch - 1e-9));
  const tiles: Tile[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const y = r * ch;
      tiles.push({ row: r + 1, col: c + 1, x, y, w: Math.min(cw, size.w - x), h: Math.min(ch, size.h - y) });
    }
  }
  return { page, rows, cols, tiles };
}

/** Split a pattern of `size` mm across pages, picking portrait or landscape, whichever needs fewer. */
export function tileLayout(size: SheetBox, paper: PaperSize): TileLayout {
  const p = PAPER_SIZES_MM[paper];
  const portrait = gridFor(size, p);
  const landscape = gridFor(size, { w: p.h, h: p.w });
  return landscape.tiles.length < portrait.tiles.length ? landscape : portrait;
}

export interface PatternPdfOptions {
  paper: PaperSize;
  /** 1 = sheet millimetres. */
  scale?: number;
  title?: string;
}

export interface PatternPdf {
  pdf: Uint8Array;
  /** Pattern pages, not counting the instruction page. */
  tilePages: number;
}

const BLACK = rgb(0, 0, 0);
const GRAY = rgb(0.77, 0.77, 0.77);
const DARK = rgb(0.33, 0.33, 0.33);
const MID = rgb(0.55, 0.55, 0.55);

/** Draw path data given in mm, with (0,0) at `origin` (mm from the page's top-left). */
function drawMm(page: PDFPage, data: string, origin: Pt, color: ReturnType<typeof rgb>): void {
  if (!data) return;
  page.drawSvgPath(data, {
    x: origin.x * PT_PER_MM,
    y: page.getHeight() - origin.y * PT_PER_MM,
    scale: PT_PER_MM,
    color,
    borderWidth: 0,
  });
}

function text(page: PDFPage, font: PDFFont, s: string, xMm: number, yMm: number, size: number): void {
  page.drawText(s, { x: xMm * PT_PER_MM, y: page.getHeight() - yMm * PT_PER_MM, size, font, color: BLACK });
}

function drawCoverPage(doc: PDFDocument, font: PDFFont, bold: PDFFont, layout: TileLayout, size: SheetBox, title: string): void {
  const page = doc.addPage([layout.page.w * PT_PER_MM, layout.page.h * PT_PER_MM]);
  const m = PAGE_MARGIN_MM + 4;
  let y = m + 8;
  text(page, bold, title, m, y, 22);
  y += 12;
  text(page, font, `Pattern size: ${(size.w / 10).toFixed(1)} x ${(size.h / 10).toFixed(1)} cm on ${layout.tiles.length} page(s).`, m, y, 11);
  y += 14;
  // Legend.
  const box = 14;
  drawMm(page, designToPathData(rect(0, 0, box, box)), { x: m, y }, BLACK);
  text(page, bold, 'Black: cut all the way through.', m + box + 5, y + 6, 12);
  text(page, font, 'This piece comes out.', m + box + 5, y + 11, 10);
  y += box + 6;
  const swatch = rect(0, 0, box, box);
  drawMm(page, designToPathData(swatch), { x: m, y }, GRAY);
  drawMm(page, designToPathData(engine.intersect(stripesFor({ w: box, h: box }), swatch)), { x: m, y }, DARK);
  text(page, bold, 'Gray stripes: scrape off the skin only.', m + box + 5, y + 6, 12);
  text(page, font, 'Do not cut through. Thin flesh glows when the candle is lit.', m + box + 5, y + 11, 10);
  y += box + 14;
  // Scale check.
  text(page, bold, 'Print at 100% (actual size).', m, y, 12);
  y += 6;
  drawMm(page, designToPathData(rect(0, 0, 50, 3)), { x: m, y }, BLACK);
  text(page, font, 'This bar should measure 5 cm. If it does not, turn off "fit to page" and print again.', m, y + 9, 10);
  y += 22;
  text(page, bold, 'How to use it', m, y, 12);
  const steps = [
    '1. Trim each pattern page on its dashed line.',
    '2. Lay the pages out by row and column, then tape them together.',
    '3. Tape the pattern to the pumpkin, centred where you want the design.',
    '4. Poke along every outline with a pin or needle tool, about 3 mm apart.',
    '5. Peel the pattern off, then carve the black areas and scrape the gray ones.',
  ];
  for (const s of steps) {
    y += 7;
    text(page, font, s, m, y, 10.5);
  }
}

/**
 * A printable carving pattern: one instruction page (legend, 5 cm scale check, steps), then the
 * pattern at real size split across `paper`-sized pages with dashed trim lines and page labels.
 */
export async function toPatternPdf(input: PatternInput, opts: PatternPdfOptions): Promise<PatternPdf> {
  const r = patternRegions(input, opts.scale ?? 1);
  const layout = tileLayout(r.size, opts.paper);
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  drawCoverPage(doc, font, bold, layout, r.size, opts.title ?? 'Pumpkin carving pattern');
  const n = layout.tiles.length;
  layout.tiles.forEach((t, i) => {
    const page = doc.addPage([layout.page.w * PT_PER_MM, layout.page.h * PT_PER_MM]);
    const box = rect(t.x, t.y, t.w, t.h);
    const origin = { x: PAGE_MARGIN_MM - t.x, y: PAGE_MARGIN_MM - t.y };
    const clip = (d: Design) => (d.length ? engine.intersect(d, box) : []);
    drawMm(page, designToPathData(clip(r.etch)), origin, GRAY);
    drawMm(page, designToPathData(clip(r.stripes)), origin, DARK);
    drawMm(page, designToPathData(clip(r.cut)), origin, BLACK);
    page.drawRectangle({
      x: PAGE_MARGIN_MM * PT_PER_MM,
      y: page.getHeight() - (PAGE_MARGIN_MM + t.h) * PT_PER_MM,
      width: t.w * PT_PER_MM,
      height: t.h * PT_PER_MM,
      borderColor: MID,
      borderWidth: 0.75,
      borderDashArray: [6, 4],
    });
    const label = `Page ${i + 1} of ${n}: row ${t.row}, column ${t.col}. Trim on the dashed line.`;
    text(page, font, label, PAGE_MARGIN_MM, layout.page.h - PAGE_MARGIN_MM / 2 + 1, 9);
  });
  return { pdf: await doc.save(), tilePages: n };
}
