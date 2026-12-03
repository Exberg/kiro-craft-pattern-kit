import { describe, expect, it } from 'vitest';
import { designArea, engine, foldedRegion, type Design } from '@paper-cut-kit/core';
import { foldSteps, introView } from '../src/sheet/fold-anim';
import { FOLD_MS, PAUSE_MS, frameAt, totalDuration } from '../src/sheet/fold-timing';
import { NIGHTS } from '../src/stages';

describe('fold-timing', () => {
  it('totals 3 folds at 700 ms with 250 ms pauses', () => {
    expect(totalDuration(3)).toBe(3 * FOLD_MS + 2 * PAUSE_MS);
    expect(totalDuration(3)).toBe(2600);
    expect(totalDuration(0)).toBe(0);
  });

  it('reports progress, pauses, and completion', () => {
    expect(frameAt(0, 3)).toMatchObject({ step: 0, t: 0, finished: 0, done: false });
    expect(frameAt(350, 3)).toMatchObject({ step: 0, t: 0.5, finished: 0 });
    expect(frameAt(800, 3)).toMatchObject({ step: 0, t: 1, finished: 1, done: false });
    expect(frameAt(950, 3)).toMatchObject({ step: 1, t: 0, finished: 1 });
    expect(frameAt(2600, 3)).toMatchObject({ step: 2, t: 1, finished: 3, done: true });
    expect(frameAt(99999, 3).done).toBe(true);
    expect(frameAt(-5, 3).t).toBe(0);
  });
});

describe('fold intro geometry', () => {
  const order = NIGHTS[1].orders[2];

  it('Night 2 Order 3 has three folds ending on the Order screen wedge', () => {
    expect(order.kind).toBe('eighth');
    const steps = foldSteps(order.kind, order.sheet);
    expect(steps).toHaveLength(3);

    const last = steps.length - 1;
    const end: Design = introView(steps, order.sheet, last, 1);
    const wedge: Design = [foldedRegion(order.kind, order.sheet)];
    const both = designArea(engine.intersect(end, wedge));
    expect(designArea(end)).toBeCloseTo(designArea(wedge), 3);
    expect(both).toBeCloseTo(designArea(wedge), 3);
  });

  it('starts as the flat sheet', () => {
    const steps = foldSteps(order.kind, order.sheet);
    expect(designArea(introView(steps, order.sheet, 0, 0))).toBeCloseTo(order.sheet.w * order.sheet.h, 3);
  });
});
