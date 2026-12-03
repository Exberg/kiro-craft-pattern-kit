import { describe, expect, it } from 'vitest';
import { designArea } from '@paper-cut-kit/core';
import { parseTargetSvg, unfoldTarget } from '../src/sheet/targets';
import type { OrderDef } from '../src/stages';

const order = {
  id: '1-1',
  sheet: { w: 200, h: 200 },
  kind: 'half',
} as OrderDef;

describe('targets', () => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><path d="M130 80 L170 80 L170 120 L130 120 Z"/></svg>';

  it('parses a one-square SVG', () => {
    const r = parseTargetSvg(svg);
    expect(r.ok).toBe(true);
    if (r.ok) expect(designArea(r.value)).toBeCloseTo(1600, 3);
  });

  it('rejects SVG with no path', () => {
    expect(parseTargetSvg('<svg/>').ok).toBe(false);
  });

  it('unfolds a square on a half sheet into 2 holes', () => {
    const r = parseTargetSvg(svg);
    if (!r.ok) throw new Error(r.error);
    const design = unfoldTarget(order, r.value);
    expect(design).toHaveLength(1);
    expect(design[0]!.holes).toHaveLength(2);
    expect(designArea(design)).toBeCloseTo(200 * 200 - 2 * 1600, 3);
  });
});
