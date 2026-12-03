/** Candle_Column drawing. Each candle: `candle-unlit` clipped from the top by its burned share, plus the flame while lit. */

/** `candle-unlit.webp` size. */
export const CANDLE_W = 222;
export const CANDLE_H = 389;
/** Rows of the candle art where the wax top sits (full) and where the holder dish starts. */
const WAX_TOP = 95;
const WAX_BOTTOM = 300;
/** Wax left standing at level 0 so the holder keeps a stub. */
const STUB = 14;
/** `flame.webp` is a 224 x 96 strip of four 56 x 96 frames. */
export const FLAME_FRAME_W = 56;
export const FLAME_FRAME_H = 96;
export const FLAME_FRAMES = 4;
const FLAME_FPS = 9;
/** The flame's base sits this many rows above the frame bottom. */
const FLAME_BASE_INSET = 8;
/** The flame base overlaps the wax by this many rows so it sits on the wick. */
const FLAME_OVERLAP = 5;
const CANDLE_CENTER_X = 100;

export interface CandleArt {
  unlit: HTMLImageElement;
  flame: HTMLImageElement;
}

/** Art row where the remaining wax starts for a level (0 to 1). */
export function waxTopRow(level: number): number {
  const l = Math.min(1, Math.max(0, level));
  return WAX_TOP + (1 - l) * (WAX_BOTTOM - STUB - WAX_TOP);
}

export function flameFrame(tMs: number, index = 0): number {
  return Math.floor((tMs / 1000) * FLAME_FPS + index) % FLAME_FRAMES;
}

/**
 * Draws one candle with its top-left at (x, y) and the art scaled by `scale`.
 * `level` 0 draws the holder and a stub with no flame.
 */
export function drawCandle(
  ctx: CanvasRenderingContext2D,
  art: CandleArt,
  x: number,
  y: number,
  scale: number,
  level: number,
  tMs: number,
  index = 0,
): void {
  const top = waxTopRow(level);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const sy = Math.floor(top);
  ctx.drawImage(
    art.unlit,
    0,
    sy,
    CANDLE_W,
    CANDLE_H - sy,
    x,
    y + sy * scale,
    CANDLE_W * scale,
    (CANDLE_H - sy) * scale,
  );
  if (level > 0) {
    const frame = flameFrame(tMs, index);
    const baseY = top + FLAME_OVERLAP;
    ctx.drawImage(
      art.flame,
      frame * FLAME_FRAME_W,
      0,
      FLAME_FRAME_W,
      FLAME_FRAME_H,
      x + (CANDLE_CENTER_X - FLAME_FRAME_W / 2) * scale,
      y + (baseY - (FLAME_FRAME_H - FLAME_BASE_INSET)) * scale,
      FLAME_FRAME_W * scale,
      FLAME_FRAME_H * scale,
    );
  }
  ctx.restore();
}

/** Draws the column: candles stacked top to bottom (levels[0] on top), each centered in its cell. */
export function drawCandleColumn(
  ctx: CanvasRenderingContext2D,
  art: CandleArt,
  levels: number[],
  rect: { x: number; y: number; w: number; h: number },
  tMs: number,
): void {
  const n = levels.length;
  if (n === 0) return;
  const cellH = rect.h / n;
  const scale = Math.min(rect.w / CANDLE_W, cellH / CANDLE_H);
  const w = CANDLE_W * scale;
  const h = CANDLE_H * scale;
  for (let i = 0; i < n; i++) {
    drawCandle(
      ctx,
      art,
      rect.x + (rect.w - w) / 2,
      rect.y + i * cellH + (cellH - h) / 2,
      scale,
      levels[i] ?? 0,
      tMs,
      i,
    );
  }
}
