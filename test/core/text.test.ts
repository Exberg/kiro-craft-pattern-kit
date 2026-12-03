import { describe, expect, it } from 'vitest';
import { TEXT_CHARSET, layoutText, type Pt } from '../../src/core/index.js';

const bounds = (strokes: Pt[][]) => {
  const pts = strokes.flat();
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};

describe('layoutText', () => {
  it('draws every capital letter and digit', () => {
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') expect(TEXT_CHARSET).toContain(ch);
  });

  it('centres the text and sizes it by cap height', () => {
    const b = bounds(layoutText('BOO', { center: { x: 150, y: 100 }, capHeightMm: 60 }));
    expect(b.y1 - b.y0).toBeCloseTo(60, 6);
    expect((b.x0 + b.x1) / 2).toBeCloseTo(150, 6);
    expect((b.y0 + b.y1) / 2).toBeCloseTo(100, 6);
  });

  it('shrinks to fit maxWidthMm', () => {
    const b = bounds(layoutText('HAPPY HALLOWEEN', { center: { x: 0, y: 0 }, capHeightMm: 60, maxWidthMm: 200 }));
    expect(b.x1 - b.x0).toBeLessThanOrEqual(200 + 1e-6);
    expect(b.y1 - b.y0).toBeLessThan(60);
  });

  it('draws lowercase as capitals and skips unknown characters', () => {
    const at = { center: { x: 0, y: 0 }, capHeightMm: 30 };
    expect(layoutText('boo', at)).toEqual(layoutText('BOO', at));
    expect(layoutText('~', at)).toEqual([]);
    expect(layoutText('', at)).toEqual([]);
  });

  it('returns open strokes of at least two points', () => {
    for (const s of layoutText('A1?', { center: { x: 0, y: 0 }, capHeightMm: 30 })) {
      expect(s.length).toBeGreaterThanOrEqual(2);
    }
  });
});
