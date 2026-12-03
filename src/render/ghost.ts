/** Ghost drawing: silhouette, skin clipped to it in multiply mode, then the Face. Canvas 2D, nearest-neighbor. */
import { SKIN_SIZE, type SkinPixels } from '../ghost/skin';

export type Mood = 'neutral' | 'happy' | 'angry' | 'scare';

export interface GhostParts {
  silhouette: HTMLImageElement;
  faces: Record<Mood, HTMLImageElement>;
}

/** Face center in silhouette pixels (234 x 235 art). Tune by eye against the art. */
export const FACE_ANCHOR = { x: 117, y: 102 } as const;

/**
 * `face-scare` was sampled at 1/4 while the other faces were sampled at 1/8, so its art pixels
 * are half the size. Drawing it at twice the scale keeps the apparent pixel size equal.
 */
const FACE_SCALE: Record<Mood, number> = { neutral: 1, happy: 1, angry: 1, scare: 2 };

interface CacheEntry {
  silhouette: HTMLImageElement;
  byScale: Map<number, HTMLCanvasElement>;
}
const clipCache = new WeakMap<HTMLCanvasElement, CacheEntry>();

/** Drop cached clipped copies of a skin. Call after the skin canvas is repainted. */
export function invalidateSkinCache(skin: HTMLCanvasElement): void {
  clipCache.delete(skin);
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}

function clippedSkin(
  silhouette: HTMLImageElement,
  skin: HTMLCanvasElement,
  scale: number,
): HTMLCanvasElement {
  let entry = clipCache.get(skin);
  if (!entry || entry.silhouette !== silhouette) {
    entry = { silhouette, byScale: new Map() };
    clipCache.set(skin, entry);
  }
  const hit = entry.byScale.get(scale);
  if (hit) return hit;
  const w = Math.round(silhouette.width * scale);
  const h = Math.round(silhouette.height * scale);
  const scratch = makeCanvas(w, h);
  const sctx = scratch.getContext('2d');
  if (!sctx) return scratch;
  sctx.imageSmoothingEnabled = false;
  sctx.drawImage(skin, 0, 0, w, h);
  sctx.globalCompositeOperation = 'destination-in';
  sctx.drawImage(silhouette, 0, 0, w, h);
  entry.byScale.set(scale, scratch);
  return scratch;
}

/** Draw a ghost with its top-left silhouette corner at (x, y). `skin: null` draws the white silhouette. */
export function drawGhost(
  ctx: CanvasRenderingContext2D,
  parts: GhostParts,
  skin: HTMLCanvasElement | null,
  mood: Mood,
  x: number,
  y: number,
  scale: number,
): void {
  const sil = parts.silhouette;
  const w = Math.round(sil.width * scale);
  const h = Math.round(sil.height * scale);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sil, x, y, w, h);
  if (skin) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(clippedSkin(sil, skin, scale), x, y);
    ctx.globalCompositeOperation = 'source-over';
  }
  const face = parts.faces[mood];
  const fs = scale * FACE_SCALE[mood];
  const fw = Math.round(face.width * fs);
  const fh = Math.round(face.height * fs);
  const fx = Math.round(x + FACE_ANCHOR.x * scale - fw / 2);
  const fy = Math.round(y + FACE_ANCHOR.y * scale - fh / 2);
  ctx.drawImage(face, fx, fy, fw, fh);
  ctx.restore();
}

/** Paint a 64 x 64 RGBA buffer onto a new canvas. */
export function skinToCanvas(pixels: SkinPixels): HTMLCanvasElement;
/** Decode a PNG data URL (or any image URL) onto a new 64 x 64 canvas. */
export function skinToCanvas(dataUrl: string): Promise<HTMLCanvasElement>;
export function skinToCanvas(src: SkinPixels | string): HTMLCanvasElement | Promise<HTMLCanvasElement> {
  const canvas = makeCanvas(SKIN_SIZE, SKIN_SIZE);
  const ctx = canvas.getContext('2d');
  if (typeof src !== 'string') {
    if (ctx) ctx.putImageData(new ImageData(new Uint8ClampedArray(src), SKIN_SIZE, SKIN_SIZE), 0, 0);
    return canvas;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, SKIN_SIZE, SKIN_SIZE);
      }
      resolve(canvas);
    };
    img.onerror = () => reject(new Error('skin image failed to load'));
    img.src = src;
  });
}
