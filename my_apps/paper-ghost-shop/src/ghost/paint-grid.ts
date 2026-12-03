/** Paint grid operations for the Draw yourself screen. Pure, no DOM. */
import { SKIN_SIZE, type SkinPixels } from './skin';

/** The six swatches: marigold, blood red, ghost cyan, violet, leaf green, ink. */
export const SWATCHES = ['#f2a03d', '#c0392b', '#6fd6e0', '#8e5cc4', '#5fae4e', '#2b2238'] as const;

export type Rgb = readonly [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A fully transparent grid. */
export function createGrid(): SkinPixels {
  return new Uint8ClampedArray(SKIN_SIZE * SKIN_SIZE * 4);
}

export function snapshot(grid: SkinPixels): SkinPixels {
  return new Uint8ClampedArray(grid);
}

/** Set one cell to `color`, or clear it when `color` is null. Cells outside the mask or the grid are ignored. Returns true when the grid changed. */
export function paintCell(
  grid: SkinPixels,
  mask: readonly boolean[],
  cx: number,
  cy: number,
  color: Rgb | null,
): boolean {
  if (cx < 0 || cy < 0 || cx >= SKIN_SIZE || cy >= SKIN_SIZE) return false;
  const cell = cy * SKIN_SIZE + cx;
  if (!mask[cell]) return false;
  const i = cell * 4;
  const [r, g, b, a] = color ? [color[0], color[1], color[2], 255] : [0, 0, 0, 0];
  if (grid[i] === r && grid[i + 1] === g && grid[i + 2] === b && grid[i + 3] === a) return false;
  grid[i] = r;
  grid[i + 1] = g;
  grid[i + 2] = b;
  grid[i + 3] = a;
  return true;
}

/** Paint every cell on the line from (x0, y0) to (x1, y1), so fast drags leave no gaps. Returns true when the grid changed. */
export function paintLine(
  grid: SkinPixels,
  mask: readonly boolean[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: Rgb | null,
): boolean {
  let changed = false;
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let s = 0; s <= steps; s++) {
    const t = steps === 0 ? 0 : s / steps;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    if (paintCell(grid, mask, x, y, color)) changed = true;
  }
  return changed;
}

/** Whole-grid snapshots, one per stroke. */
export interface PaintHistory {
  stack: SkinPixels[];
}

export function createHistory(): PaintHistory {
  return { stack: [] };
}

/** Save the grid as it is before a stroke changes it. Call once per stroke. */
export function pushSnapshot(h: PaintHistory, grid: SkinPixels): void {
  h.stack.push(snapshot(grid));
}

/** Restore the grid to its state before the last stroke. Returns false when there is nothing to undo. */
export function undo(h: PaintHistory, grid: SkinPixels): boolean {
  const prev = h.stack.pop();
  if (!prev) return false;
  grid.set(prev);
  return true;
}

export function isEmpty(grid: SkinPixels): boolean {
  for (let i = 3; i < grid.length; i += 4) if (grid[i] !== 0) return false;
  return true;
}
