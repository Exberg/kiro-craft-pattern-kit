import { describe, expect, it } from 'vitest';
import { History, applyOperation, initialState, replay, type Design, type Operation, type Pt, type Ring } from '../../src/core/index.js';

const sheet = { w: 100, h: 100 };
const ringArea = (r: Ring): number => {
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
const gouge = (x: number, y: number, s: number): Operation => ({
  type: 'gouge',
  lasso: [
    { x, y },
    { x: x + s, y },
    { x: x + s, y: y + s },
    { x, y: y + s },
  ],
});
const etch: Operation = { type: 'etch', path: [{ x: 20, y: 50 }, { x: 80, y: 50 }], halfWidths: [2, 2] };

describe('History + replay', () => {
  it('empty log replays to the full sheet', () => {
    expect(area(replay(new History(sheet, 'paper').log()).design)).toBeCloseTo(10000, 3);
  });

  it('undo removes a whole Commit_Group and redo restores it', () => {
    const h = new History(sheet, 'paper');
    h.commit([gouge(40, 40, 10)]);
    h.commit([gouge(10, 10, 10), etch]);
    const full = area(replay(h.log()).design);
    expect(h.undo()).toBe(true);
    expect(h.log().ops).toHaveLength(1);
    expect(area(replay(h.log()).design)).toBeCloseTo(9900, 3);
    expect(h.redo()).toBe(true);
    expect(h.log().ops).toHaveLength(3);
    expect(area(replay(h.log()).design)).toBeCloseTo(full, 3);
  });

  it('a new commit clears the redo stack', () => {
    const h = new History(sheet, 'paper');
    h.commit([gouge(40, 40, 10)]);
    h.undo();
    h.commit([gouge(10, 10, 10)]);
    expect(h.canRedo()).toBe(false);
    expect(h.redo()).toBe(false);
  });

  it('a cut after unfold applies to the flat sheet only', () => {
    const fold: Operation = { type: 'fold', line: { a: { x: 50, y: 0 }, b: { x: 50, y: 100 } } };
    const h = new History(sheet, 'paper');
    h.commit([fold]);
    h.commit([{ type: 'unfold' }]);
    h.commit([gouge(60, 40, 10)]);
    const r = replay(h.log());
    expect(area(r.design)).toBeCloseTo(9900, 3);
    expect(r.foldState.layers).toHaveLength(1);
    expect(r.foldState.stack).toHaveLength(0);
  });

  it('a cut while folded is mirrored across the fold line', () => {
    const h = new History(sheet, 'paper');
    h.commit([{ type: 'fold', line: { a: { x: 50, y: 0 }, b: { x: 50, y: 100 } } }]);
    h.commit([gouge(10, 40, 10)]);
    expect(area(replay(h.log()).design)).toBeCloseTo(9800, 3);
  });
});

const circle = (cx: number, cy: number, r: number, n = 48): Pt[] =>
  Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    return { x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) };
  });

/** A closed blade loop: a ring cut that surrounds a disc. */
const ringCut = (cx: number, cy: number, r: number): Operation => {
  const path = [...circle(cx, cy, r), circle(cx, cy, r)[0]!];
  return { type: 'blade', path, halfWidths: path.map(() => 0.5) };
};

describe('loose pieces fall out', () => {
  it('a closed blade loop drops the disc it surrounds', () => {
    const r = applyOperation(initialState(sheet), ringCut(50, 50, 20), sheet);
    expect(r.dropped).toHaveLength(1);
    // The whole disc, not just the 1 mm line, is gone.
    expect(area(r.design)).toBeCloseTo(10000 - Math.PI * 20.5 * 20.5, -1);
    expect(r.design).toHaveLength(1);
    expect(r.design[0]!.holes).toHaveLength(1);
  });

  it('a cut that splits the sheet keeps both halves, since both reach the edge', () => {
    const op: Operation = { type: 'blade', path: [{ x: 50, y: -5 }, { x: 50, y: 105 }], halfWidths: [0.5, 0.5] };
    const r = applyOperation(initialState(sheet), op, sheet);
    expect(r.dropped).toHaveLength(0);
    expect(r.design).toHaveLength(2);
  });

  it('an open cut drops nothing', () => {
    const op: Operation = { type: 'blade', path: [{ x: 20, y: 20 }, { x: 60, y: 60 }], halfWidths: [0.5, 0.5] };
    expect(applyOperation(initialState(sheet), op, sheet).dropped).toHaveLength(0);
  });
});

describe('etch', () => {
  it('scrapes without removing material, so a closed etch loop drops nothing', () => {
    const path = [...circle(50, 50, 20), circle(50, 50, 20)[0]!];
    const r = applyOperation(initialState(sheet), { type: 'etch', path, halfWidths: path.map(() => 2) }, sheet);
    expect(area(r.design)).toBeCloseTo(10000, 3);
    expect(r.dropped).toHaveLength(0);
    expect(area(r.etched)).toBeGreaterThan(400);
  });

  it('etched surface on a piece that falls out goes with it', () => {
    let s = initialState(sheet);
    s = applyOperation(s, { type: 'etch', path: [{ x: 45, y: 50 }, { x: 55, y: 50 }], halfWidths: [2, 2] }, sheet);
    expect(area(s.etched)).toBeGreaterThan(0);
    s = applyOperation(s, ringCut(50, 50, 20), sheet);
    expect(s.etched).toEqual([]);
  });

  it('etching inside a hole has no effect', () => {
    let s = applyOperation(initialState(sheet), gouge(40, 40, 20), sheet);
    s = applyOperation(s, { type: 'etch', path: [{ x: 45, y: 50 }, { x: 55, y: 50 }], halfWidths: [2, 2] }, sheet);
    expect(area(s.etched)).toBeCloseTo(0, 3);
  });
});
