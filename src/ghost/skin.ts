/** Ghost skins: 64 x 64 RGBA buffers, a paint mask, and a hue shift. Pure, no DOM. */

export const SKIN_SIZE = 64;

/** RGBA pixels, length SKIN_SIZE * SKIN_SIZE * 4. */
export type SkinPixels = Uint8ClampedArray;

/**
 * Which grid cells fall on the Ghost_Silhouette. A cell counts when the silhouette pixel at
 * its center has alpha >= 128. `silhouetteAlpha` holds RGBA data (w * h * 4); alpha is every
 * fourth byte. Returns SKIN_SIZE * SKIN_SIZE booleans, row-major.
 */
export function paintMask(silhouetteAlpha: Uint8ClampedArray, w: number, h: number): boolean[] {
  const mask: boolean[] = new Array<boolean>(SKIN_SIZE * SKIN_SIZE).fill(false);
  if (w <= 0 || h <= 0) return mask;
  for (let cy = 0; cy < SKIN_SIZE; cy++) {
    const py = Math.min(h - 1, Math.floor(((cy + 0.5) * h) / SKIN_SIZE));
    for (let cx = 0; cx < SKIN_SIZE; cx++) {
      const px = Math.min(w - 1, Math.floor(((cx + 0.5) * w) / SKIN_SIZE));
      mask[cy * SKIN_SIZE + cx] = (silhouetteAlpha[(py * w + px) * 4 + 3] ?? 0) >= 128;
    }
  }
  return mask;
}

/** Rotate hue by `deg` for every opaque pixel, keeping lightness and saturation. */
export function hueShift(skin: SkinPixels, deg: number): SkinPixels {
  const out = new Uint8ClampedArray(skin);
  const shift = (((deg % 360) + 360) % 360) / 360;
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    const [h, s, l] = rgbToHsl(out[i]! / 255, out[i + 1]! / 255, out[i + 2]! / 255);
    const [r, g, b] = hslToRgb((h + shift) % 1, s, l);
    out[i] = Math.round(r * 255);
    out[i + 1] = Math.round(g * 255);
    out[i + 2] = Math.round(b * 255);
  }
  return out;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d + 6) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h * 6;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const m = l - c / 2;
  let rgb: [number, number, number];
  if (hp < 1) rgb = [c, x, 0];
  else if (hp < 2) rgb = [x, c, 0];
  else if (hp < 3) rgb = [0, c, x];
  else if (hp < 4) rgb = [0, x, c];
  else if (hp < 5) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return [rgb[0] + m, rgb[1] + m, rgb[2] + m];
}
