import { describe, expect, it } from 'vitest';
import { bobOffset, stepDrifters } from '../src/ghost/drift';
import { STAGE_H, STAGE_W } from '../src/screens/context';
import { initialDrifters } from '../src/screens/wall';

describe('Ghost_Wall drifters', () => {
  it.each([9, 10])('keeps %i ghosts inside the stage for a simulated minute', (count) => {
    let ds = initialDrifters(count);
    expect(ds).toHaveLength(count);
    const bounds = { w: STAGE_W, h: STAGE_H };
    for (let t = 0; t <= 60_000; t += 16) {
      ds = stepDrifters(ds, 16, bounds);
      for (const d of ds) {
        const y = d.y + bobOffset(d, t);
        expect(d.x).toBeGreaterThanOrEqual(0);
        expect(d.x + d.size).toBeLessThanOrEqual(STAGE_W);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y + d.size).toBeLessThanOrEqual(STAGE_H);
      }
    }
  });
});
