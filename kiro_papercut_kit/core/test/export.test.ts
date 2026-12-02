import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  parseCuttingSvg,
  toCuttingSvg,
  toPreview,
  toPrintablePdf,
  toPrintableSvg,
} from '../src/index.js';
import type { Design, Pt, SheetBox } from '../src/index.js';

const rect = (x: number, y: number, w: number, h: number): Pt[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];
const sheet: SheetBox = { w: 100, h: 50 };
const area = (r: Pt[]): number => {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i]!;
    const q = r[(i + 1) % r.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
};
const netArea = (d: Design): number =>
  d.reduce((s, p) => s + area(p.outer) - p.holes.reduce((h, r) => h + area(r), 0), 0);

const oneHole: Design = [{ outer: rect(0, 0, 100, 50), holes: [rect(10, 10, 20, 20)] }];
const twoPiece: Design = [
  { outer: rect(0, 0, 40, 50), holes: [] },
  { outer: rect(60, 0, 40, 50), holes: [] },
];

describe('toCuttingSvg', () => {
  it('uses mm units and one path per cut boundary', () => {
    const { svg, warning } = toCuttingSvg(oneHole, sheet);
    expect(svg).toContain('width="100mm"');
    expect(svg).toContain('height="50mm"');
    expect(svg.match(/<path /g)).toHaveLength(1);
    expect(warning).toBeUndefined();
  });
  it('emits no paths when nothing is cut', () => {
    const { svg } = toCuttingSvg([{ outer: rect(0, 0, 100, 50), holes: [] }], sheet);
    expect(svg).not.toContain('<path');
  });
  it('round-trips through parseCuttingSvg', () => {
    const r = parseCuttingSvg(toCuttingSvg(oneHole, sheet).svg);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.sheet).toEqual(sheet);
    expect(netArea(r.value.design)).toBeCloseTo(netArea(oneHole), 3);
    expect(r.value.design[0]!.holes).toHaveLength(1);
  });
});

describe('toPrintableSvg', () => {
  it('fills solids, uses even-odd, and is 1:1 mm', () => {
    const { svg } = toPrintableSvg(oneHole, sheet);
    expect(svg).toContain('width="100mm"');
    expect(svg).toContain('viewBox="0 0 100 50"');
    expect(svg).toContain('fill="#000000"');
    expect(svg).toContain('fill-rule="evenodd"');
    expect(svg.match(/M/g)).toHaveLength(2); // outer + hole subpaths
  });
});

describe('toPrintablePdf', () => {
  it('has a page sized mm x 72 / 25.4 points', async () => {
    const { pdf, warning } = await toPrintablePdf(oneHole, sheet);
    const doc = await PDFDocument.load(pdf);
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBeCloseTo((100 * 72) / 25.4, 3);
    expect(height).toBeCloseTo((50 * 72) / 25.4, 3);
    expect(warning).toBeUndefined();
  });
});

describe('toPreview', () => {
  it('returns the design polygons in sheet mm', () => {
    const p = toPreview(oneHole);
    expect(p).toEqual(oneHole);
    expect(p[0]).not.toBe(oneHole[0]);
  });
});

describe('multi-piece warning', () => {
  it('every exporter reports the island count', async () => {
    expect(toCuttingSvg(twoPiece, sheet).warning).toMatch(/1 island/);
    expect(toPrintableSvg(twoPiece, sheet).warning).toMatch(/1 island/);
    expect((await toPrintablePdf(twoPiece, sheet)).warning).toMatch(/1 island/);
  });
});

describe('parseCuttingSvg errors', () => {
  it('rejects a missing root', () => {
    const r = parseCuttingSvg('<div/>');
    expect(r.ok).toBe(false);
  });
  it('rejects non-mm units', () => {
    const r = parseCuttingSvg('<svg width="100px" height="50mm"></svg>');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('width');
  });
  it('names the path index and character offset', () => {
    const markup = '<svg width="10mm" height="10mm"><path d="M0 0L1 1L0 1Z"/><path d="M0 0L1 x"/></svg>';
    const r = parseCuttingSvg(markup);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toContain('Path 1');
    expect(markup[r.offset]).toBe('x');
  });
});
