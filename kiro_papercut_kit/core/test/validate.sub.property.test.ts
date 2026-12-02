import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PRESETS, validate } from '../src/index.js';
import type { BridgeRecord, Design, SheetBox } from '../src/index.js';

const sheet: SheetBox = { w: 200, h: 200 };
const preset = PRESETS.paper;
const W = preset.minFeatureWidthMm;
const B = preset.minBridgeWidthMm;

const strip = (x: number, y: number, len: number, wid: number): Design => [
  {
    outer: [
      { x, y },
      { x: x + len, y },
      { x: x + len, y: y + wid },
      { x, y: y + wid },
    ],
    holes: [],
  },
];

// Long enough that area (len * wid) always exceeds the validator's 0.25 w^2 floor.
const lenArb = fc.double({ min: 10, max: 100, noNaN: true });
const posArb = fc.double({ min: 5, max: 90, noNaN: true });

describe('Feature: paper-cut-kit, Property 8: Sub-threshold features and bridges are reported', () => {
  /** **Validates: Requirements 11.3** */
  it('reports a thin-feature finding with measured width for every strip below Min_Feature_Width', () => {
    fc.assert(
      fc.property(
        posArb,
        posArb,
        lenArb,
        fc.double({ min: 0.1, max: W - 0.1, noNaN: true }),
        (x, y, len, wid) => {
          const r = validate(strip(x, y, len, wid), sheet, preset, []);
          const f = r.findings.filter((q) => q.kind === 'thin-feature');
          expect(f.length).toBeGreaterThanOrEqual(1);
          expect(f[0]!.limitMm).toBe(W);
          expect(f[0]!.measuredMm!).toBeGreaterThan(wid - 0.05);
          expect(f[0]!.measuredMm!).toBeLessThan(wid + 0.05);
        },
      ),
      { numRuns: 100 },
    );
  });

  /** **Validates: Requirements 11.3** */
  it('reports no thin-feature finding for strips at or above Min_Feature_Width', () => {
    fc.assert(
      fc.property(
        posArb,
        posArb,
        lenArb,
        fc.oneof(fc.constant(W), fc.double({ min: W + 0.05, max: 8, noNaN: true })),
        (x, y, len, wid) => {
          const r = validate(strip(x, y, len, wid), sheet, preset, []);
          expect(r.findings.filter((q) => q.kind === 'thin-feature')).toEqual([]);
        },
      ),
      { numRuns: 100 },
    );
  });

  /** **Validates: Requirements 11.4** */
  it('reports exactly the bridges narrower than Min_Bridge_Width, with measured width', () => {
    const bridgeArb = fc
      .tuple(
        fc.double({ min: 0, max: 100, noNaN: true }),
        fc.double({ min: 0, max: 100, noNaN: true }),
        fc.oneof(
          fc.constant(B),
          fc.double({ min: 0.05, max: 3, noNaN: true }),
        ),
      )
      .map(([x, y, widthMm]): BridgeRecord => ({ a: { x, y }, b: { x: x + 4, y }, widthMm }));

    fc.assert(
      fc.property(fc.array(bridgeArb, { maxLength: 10 }), (bridges) => {
        const design = strip(10, 10, 50, 50);
        const r = validate(design, sheet, preset, bridges);
        const narrow = r.findings.filter((q) => q.kind === 'narrow-bridge');
        const expected = bridges.filter((b) => b.widthMm < B - 1e-6);
        expect(narrow).toHaveLength(expected.length);
        expect(narrow.map((q) => q.measuredMm)).toEqual(expected.map((b) => b.widthMm));
        for (const q of narrow) expect(q.limitMm).toBe(B);
      }),
      { numRuns: 100 },
    );
  });
});
