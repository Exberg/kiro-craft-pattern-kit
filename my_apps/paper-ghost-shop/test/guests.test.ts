import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { guestSkin, type GuestStyle } from '../src/ghost/guests';
import { SKIN_SIZE } from '../src/ghost/skin';

const STYLES: GuestStyle[] = ['dots', 'stripes', 'doodle', 'rainbow'];
const N = SKIN_SIZE * SKIN_SIZE;
const discMask = (): boolean[] =>
  Array.from({ length: N }, (_, i) => {
    const x = (i % SKIN_SIZE) - 32;
    const y = Math.floor(i / SKIN_SIZE) - 32;
    return x * x + y * y < 600;
  });

function outsideMaskPainted(px: Uint8ClampedArray, mask: boolean[]): boolean {
  return mask.some((m, i) => !m && [0, 1, 2, 3].some((k) => px[i * 4 + k] !== 0));
}

describe('guestSkin', () => {
  const mask = discMask();
  it.each(STYLES)('%s: same arguments give equal pixels', (style) => {
    expect(Array.from(guestSkin(style, 7, mask))).toEqual(Array.from(guestSkin(style, 7, mask)));
  });
  it.each(STYLES)('%s: paints opaque pixels inside the mask only', (style) => {
    const px = guestSkin(style, 3, mask);
    expect(px.length).toBe(N * 4);
    expect(outsideMaskPainted(px, mask)).toBe(false);
    mask.forEach((m, i) => {
      if (m) expect(px[i * 4 + 3]).toBe(255);
    });
  });
  it.each(STYLES)('%s: different seeds differ', (style) => {
    expect(Array.from(guestSkin(style, 1, mask))).not.toEqual(Array.from(guestSkin(style, 2, mask)));
  });
});

describe('Property 9: guest skins are deterministic and stay inside the mask', () => {
  // Feature: paper-ghost-shop, Property 9
  // **Validates: Requirements 13.6, 18.3**
  it('holds for any style, seed, and mask', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...STYLES),
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.array(fc.boolean(), { minLength: N, maxLength: N }),
        (style, seed, mask) => {
          const a = guestSkin(style, seed, mask);
          const b = guestSkin(style, seed, mask);
          expect(Array.from(a)).toEqual(Array.from(b));
          expect(outsideMaskPainted(a, mask)).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });
});
