import { describe, it } from 'vitest';
import fc from 'fast-check';
import { SCALE, toInt, toMm } from '../../src/core/index.js';

describe('Integer_Coordinates properties', () => {
  it('Feature: paper-cut-kit, Property 2: Integer coordinate round-trip is near-exact', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        (mm) => {
          const i = toInt(mm);
          const back = toMm(i);
          // mm -> int -> mm changes the value by at most one integer unit (1/SCALE mm).
          const unit = 1 / SCALE;
          const eps = 1e-9;
          if (Math.abs(back - mm) > unit + eps) return false;
          return toInt(back) === i;
        },
      ),
      { numRuns: 200 },
    );
  });
});
