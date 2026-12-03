import { describe, expect, it } from 'vitest';
import {
  PRESETS,
  closeStroke,
  pressureToHalfWidths,
  processStroke,
  rdp,
  resolveNonZero,
  type Pt,
} from '../../src/core/index.js';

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

  const circle = (fromDeg: number, toDeg: number, r = 10): Pt[] => {
    const pts: Pt[] = [];
    for (let d = fromDeg; d <= toDeg; d += 5) {
      pts.push({ x: r * Math.cos((d * Math.PI) / 180), y: r * Math.sin((d * Math.PI) / 180) });
    }
    return pts;
  };
  const ringArea = (r: Pt[]): number =>
    Math.abs(r.reduce((s, p, i) => s + p.x * r[(i + 1) % r.length]!.y - r[(i + 1) % r.length]!.x * p.y, 0)) / 2;

  it('closes a lasso that overshoots past its start and trims the tail', () => {
    const r = closeStroke(circle(0, 450), 1);
    expect(r.ok).toBe(true);
    if (r.ok) expect(ringArea(r.value.outer)).toBeCloseTo(Math.PI * 100, -1);
  });

  it('closes a lasso whose tail crosses its head away from the start', () => {
    // Starts outside the loop, loops around, and crosses the opening segment.
    const pts: Pt[] = [{ x: -20, y: 0 }, ...circle(180, 520), { x: -14, y: -5 }];
    const r = closeStroke(pts, 1);
    expect(r.ok).toBe(true);
    if (r.ok) expect(ringArea(r.value.outer)).toBeGreaterThan(250);
  });

  it('still rejects an open arc that never returns to its start', () => {
    expect(closeStroke(circle(0, 270), 3).ok).toBe(false);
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
    expect(lo).toBeCloseTo(p.defaultBladeWidthMm / 4);
    expect(hi).toBeCloseTo((3 * p.defaultBladeWidthMm) / 2);
  });
});
