import { beforeEach, describe, expect, it } from 'vitest';
import { loadProgress, markComplete } from '../../tutorial/progress';
import { ghostStencil, traced } from '../../tutorial/stencil';

describe('workshop lessons', () => {
  beforeEach(() => localStorage.clear());

  it('keeps both studios independent and records each lesson in order', () => {
    markComplete('papel-picado', 3);
    expect(loadProgress('papel-picado')).toBe(0);
    markComplete('papel-picado', 1);
    markComplete('papel-picado', 2);
    markComplete('papel-picado', 1);
    markComplete('stencil-forge', 1);
    expect(loadProgress('papel-picado')).toBe(2);
    expect(loadProgress('stencil-forge')).toBe(1);
  });

  it('accepts a slightly imperfect trace and rejects a straight shortcut or one eye used twice', () => {
    const ghost = ghostStencil(0, 0, 120, 150);
    expect(traced(ghost.outline, [ghost.outline.map(({ x, y }) => ({ x: x + 2, y }))], 7)).toBe(true);
    expect(traced(ghost.outline, [[{ x: 0, y: 0 }, { x: 120, y: 150 }]], 7)).toBe(false);
    expect(traced(ghost.eyes[1]!, [ghost.eyes[0]!], 4)).toBe(false);
  });
});
