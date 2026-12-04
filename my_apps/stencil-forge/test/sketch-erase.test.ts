import { describe, expect, it } from 'vitest';
import { eraseSketchAt } from '../src/sketch-erase';

describe('sketch eraser', () => {
  it('splits a sparse line at the brush edges and keeps the rest', () => {
    const line = [{ x: 20, y: 50 }, { x: 80, y: 50 }];
    const other = [{ x: 20, y: 30 }, { x: 80, y: 30 }];
    expect(eraseSketchAt([line, other], { x: 50, y: 50 }, 10, 200)).toEqual([
      [line[0], { x: 40, y: 50 }],
      [{ x: 60, y: 50 }, line[1]],
      other,
    ]);
  });

  it('leaves an untouched sketch unchanged and erases across the shell seam', () => {
    const seam = [[{ x: 190, y: 50 }, { x: 10, y: 50 }]];
    expect(eraseSketchAt(seam, { x: 100, y: 50 }, 5, 200)).toBe(seam);
    expect(eraseSketchAt(seam, { x: 0, y: 50 }, 5, 200)).toEqual([
      [{ x: 190, y: 50 }, { x: 195, y: 50 }],
      [{ x: 5, y: 50 }, { x: 10, y: 50 }],
    ]);
  });
});
