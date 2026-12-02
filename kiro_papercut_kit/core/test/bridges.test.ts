import { describe, expect, it } from 'vitest';
import { addBridges, detectIslands, shortestSegment } from '../src/index.js';
import type { MaterialPreset, Polygon, Pt } from '../src/index.js';

const preset: MaterialPreset = {
  name: 'test',
  minFeatureWidthMm: 1,
  minBridgeWidthMm: 2,
  maxSheetMm: { w: 1000, h: 1000 },
  defaultBladeWidthMm: 0.5,
};
const rect = (x: number, y: number, w: number, h: number): Pt[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];
const box = (x: number, y: number, w: number, h: number): Polygon => ({ outer: rect(x, y, w, h), holes: [] });
const sheet = { w: 100, h: 100 };

describe('shortestSegment', () => {
  it('finds the gap between two squares', () => {
    const s = shortestSegment([rect(0, 0, 10, 10)], [rect(15, 2, 10, 10)])!;
    expect(s.length).toBeCloseTo(5);
    expect(Math.abs(s.a.x - s.b.x)).toBeCloseTo(5);
  });
});

describe('addBridges', () => {
  it('connects one island', () => {
    const r = addBridges([box(10, 10, 30, 30), box(45, 20, 6, 6)], sheet, preset);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.ops).toHaveLength(1);
    expect(r.value.ops[0]).toMatchObject({ type: 'bridge', widthMm: 2 });
    expect(detectIslands(r.value.design).islands).toHaveLength(0);
  });

  it('connects three islands, growing the connected set', () => {
    const d = [box(10, 10, 30, 30), box(45, 10, 6, 6), box(56, 10, 6, 6), box(67, 10, 6, 6)];
    const r = addBridges(d, sheet, preset);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.ops).toHaveLength(3);
    expect(detectIslands(r.value.design).islands).toHaveLength(0);
  });

  it('returns the design unchanged when there are no islands', () => {
    const d = [box(10, 10, 30, 30)];
    const r = addBridges(d, sheet, preset);
    expect(r).toEqual({ ok: true, value: { design: d, ops: [] } });
  });

  it('errors when the island cannot be reached inside the sheet', () => {
    const wide = { ...preset, minBridgeWidthMm: 10 };
    // Island hugs the sheet's top edge; a 10 mm strip toward the main piece spills outside.
    const d = [box(0, 0, 30, 30), box(40, 0, 4, 4)];
    const r = addBridges(d, sheet, wide);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.islands).toHaveLength(1);
    expect(r.islands[0]!.x).toBeCloseTo(42);
    expect(r.error).toContain('42.00');
  });
});
