import { describe, expect, it } from 'vitest';
import { SKIN_SIZE, hueShift, paintMask, type SkinPixels } from '../src/ghost/skin';

describe('paintMask', () => {
  it('marks cells whose center pixel has alpha >= 128', () => {
    // 128 x 128 silhouette: left half opaque (alpha 128), right half alpha 127.
    const w = 128;
    const h = 128;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) px[(y * w + x) * 4 + 3] = x < 64 ? 128 : 127;
    }
    const mask = paintMask(px, w, h);
    expect(mask).toHaveLength(SKIN_SIZE * SKIN_SIZE);
    expect(mask[0]).toBe(true);
    expect(mask[31]).toBe(true);
    expect(mask[32]).toBe(false);
    expect(mask[SKIN_SIZE * SKIN_SIZE - 1]).toBe(false);
    expect(mask.filter(Boolean)).toHaveLength(32 * SKIN_SIZE);
  });

  it('works when the silhouette is not 64 x 64 and not square', () => {
    const w = 10;
    const h = 5;
    const px = new Uint8ClampedArray(w * h * 4);
    px[(0 * w + 0) * 4 + 3] = 255;
    const mask = paintMask(px, w, h);
    expect(mask[0]).toBe(true);
    expect(mask[SKIN_SIZE - 1]).toBe(false);
  });
});

describe('hueShift', () => {
  const skinOf = (r: number, g: number, b: number, a: number): SkinPixels => {
    const s = new Uint8ClampedArray(SKIN_SIZE * SKIN_SIZE * 4);
    s.set([r, g, b, a], 0);
    return s;
  };

  it('turns pure red into pure green at 120 degrees', () => {
    const out = hueShift(skinOf(255, 0, 0, 255), 120);
    expect(Array.from(out.slice(0, 4))).toEqual([0, 255, 0, 255]);
  });

  it('leaves transparent pixels transparent and unchanged', () => {
    const skin = skinOf(255, 0, 0, 255);
    const out = hueShift(skin, 120);
    expect(Array.from(out.slice(4, 8))).toEqual([0, 0, 0, 0]);
  });

  it('does not mutate the input and keeps grey unchanged', () => {
    const skin = skinOf(100, 100, 100, 255);
    const out = hueShift(skin, 77);
    expect(Array.from(skin.slice(0, 4))).toEqual([100, 100, 100, 255]);
    expect(Array.from(out.slice(0, 4))).toEqual([100, 100, 100, 255]);
  });
});
