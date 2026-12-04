import { describe, expect, it } from 'vitest';
import {
  designArea,
  engine,
  foldedRegion,
  matchScore,
  foldLinesFor,
  PRESETS,
  replay,
  SCHEMA_VERSION,
  removedRegion,
  type Design,
  type Operation,
} from '../src/core';
import { targetSvg } from '../src/sheet/target-assets';
import { parseTargetSvg, unfoldTarget } from '../src/sheet/targets';
import { NIGHTS } from '../src/stages';

const LAYERS = { half: 2, quarter: 4, eighth: 8 } as const;

describe.each(NIGHTS.flatMap((n) => n.orders.map((o) => [n, o] as const)))('Order $1.id', (night, order) => {
  const parsed = parseTargetSvg(targetSvg(order.id));

  it('parses to a non-empty target', () => {
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(designArea(parsed.value)).toBeGreaterThan(0);
  });

  it('sheet fits the paper preset', () => {
    expect(order.sheet.w).toBeLessThanOrEqual(PRESETS.paper.maxSheetMm.w);
    expect(order.sheet.h).toBeLessThanOrEqual(PRESETS.paper.maxSheetMm.h);
  });

  it('viewBox is the full sheet', () => {
    expect(targetSvg(order.id)).toContain(`viewBox="0 0 ${order.sheet.w} ${order.sheet.h}"`);
  });

  it('target lies inside the folded region', () => {
    if (!parsed.ok) throw new Error(parsed.error);
    const outside = engine.difference(parsed.value, [foldedRegion(order.kind, order.sheet)]);
    expect(designArea(outside)).toBeLessThan(1e-3);
  });

  it('unfolds into one piece with nothing dropped', () => {
    if (!parsed.ok) throw new Error(parsed.error);
    const design = unfoldTarget(order, parsed.value);
    expect(design).toHaveLength(1);
    const expected = order.sheet.w * order.sheet.h - LAYERS[order.kind] * designArea(parsed.value);
    expect(designArea(design)).toBeCloseTo(expected, 1);
  });

  // Note: this drives core `replay` directly. It can switch to OrderSession (task 7.1) once that exists.
  it('scores at least 0.99 when the target is gouged through the real fold path', () => {
    if (!parsed.ok) throw new Error(parsed.error);
    const lines = foldLinesFor(order.kind, order.sheet);
    if (!lines.ok) throw new Error(lines.error);
    const ops: Operation[] = [
      ...lines.value.map((line): Operation => ({ type: 'fold', line })),
      ...parsed.value.map((poly): Operation => ({ type: 'gouge', lasso: poly.outer })),
    ];
    const played = replay({ schemaVersion: SCHEMA_VERSION, sheet: order.sheet, presetName: 'paper', ops }).design;
    const expected = removedRegion(unfoldTarget(order, parsed.value), order.sheet);
    expect(matchScore(removedRegion(played, order.sheet), expected)).toBeGreaterThanOrEqual(0.99);
  });

  if (night.stringStripMm) {
    it('stays out of the string strip', () => {
      if (!parsed.ok) throw new Error(parsed.error);
      const strip: Design = [
        {
          outer: [
            { x: 0, y: 0 },
            { x: order.sheet.w, y: 0 },
            { x: order.sheet.w, y: night.stringStripMm! },
            { x: 0, y: night.stringStripMm! },
          ],
          holes: [],
        },
      ];
      const design = unfoldTarget(order, parsed.value);
      expect(designArea(engine.intersect(removedRegion(design, order.sheet), strip))).toBeLessThan(1e-3);
    });
  }
});
