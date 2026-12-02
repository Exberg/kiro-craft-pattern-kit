import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { computeProvisional, History, replay } from '../src/index.js';
import type { MaterialPreset, Operation, Pt } from '../src/index.js';

const sheet = { w: 100, h: 100 };
const preset: MaterialPreset = {
  name: 'test',
  minFeatureWidthMm: 1,
  minBridgeWidthMm: 2,
  maxSheetMm: { w: 1000, h: 1000 },
  defaultBladeWidthMm: 0.5,
};

const ptArb: fc.Arbitrary<Pt> = fc.record({
  x: fc.double({ min: 0, max: sheet.w, noNaN: true, noDefaultInfinity: true }),
  y: fc.double({ min: 0, max: sheet.h, noNaN: true, noDefaultInfinity: true }),
});
const gougeArb: fc.Arbitrary<Operation> = fc
  .tuple(ptArb, fc.double({ min: 2, max: 30, noNaN: true }), fc.double({ min: 2, max: 30, noNaN: true }))
  .map(([p, w, h]) => ({
    type: 'gouge' as const,
    lasso: [p, { x: p.x + w, y: p.y }, { x: p.x + w, y: p.y + h }, { x: p.x, y: p.y + h }],
  }));
const bladeArb: fc.Arbitrary<Operation> = fc
  .tuple(fc.array(ptArb, { minLength: 2, maxLength: 5 }), fc.double({ min: 0.3, max: 3, noNaN: true }))
  .map(([path, hw]) => ({ type: 'blade' as const, path, halfWidths: path.map(() => hw) }));
// Closed blade loops, which usually produce islands and so exercise the bridge path.
const loopArb: fc.Arbitrary<Operation> = fc
  .tuple(ptArb, fc.double({ min: 8, max: 30, noNaN: true }), fc.double({ min: 0.3, max: 2, noNaN: true }))
  .map(([p, s, hw]) => {
    const path = [p, { x: p.x + s, y: p.y }, { x: p.x + s, y: p.y + s }, { x: p.x, y: p.y + s }, p];
    return { type: 'blade' as const, path, halfWidths: path.map(() => hw) };
  });
const cutArb = fc.oneof(gougeArb, bladeArb, loopArb);

describe('Feature: paper-cut-kit, Property 11: Preview matches commit and leaves the log untouched', () => {
  it('provisional design equals the committed replay and the log is unchanged', () => {
    /** **Validates: Requirements 14.1** */
    fc.assert(
      fc.property(fc.array(cutArb, { maxLength: 2 }), cutArb, (prior, candidate) => {
        const history = new History(sheet, preset.name);
        for (const op of prior) history.commit([op]);
        const logBefore = structuredClone(history.log());
        const designBefore = replay(history.log()).design;
        const designSnapshot = structuredClone(designBefore);

        const result = computeProvisional(designBefore, candidate, { sheet, preset });

        expect(history.log()).toEqual(logBefore);
        expect(designBefore).toEqual(designSnapshot);
        expect(result.ops[0]).toEqual(candidate);
        expect(result.ghostBridges).toHaveLength(result.ops.length - 1);
        expect(result.ghostBridges.length).toBeLessThanOrEqual(result.islands.length);

        history.commit(result.ops);
        expect(replay(history.log()).design).toEqual(result.design);
      }),
      { numRuns: 100 },
    );
  });
});
