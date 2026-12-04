import { describe, expect, it } from 'vitest';
import { foldLineInSheet, screenToSheet, sheetToScreen, snapAngle } from '../src/view';

const vp = { width: 800, height: 600 };

describe('view transform', () => {
  it('screenToSheet inverts sheetToScreen', () => {
    for (const rot of [0, 0.3, Math.PI / 2, 4, -2]) {
      const p = { x: 123.4, y: 456.7 };
      const q = screenToSheet(sheetToScreen(p, vp, rot), vp, rot);
      expect(q.x).toBeCloseTo(p.x, 6);
      expect(q.y).toBeCloseTo(p.y, 6);
    }
  });

  it('keeps the viewport center fixed', () => {
    const c = screenToSheet({ x: 400, y: 300 }, vp, 1.1);
    expect(c.x).toBeCloseTo(400);
    expect(c.y).toBeCloseTo(300);
  });

  it('snaps to the nearest multiple of the step', () => {
    expect(snapAngle(20, 15)).toBe(15);
    expect(snapAngle(24, 22.5)).toBe(22.5);
    expect(snapAngle(34, 45)).toBe(45);
    expect(snapAngle(-10, 45)).toBe(0);
    expect(snapAngle(100, 0)).toBe(100);
  });

  it('fold line is the screen center line in sheet coordinates', () => {
    const id = foldLineInSheet(vp, 0);
    expect(id.a).toEqual({ x: 400, y: 0 });
    expect(id.b).toEqual({ x: 400, y: 600 });
    const rot = 0.7;
    const f = foldLineInSheet(vp, rot);
    for (const p of [f.a, f.b]) {
      expect(sheetToScreen(p, vp, rot).x).toBeCloseTo(400, 6);
    }
  });
});
