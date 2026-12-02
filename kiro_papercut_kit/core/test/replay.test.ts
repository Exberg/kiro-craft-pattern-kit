import { describe, expect, it } from 'vitest';
import { History, replay, type Design, type Operation, type Ring } from '../src/index.js';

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
const bridge: Operation = { type: 'bridge', a: { x: 0, y: 50 }, b: { x: 10, y: 50 }, widthMm: 2 };

describe('History + replay', () => {
  it('empty log replays to the full sheet', () => {
    expect(area(replay(new History(sheet, 'paper').log()).design)).toBeCloseTo(10000, 3);
  });

  it('undo removes a whole Commit_Group and redo restores it', () => {
    const h = new History(sheet, 'paper');
    h.commit([gouge(40, 40, 10)]);
    h.commit([gouge(10, 10, 10), bridge]);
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
