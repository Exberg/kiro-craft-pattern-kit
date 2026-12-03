import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  PAGE_MARGIN_MM,
  PAPER_SIZES_MM,
  PT_PER_MM,
  patternRegions,
  tileLayout,
  toPatternPdf,
  toPatternSvg,
  type Design,
  type Pt,
  type SheetBox,
} from '../../src/core/index.js';

const rect = (x: number, y: number, w: number, h: number): Pt[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];
const ringArea = (r: Pt[]): number => {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i]!;
    const q = r[(i + 1) % r.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
};
const area = (d: Design): number =>
  d.reduce((s, p) => s + ringArea(p.outer) - p.holes.reduce((t, h) => t + ringArea(h), 0), 0);

const sheet: SheetBox = { w: 300, h: 250 };
// A 20 x 20 hole and a 40 x 10 scraped strip elsewhere.
const design: Design = [{ outer: rect(0, 0, 300, 250), holes: [rect(50, 50, 20, 20)] }];
const etched: Design = [{ outer: rect(150, 100, 40, 10), holes: [] }];

describe('patternRegions', () => {
  it('splits the sheet into cut and scrape areas', () => {
    const r = patternRegions({ design, etched, sheet });
    expect(area(r.cut)).toBeCloseTo(400, 3);
    expect(area(r.etch)).toBeCloseTo(400, 3);
    // Stripes sit inside the scraped area and cover part of it.
    const s = area(r.stripes);
    expect(s).toBeGreaterThan(0);
    expect(s).toBeLessThan(400);
  });

  it('scales every region', () => {
    const r = patternRegions({ design, etched, sheet }, 0.5);
    expect(r.size).toEqual({ w: 150, h: 125 });
    expect(area(r.cut)).toBeCloseTo(100, 3);
    expect(area(r.etch)).toBeCloseTo(100, 3);
  });

  it('ignores etch that lies in a cut area', () => {
    const r = patternRegions({ design, etched: [{ outer: rect(50, 50, 20, 20), holes: [] }], sheet });
    expect(area(r.etch)).toBeCloseTo(0, 3);
  });
});

describe('toPatternSvg', () => {
  it('is in mm and has black cut and gray scrape fills', () => {
    const svg = toPatternSvg({ design, etched, sheet });
    expect(svg).toContain('width="300mm"');
    expect(svg).toContain('viewBox="0 0 300 250"');
    expect(svg).toContain('fill="#000000"');
    expect(svg).toContain('fill="#c4c4c4"');
  });
});

describe('tileLayout', () => {
  it('covers the whole pattern without gaps', () => {
    const size = { w: 300, h: 250 };
    for (const paper of ['letter', 'a4'] as const) {
      const t = tileLayout(size, paper);
      const covered = t.tiles.reduce((s, x) => s + x.w * x.h, 0);
      expect(covered).toBeCloseTo(size.w * size.h, 6);
      for (const tile of t.tiles) {
        expect(tile.w).toBeLessThanOrEqual(t.page.w - 2 * PAGE_MARGIN_MM + 1e-9);
        expect(tile.h).toBeLessThanOrEqual(t.page.h - 2 * PAGE_MARGIN_MM + 1e-9);
      }
    }
  });

  it('uses landscape when that needs fewer pages', () => {
    // 250 wide x 180 tall fits on one landscape Letter page but needs two portrait ones.
    const t = tileLayout({ w: 250, h: 180 }, 'letter');
    expect(t.page.w).toBeCloseTo(PAPER_SIZES_MM.letter.h, 6);
    expect(t.tiles).toHaveLength(1);
  });

  it('fits a small pattern on one page', () => {
    expect(tileLayout({ w: 100, h: 80 }, 'a4').tiles).toHaveLength(1);
  });
});

describe('toPatternPdf', () => {
  it('has an instruction page plus one page per tile, all at paper size', async () => {
    const { pdf, tilePages } = await toPatternPdf({ design, etched, sheet }, { paper: 'letter' });
    const doc = await PDFDocument.load(pdf);
    expect(tilePages).toBe(tileLayout(sheet, 'letter').tiles.length);
    expect(doc.getPageCount()).toBe(tilePages + 1);
    const { width, height } = doc.getPage(0).getSize();
    const paper = tileLayout(sheet, 'letter').page;
    expect(width).toBeCloseTo(paper.w * PT_PER_MM, 3);
    expect(height).toBeCloseTo(paper.h * PT_PER_MM, 3);
  });
});
