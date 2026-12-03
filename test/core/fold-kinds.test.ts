import { describe, expect, it } from 'vitest';
import {
  applyFold,
  foldLinesFor,
  foldedRegion,
  foldedView,
  replay,
  createLog,
  append,
  clipperEngine,
  initialFoldState,
  type FoldKind,
  type SheetBox,
} from '../../src/core/index.js';

function lines(kind: FoldKind, sheet: SheetBox) {
  const r = foldLinesFor(kind, sheet);
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

function fold(kind: FoldKind, sheet: SheetBox) {
  return lines(kind, sheet).reduce(applyFold, initialFoldState(sheet));
}

function bbox(kind: FoldKind, sheet: SheetBox) {
  const xs = foldedRegion(kind, sheet).outer.map((p) => p.x);
  const ys = foldedRegion(kind, sheet).outer.map((p) => p.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

describe('fold-kinds', () => {
  it.each([
    ['half', 2],
    ['quarter', 4],
    ['eighth', 8],
  ] as const)('%s folds produce %i layers', (kind, n) => {
    expect(fold(kind, { w: 200, h: 200 }).layers).toHaveLength(n);
  });

  it('half and quarter work on a 240 x 180 sheet', () => {
    const sheet = { w: 240, h: 180 };
    expect(fold('half', sheet).layers).toHaveLength(2);
    expect(fold('quarter', sheet).layers).toHaveLength(4);
    expect(bbox('half', sheet)).toEqual([120, 0, 240, 180]);
    expect(bbox('quarter', sheet)).toEqual([120, 90, 240, 180]);
  });

  it('folded regions on a 200 x 200 sheet', () => {
    const sheet = { w: 200, h: 200 };
    expect(bbox('half', sheet)).toEqual([100, 0, 200, 200]);
    expect(bbox('quarter', sheet)).toEqual([100, 100, 200, 200]);
    expect(foldedRegion('eighth', sheet).outer).toEqual([
      { x: 100, y: 100 },
      { x: 200, y: 200 },
      { x: 100, y: 200 },
    ]);
  });

  it('eighth on a non-square sheet is an error', () => {
    const r = foldLinesFor('eighth', { w: 240, h: 180 });
    expect(r.ok).toBe(false);
  });

  describe('foldedView', () => {
    const sheet = { w: 200, h: 200 };
    const full = [
      {
        outer: [
          { x: 0, y: 0 },
          { x: 200, y: 0 },
          { x: 200, y: 200 },
          { x: 0, y: 200 },
        ],
        holes: [],
      },
    ];
    const area = (d: { outer: { x: number; y: number }[]; holes: { x: number; y: number }[][] }[]) => {
      const ring = (r: { x: number; y: number }[]) =>
        Math.abs(r.reduce((a, p, i) => a + p.x * r[(i + 1) % r.length]!.y - r[(i + 1) % r.length]!.x * p.y, 0)) / 2;
      return d.reduce((a, p) => a + ring(p.outer) - p.holes.reduce((b, h) => b + ring(h), 0), 0);
    };

    it.each(['half', 'quarter', 'eighth'] as const)('uncut %s sheet equals foldedRegion', (kind) => {
      const view = foldedView(fold(kind, sheet), full);
      const region = [foldedRegion(kind, sheet)];
      expect(area(clipperEngine.difference(view, region)) + area(clipperEngine.difference(region, view))).toBeLessThan(1e-6);
      expect(area(view)).toBeCloseTo(area(region), 6);
    });

    it('one gouge shows as one hole in the folded view', () => {
      let log = createLog(sheet, 'paper');
      for (const line of lines('half', sheet)) log = append(log, { type: 'fold', line });
      const lasso = [
        { x: 140, y: 80 },
        { x: 160, y: 80 },
        { x: 160, y: 120 },
        { x: 140, y: 120 },
      ];
      log = append(log, { type: 'gouge', lasso });
      const r = replay(log);
      const view = foldedView(r.foldState, r.design);
      expect(view).toHaveLength(1);
      expect(view[0]!.holes).toHaveLength(1);
      expect(area(view)).toBeCloseTo(100 * 200 - 20 * 40, 6);
    });
  });
});
