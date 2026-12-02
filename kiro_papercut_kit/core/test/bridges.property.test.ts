import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { addBridges, detectIslands } from '../src/index.js';
import type { Design, MaterialPreset, Polygon, Pt } from '../src/index.js';

const rectRing = (x: number, y: number, w: number, h: number): Pt[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

const sheet = { w: 400, h: 200 };
const CELL = 30;

interface IslandSpec {
  w: number;
  h: number;
  ox: number;
  oy: number;
}

const islandArb: fc.Arbitrary<IslandSpec> = fc.record({
  w: fc.integer({ min: 4, max: 20 }),
  h: fc.integer({ min: 4, max: 20 }),
  ox: fc.integer({ min: 0, max: 8 }),
  oy: fc.integer({ min: 0, max: 8 }),
});

const presetArb: fc.Arbitrary<MaterialPreset> = fc.integer({ min: 1, max: 4 }).map((bridge) => ({
  name: 'inline',
  minFeatureWidthMm: 1,
  minBridgeWidthMm: bridge,
  maxSheetMm: { w: sheet.w, h: sheet.h },
  defaultBladeWidthMm: 0.5,
}));

/**
 * A large main solid at the left and small islands in separate grid cells to its right.
 * Every island has room to be bridged inside the sheet, and the main solid is the largest.
 */
function build(specs: IslandSpec[]): Design {
  const main: Polygon = { outer: rectRing(10, 10, 60, 60), holes: [] };
  const islands = specs.map((s, i): Polygon => {
    const x = 90 + (i % 5) * CELL + s.ox;
    const y = 10 + Math.floor(i / 5) * CELL + s.oy;
    return { outer: rectRing(x, y, s.w, s.h), holes: [] };
  });
  return [main, ...islands];
}

describe('Bridge insertion properties', () => {
  // Feature: paper-cut-kit, Property 7: Bridge insertion reconnects with valid widths
  // **Validates: Requirements 10.2, 10.3, 24.2**
  it('Feature: paper-cut-kit, Property 7: bridge insertion reconnects with valid widths', () => {
    fc.assert(
      fc.property(fc.array(islandArb, { minLength: 1, maxLength: 8 }), presetArb, (specs, preset) => {
        const design = build(specs);
        expect(detectIslands(design).islands).toHaveLength(specs.length);

        const r = addBridges(design, sheet, preset);
        expect(r.ok).toBe(true);
        if (!r.ok) return;

        expect(detectIslands(r.value.design).islands).toHaveLength(0);
        // A strip may swallow a neighbouring island, so at most one bridge per island.
        expect(r.value.ops.length).toBeGreaterThanOrEqual(1);
        expect(r.value.ops.length).toBeLessThanOrEqual(specs.length);
        for (const op of r.value.ops) {
          expect(op.type).toBe('bridge');
          expect(op.widthMm).toBeGreaterThanOrEqual(preset.minBridgeWidthMm);
        }
      }),
      { numRuns: 100 },
    );
  });
});
