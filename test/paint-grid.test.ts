import { describe, expect, it } from 'vitest';
import {
  SWATCHES,
  createGrid,
  createHistory,
  hexToRgb,
  isEmpty,
  paintCell,
  paintLine,
  pushSnapshot,
  undo,
} from '../src/ghost/paint-grid';
import { SKIN_SIZE } from '../src/ghost/skin';

/** Left half of the grid is the body. */
const mask = Array.from({ length: SKIN_SIZE * SKIN_SIZE }, (_, i) => i % SKIN_SIZE < SKIN_SIZE / 2);
const red = hexToRgb(SWATCHES[1]);

describe('paint grid', () => {
  it('has six swatches', () => {
    expect(SWATCHES).toHaveLength(6);
  });

  it('ignores paint outside the mask', () => {
    const g = createGrid();
    expect(paintCell(g, mask, 40, 10, red)).toBe(false);
    expect(paintLine(g, mask, 40, 10, 60, 10, red)).toBe(false);
    expect(isEmpty(g)).toBe(true);
  });

  it('paints inside the mask and erases', () => {
    const g = createGrid();
    expect(paintCell(g, mask, 5, 5, red)).toBe(true);
    const i = (5 * SKIN_SIZE + 5) * 4;
    expect(Array.from(g.slice(i, i + 4))).toEqual([...red, 255]);
    expect(paintCell(g, mask, 5, 5, null)).toBe(true);
    expect(isEmpty(g)).toBe(true);
  });

  it('paintLine clips at the mask edge', () => {
    const g = createGrid();
    paintLine(g, mask, 28, 3, 36, 3, red);
    expect(g[(3 * SKIN_SIZE + 31) * 4 + 3]).toBe(255);
    expect(g[(3 * SKIN_SIZE + 32) * 4 + 3]).toBe(0);
  });

  it('undo removes the last stroke only', () => {
    const g = createGrid();
    const h = createHistory();
    pushSnapshot(h, g);
    paintCell(g, mask, 1, 1, red);
    pushSnapshot(h, g);
    paintCell(g, mask, 2, 2, red);
    expect(undo(h, g)).toBe(true);
    expect(g[(1 * SKIN_SIZE + 1) * 4 + 3]).toBe(255);
    expect(g[(2 * SKIN_SIZE + 2) * 4 + 3]).toBe(0);
    expect(undo(h, g)).toBe(true);
    expect(isEmpty(g)).toBe(true);
    expect(undo(h, g)).toBe(false);
  });

  it('an unpainted grid is fully transparent', () => {
    const g = createGrid();
    expect(g).toHaveLength(SKIN_SIZE * SKIN_SIZE * 4);
    expect(g.every((v) => v === 0)).toBe(true);
  });
});
