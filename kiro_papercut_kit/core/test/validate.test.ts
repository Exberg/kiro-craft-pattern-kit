import { describe, expect, it } from 'vitest';
import { PRESETS, validate } from '../src/index.js';
import type { Design, SheetBox } from '../src/index.js';

const rect = (x: number, y: number, w: number, h: number): Design => [
  {
    outer: [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ],
    holes: [],
  },
];
const sheet: SheetBox = { w: 100, h: 100 };

describe('validate', () => {
  it('passes a clean single-piece design', () => {
    const r = validate(rect(10, 10, 50, 50), sheet, PRESETS.paper, []);
    expect(r).toEqual({ pieceCount: 1, passing: true, findings: [] });
  });

  it('reports islands with location and fails', () => {
    const d = [...rect(10, 10, 30, 30), ...rect(60, 60, 20, 20)];
    const r = validate(d, sheet, PRESETS.paper, []);
    expect(r.pieceCount).toBe(2);
    expect(r.passing).toBe(false);
    expect(r.findings.filter((f) => f.kind === 'island')).toHaveLength(1);
  });

  it('fails a 0.5 mm sliver under paper with measured width', () => {
    const r = validate(rect(10, 10, 40, 0.5), sheet, PRESETS.paper, []);
    expect(r.passing).toBe(false);
    const f = r.findings.find((x) => x.kind === 'thin-feature')!;
    expect(f.limitMm).toBe(0.8);
    expect(f.measuredMm).toBeGreaterThan(0.4);
    expect(f.measuredMm).toBeLessThan(0.6);
  });

  it('fails a narrow bridge record', () => {
    const r = validate(rect(10, 10, 50, 50), sheet, PRESETS.paper, [
      { a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, widthMm: 0.4 },
    ]);
    expect(r.passing).toBe(false);
    expect(r.findings).toEqual([
      { kind: 'narrow-bridge', location: { x: 2, y: 0 }, measuredMm: 0.4, limitMm: 1.0 },
    ]);
  });

  it('fails an oversized sheet with dimensions and limit', () => {
    const r = validate(rect(10, 10, 50, 50), { w: 400, h: 100 }, PRESETS.paper, []);
    expect(r.passing).toBe(false);
    const f = r.findings.find((x) => x.kind === 'sheet-size')!;
    expect(f.measuredMm).toBe(400);
    expect(f.limitMm).toBe(297);
  });

  it('a custom preset changes the outcome', () => {
    const d = rect(10, 10, 40, 2);
    expect(validate(d, sheet, PRESETS.paper, []).passing).toBe(true);
    const strict = { ...PRESETS.paper, name: 'strict', minFeatureWidthMm: 3 };
    expect(validate(d, sheet, strict, []).passing).toBe(false);
  });
});
