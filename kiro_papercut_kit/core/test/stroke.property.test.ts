import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { pressureToHalfWidths } from '../src/stroke.js';
import type { MaterialPreset } from '../src/presets.js';

const EPS = 1e-9;

const presetArb: fc.Arbitrary<MaterialPreset> = fc
  .record({
    minFeatureWidthMm: fc.double({ min: 0.1, max: 10, noNaN: true }),
    minBridgeWidthMm: fc.double({ min: 0.1, max: 10, noNaN: true }),
    defaultBladeWidthMm: fc.double({ min: 0.1, max: 5, noNaN: true }),
  })
  .map((r) => ({
    name: 'inline',
    maxSheetMm: { w: 400, h: 400 },
    ...r,
  }));

const pressuresArb = fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { maxLength: 50 });

describe('Stroke_Processor properties', () => {
  // Feature: paper-cut-kit, Property 10: Pressure maps into the allowed blade-width range
  // **Validates: Requirements 13.5**
  it('Feature: paper-cut-kit, Property 10: Pressure maps into the allowed blade-width range', () => {
    fc.assert(
      fc.property(pressuresArb, presetArb, (pressures, preset) => {
        const halves = pressureToHalfWidths(pressures, preset);
        expect(halves).toHaveLength(pressures.length);
        // The upper bound never falls below the lower bound (see pressureToHalfWidths).
        const lo = preset.minFeatureWidthMm;
        const hi = Math.max(lo, 3 * preset.defaultBladeWidthMm);
        for (const h of halves) {
          const width = 2 * h;
          expect(width).toBeGreaterThanOrEqual(lo - EPS);
          expect(width).toBeLessThanOrEqual(hi + EPS);
        }
      }),
      { numRuns: 100 },
    );
  });
});
