import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { validate } from '../src/index.js';
import type { BridgeRecord, Design, MaterialPreset, Polygon, Pt } from '../src/index.js';

const rectRing = (x: number, y: number, w: number, h: number): Pt[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

const CELL = 50;

const presetArb: fc.Arbitrary<MaterialPreset> = fc.record({
  name: fc.constant('inline'),
  minFeatureWidthMm: fc.double({ min: 0.5, max: 4, noNaN: true }),
  minBridgeWidthMm: fc.double({ min: 0.5, max: 4, noNaN: true }),
  maxSheetMm: fc.record({
    w: fc.integer({ min: 150, max: 300 }),
    h: fc.integer({ min: 150, max: 300 }),
  }),
  defaultBladeWidthMm: fc.constant(0.5),
});

// Rectangles in separate grid cells (so they stay disjoint). Sizes span below and above typical limits,
// so some designs are clean and some are not.
const rectArb = fc.record({
  w: fc.double({ min: 0.3, max: 30, noNaN: true }),
  h: fc.double({ min: 8, max: 30, noNaN: true }),
});

const designArb: fc.Arbitrary<Design> = fc
  .array(rectArb, { minLength: 0, maxLength: 3 })
  .map((rects) =>
    rects.map((r, i): Polygon => ({
      outer: rectRing(10 + (i % 3) * CELL, 10, r.w, r.h),
      holes: [],
    })),
  );

const bridgeArb: fc.Arbitrary<BridgeRecord> = fc.record({
  a: fc.record({ x: fc.integer({ min: 0, max: 100 }), y: fc.integer({ min: 0, max: 100 }) }),
  b: fc.record({ x: fc.integer({ min: 0, max: 100 }), y: fc.integer({ min: 0, max: 100 }) }),
  widthMm: fc.double({ min: 0.2, max: 6, noNaN: true }),
});

const sheetArb = fc.record({
  w: fc.integer({ min: 150, max: 320 }),
  h: fc.integer({ min: 150, max: 320 }),
});

describe('Validator passing-condition property', () => {
  // Feature: paper-cut-kit, Property 9: A report passes exactly when the Design is clean
  // **Validates: Requirements 11.6**
  it('Feature: paper-cut-kit, Property 9: report passes exactly when pieceCount is 1 and there are no findings', () => {
    let passed = 0;
    let failed = 0;
    fc.assert(
      fc.property(
        designArb,
        sheetArb,
        presetArb,
        fc.array(bridgeArb, { maxLength: 2 }),
        (design, sheet, preset, bridges) => {
          const report = validate(design, sheet, preset, bridges);
          expect(report.passing).toBe(report.pieceCount === 1 && report.findings.length === 0);
          if (report.passing) passed++;
          else failed++;
        },
      ),
      {
        numRuns: 100,
        // Pin one clean design and one two-piece design so both outcomes are always exercised.
        examples: [
          [
            [{ outer: rectRing(10, 10, 20, 20), holes: [] }],
            { w: 200, h: 200 },
            { name: 'inline', minFeatureWidthMm: 1, minBridgeWidthMm: 1, maxSheetMm: { w: 300, h: 300 }, defaultBladeWidthMm: 0.5 },
            [],
          ],
          [
            [
              { outer: rectRing(10, 10, 20, 20), holes: [] },
              { outer: rectRing(60, 10, 20, 20), holes: [] },
            ],
            { w: 200, h: 200 },
            { name: 'inline', minFeatureWidthMm: 1, minBridgeWidthMm: 1, maxSheetMm: { w: 300, h: 300 }, defaultBladeWidthMm: 0.5 },
            [],
          ],
        ],
      },
    );
    // Both outcomes must be exercised, otherwise the property is vacuous in one direction.
    expect(passed).toBeGreaterThan(0);
    expect(failed).toBeGreaterThan(0);
  });
});
