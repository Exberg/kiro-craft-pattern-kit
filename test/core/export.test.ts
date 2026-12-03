import { describe, expect, it } from 'vitest';
import {
  parseCuttingSvg,
  toCuttingSvg,
  toPreview,
} from '../../src/core/index.js';
import type { Design, Pt, SheetBox } from '../../src/core/index.js';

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
describe('toCuttingSvg', () => {
  it('uses mm units and one path per cut boundary', () => {
    const svg = toCuttingSvg(oneHole, sheet);
    expect(svg).toContain('width="100mm"');
    expect(svg).toContain('height="50mm"');
    expect(svg.match(/<path /g)).toHaveLength(1);
  });
  it('emits no paths when nothing is cut', () => {
    const svg = toCuttingSvg([{ outer: rect(0, 0, 100, 50), holes: [] }], sheet);
    expect(svg).not.toContain('<path');
  });
  it('round-trips through parseCuttingSvg', () => {
    const r = parseCuttingSvg(toCuttingSvg(oneHole, sheet));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.sheet).toEqual(sheet);
    expect(netArea(r.value.design)).toBeCloseTo(netArea(oneHole), 3);
    expect(r.value.design[0]!.holes).toHaveLength(1);
  });
});

describe('toPreview', () => {
  it('returns the design polygons in sheet mm', () => {
    const p = toPreview(oneHole);
    expect(p).toEqual(oneHole);
    expect(p[0]).not.toBe(oneHole[0]);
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
