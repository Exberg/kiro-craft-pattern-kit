/** Paper drawing: a Design filled with the tint, then the paper grain in multiply, clipped to the cut shape. */
import { designToPathData, type Design, type SheetBox } from '../core';

export interface SheetFit {
  scale: number;
  ox: number;
  oy: number;
}

/** Night tints (design "Sheet drawing"). Orders may override them in the Stage_Data. */
export const NIGHT_TINTS = { 1: '#f48fb1', 2: '#2b2b2b', 3: '#efe3c8' } as const;

/**
 * One Path2D in screen space. `designToPathData` orients outer rings and holes oppositely, so the
 * nonzero fill leaves holes empty.
 */
export function designPath2D(design: Design, fit: SheetFit): Path2D {
  const path = new Path2D();
  if (design.length === 0) return path;
  const matrix = new DOMMatrix([fit.scale, 0, 0, fit.scale, fit.ox, fit.oy]);
  path.addPath(new Path2D(designToPathData(design)), matrix);
  return path;
}

export function drawPaper(
  ctx: CanvasRenderingContext2D,
  design: Design,
  fit: SheetFit,
  tint: string,
  grain: HTMLImageElement | null,
): void {
  const path = designPath2D(design, fit);
  ctx.save();
  ctx.fillStyle = tint;
  ctx.fill(path, 'nonzero');
  if (grain && grain.width > 0 && grain.height > 0) {
    const pattern = ctx.createPattern(grain, 'repeat');
    if (pattern) {
      ctx.clip(path, 'nonzero');
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = pattern;
      // Cover the clip's bounding area; the clip trims it to the paper.
      const { width, height } = ctx.canvas;
      ctx.fillRect(0, 0, width, height);
    }
  }
  ctx.restore();
}

export function drawPatternPreview(
  canvas: HTMLCanvasElement,
  design: Design,
  sheet: SheetBox,
  tint: string,
  grain: HTMLImageElement | null,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof Path2D === 'undefined') return;
  const { width, height } = canvas;
  const scale = Math.min(width / sheet.w, height / sheet.h) * 0.95;
  ctx.clearRect(0, 0, width, height);
  drawPaper(ctx, design, { scale, ox: (width - sheet.w * scale) / 2, oy: (height - sheet.h * scale) / 2 }, tint, grain);
}
