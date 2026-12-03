/** Guest_Ghost skins: seeded, pure, painted only where the mask is true. */
import { SKIN_SIZE, type SkinPixels } from './skin';

export type GuestStyle = 'dots' | 'stripes' | 'doodle' | 'rainbow';

type Rgb = readonly [number, number, number];

const PALETTE: readonly Rgb[] = [
  [255, 183, 178],
  [255, 218, 193],
  [255, 242, 170],
  [181, 234, 215],
  [170, 215, 250],
  [199, 206, 234],
  [226, 190, 240],
  [250, 190, 220],
];
const RAINBOW: readonly Rgb[] = [
  [255, 140, 140],
  [255, 190, 120],
  [255, 238, 130],
  [150, 225, 150],
  [140, 195, 250],
  [190, 160, 240],
];

/** mulberry32: returns floats in [0, 1). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Build a 64 x 64 skin in `style`. Cells outside `mask` stay fully transparent. */
export function guestSkin(style: GuestStyle, seed: number, mask: boolean[]): SkinPixels {
  const rand = mulberry32(seed);
  const pick = (list: readonly Rgb[]): Rgb => list[Math.floor(rand() * list.length)] as Rgb;
  const out = new Uint8ClampedArray(SKIN_SIZE * SKIN_SIZE * 4);
  const put = (x: number, y: number, c: Rgb): void => {
    if (x < 0 || y < 0 || x >= SKIN_SIZE || y >= SKIN_SIZE) return;
    const i = y * SKIN_SIZE + x;
    if (!mask[i]) return;
    out[i * 4] = c[0];
    out[i * 4 + 1] = c[1];
    out[i * 4 + 2] = c[2];
    out[i * 4 + 3] = 255;
  };
  const fill = (f: (x: number, y: number) => Rgb): void => {
    for (let y = 0; y < SKIN_SIZE; y++) for (let x = 0; x < SKIN_SIZE; x++) put(x, y, f(x, y));
  };

  const base = pick(PALETTE);
  if (style === 'dots') {
    const accent = pick(PALETTE);
    const period = 6 + Math.floor(rand() * 4);
    const r = 1.5 + rand() * 1.5;
    fill((x, y) => {
      const dx = (x % period) - period / 2 + 0.5;
      const dy = (y % period) - period / 2 + 0.5;
      return dx * dx + dy * dy <= r * r ? accent : base;
    });
  } else if (style === 'stripes') {
    const accent = pick(PALETTE);
    const width = 3 + Math.floor(rand() * 4);
    const diagonal = rand() < 0.5;
    fill((x, y) => (Math.floor((diagonal ? x + y : x) / width) % 2 === 0 ? base : accent));
  } else if (style === 'rainbow') {
    const bandH = 4 + Math.floor(rand() * 4);
    const offset = Math.floor(rand() * RAINBOW.length);
    fill((_x, y) => RAINBOW[(Math.floor(y / bandH) + offset) % RAINBOW.length] as Rgb);
  } else {
    fill(() => base);
    const strokes = 5 + Math.floor(rand() * 4);
    for (let s = 0; s < strokes; s++) {
      const color = pick(PALETTE.filter((c) => c !== base));
      let x = Math.floor(rand() * SKIN_SIZE);
      let y = Math.floor(rand() * SKIN_SIZE);
      let angle = rand() * Math.PI * 2;
      for (let step = 0; step < 40; step++) {
        put(Math.round(x), Math.round(y), color);
        angle += (rand() - 0.5) * 1.2;
        x += Math.cos(angle);
        y += Math.sin(angle);
      }
    }
  }
  return out;
}
