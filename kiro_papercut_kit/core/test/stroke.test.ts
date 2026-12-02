import { describe, expect, it } from 'vitest';
import {
  PRESETS,
  closeStroke,
  pressureToHalfWidths,
  processStroke,
  rdp,
  resolveNonZero,
  type Pt,
} from '../src/index.js';

describe('stroke processor', () => {
  it('simplifies a straight noisy line', () => {
    const pts: Pt[] = [];
    for (let i = 0; i <= 50; i++) pts.push({ x: i, y: i % 2 === 0 ? 0.05 : -0.05 });
    const s = rdp(pts, 0.3);
    expect(s).toHaveLength(2);
    expect(s[0]).toEqual(pts[0]);
    expect(s[1]).toEqual(pts[50]);
    const smooth = processStroke(pts, 'blade');
    expect(smooth.length).toBeLessThan(pts.length);
    expect(smooth[0]).toEqual(pts[0]);
  });

  const lasso = (gap: number): Pt[] => [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
    { x: 0, y: gap },
  ];

  it('closes a lasso whose end is inside the closing distance', () => {
    const r = closeStroke(lasso(2), 3);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.outer.length).toBeGreaterThanOrEqual(3);
  });

  it('fails to close a lasso whose end is outside the closing distance', () => {
    const r = closeStroke(lasso(5), 3);
    expect(r.ok).toBe(false);
  });

  it('resolves a figure-eight into two simple polygons under NonZero', () => {
    // Bowtie: edges cross at (10, 10); the two lobes wind in opposite directions.
    const eight: Pt[] = [
      { x: 0, y: 0 },
      { x: 20, y: 20 },
      { x: 20, y: 0 },
      { x: 0, y: 20 },
    ];
    const d = resolveNonZero(eight);
    expect(d).toHaveLength(2);
    for (const poly of d) expect(poly.holes).toHaveLength(0);
  });

  it('maps pressure endpoints to the width range bounds, halved', () => {
    const p = PRESETS.cardstock;
    const [lo, hi] = pressureToHalfWidths([0, 1], p);
    expect(lo).toBeCloseTo(p.minFeatureWidthMm / 2);
    expect(hi).toBeCloseTo((3 * p.defaultBladeWidthMm) / 2);
  });
});
