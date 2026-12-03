import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseProgress, unlockedNights, type Progress } from '../src/game/progress';
import { NIGHTS } from '../src/stages';

const orderIds = NIGHTS.flatMap((n) => n.orders.map((o) => o.id));

const progressArb: fc.Arbitrary<Progress> = fc.record({
  version: fc.constant(1 as const),
  skin: fc.option(
    fc.base64String({ maxLength: 40 }).map((s) => `data:image/png;base64,${s}`),
    { nil: null },
  ),
  served: fc.uniqueArray(fc.constantFrom(...orderIds), { maxLength: 9 }),
  seenFolds: fc.uniqueArray(fc.constantFrom('half', 'quarter', 'eighth' as const), { maxLength: 3 }),
  tutorialDone: fc.boolean(),
}) as fc.Arbitrary<Progress>;

function isValid(p: Progress): boolean {
  return (
    p.version === 1 &&
    (p.skin === null || typeof p.skin === 'string') &&
    p.served.every((id) => orderIds.includes(id)) &&
    new Set(p.served).size === p.served.length &&
    p.seenFolds.every((k) => ['half', 'quarter', 'eighth'].includes(k)) &&
    typeof p.tutorialDone === 'boolean' &&
    unlockedNights(p)[0] === 1
  );
}

describe('Feature: paper-ghost-shop, Property 11: Progress round trip', () => {
  // **Validates: Requirements 4.2, 4.4, 16.2, 16.3**
  it('parseProgress(JSON.stringify(p)) equals p for valid p', () => {
    fc.assert(
      fc.property(progressArb, (p) => {
        expect(parseProgress(JSON.stringify(p))).toEqual(p);
      }),
      { numRuns: 200 },
    );
  });

  it('any string yields a valid Progress', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json(), fc.string().map((s) => JSON.stringify({ version: 1, served: [s] }))), (s) => {
        expect(isValid(parseProgress(s))).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});
