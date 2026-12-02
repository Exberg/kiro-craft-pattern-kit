import { toPreview } from '@paper-cut-kit/core';
import type { Design, FoldState, GhostBridge, Mat3, Polygon, Ring, SheetBox } from '@paper-cut-kit/core';

/** Maps sheet mm to canvas pixels: `px = mm * scale + (ox, oy)`. */
export interface SheetFrame {
  scale: number;
  ox: number;
  oy: number;
}

/** Fit `sheet` centered in a `width` x `height` area, leaving `margin` (0..1) of padding. */
export function fitFrame(sheet: SheetBox, width: number, height: number, margin = 0.1): SheetFrame {
  const scale = Math.min(width / sheet.w, height / sheet.h) * (1 - margin);
  return { scale, ox: (width - sheet.w * scale) / 2, oy: (height - sheet.h * scale) / 2 };
}

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  return c;
}

function trace(ctx: CanvasRenderingContext2D, polys: Polygon[]): void {
  ctx.beginPath();
  const ring = (r: Ring) => {
    r.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
  };
  for (const p of polys) {
    ring(p.outer);
    for (const h of p.holes) ring(h);
  }
}

/** Set ctx transform to frame ∘ m (mm → px). */
function setFrame(ctx: CanvasRenderingContext2D, f: SheetFrame, m?: Mat3): void {
  ctx.setTransform(f.scale, 0, 0, f.scale, f.ox, f.oy);
  if (m) ctx.transform(m[0], m[3], m[1], m[4], m[2], m[5]);
}

/**
 * Rasterize the folded stack: every Layer draws the Design through its transform, clipped to
 * its coverage, as translucent tissue so overlapping layers read darker (Req 15.6, 18.1).
 * Returns null when 2D canvas is unavailable.
 */
export function rasterizeStack(
  design: Design,
  foldState: FoldState,
  color: string,
  frame: SheetFrame,
  width: number,
  height: number,
): HTMLCanvasElement | null {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const alpha = Math.min(0.9, 0.5 + 0.1 * foldState.layers.length) / Math.max(1, Math.sqrt(foldState.layers.length));
  for (const layer of foldState.layers) {
    ctx.save();
    setFrame(ctx, frame);
    trace(ctx, [layer.coverage]);
    ctx.clip('evenodd');
    setFrame(ctx, frame, layer.transform);
    trace(ctx, toPreview(design));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fill('evenodd');
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1 / frame.scale;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.stroke();
    ctx.restore();
  }
  return canvas;
}

/**
 * Rasterize Live_Preview: provisional islands with a red glow and Ghost_Bridges as dashed cyan
 * strokes, distinct from committed Bridges (Req 15.6). Drawn through each Layer transform.
 */
export function rasterizeOverlay(
  islands: Polygon[],
  ghostBridges: GhostBridge[],
  foldState: FoldState,
  frame: SheetFrame,
  width: number,
  height: number,
): HTMLCanvasElement | null {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  for (const layer of foldState.layers) {
    ctx.save();
    setFrame(ctx, frame);
    trace(ctx, [layer.coverage]);
    ctx.clip('evenodd');
    setFrame(ctx, frame, layer.transform);
    if (islands.length > 0) {
      trace(ctx, islands);
      ctx.shadowColor = 'rgba(255,40,40,1)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = 'rgba(255,50,50,0.55)';
      ctx.fill('evenodd');
    }
    ctx.shadowBlur = 0;
    ctx.setLineDash([6 / frame.scale, 4 / frame.scale]);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(80,240,255,0.95)';
    for (const b of ghostBridges) {
      ctx.lineWidth = Math.max(b.widthMm, 1.5 / frame.scale);
      ctx.beginPath();
      ctx.moveTo(b.a.x, b.a.y);
      ctx.lineTo(b.b.x, b.b.y);
      ctx.stroke();
    }
    ctx.restore();
  }
  return canvas;
}

/** Rasterize `toPreview(design)` at identity transform on an opaque panel (Req 19.2). */
export function rasterizePanel(
  design: Design,
  sheet: SheetBox,
  color: string,
  width: number,
  height: number,
): HTMLCanvasElement | null {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#2a0f2e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  setFrame(ctx, fitFrame(sheet, canvas.width, canvas.height, 0.12));
  ctx.fillStyle = color;
  trace(ctx, toPreview(design));
  ctx.fill('evenodd');
  return canvas;
}
