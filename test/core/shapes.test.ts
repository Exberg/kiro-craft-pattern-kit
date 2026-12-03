import { describe, expect, it } from 'vitest';
import { parsePolygon, parseSvgPath, type Pt } from '../../src/core/index.js';

function rings(d: string, tol?: number): Pt[][] {
  const r = parseSvgPath(d, tol);
  if (!r.ok) throw new Error(`${r.error} @${r.offset}`);
  return r.value.map((p) => p.outer);
}

describe('parseSvgPath commands', () => {
  it('M/L/Z absolute', () => {
    expect(rings('M0 0 L10 0 L10 10 Z')).toEqual([
      [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }],
    ]);
  });

  it('relative m/l/z', () => {
    expect(rings('m1 1 l10 0 l0 10 z')).toEqual([
      [{ x: 1, y: 1 }, { x: 11, y: 1 }, { x: 11, y: 11 }],
    ]);
  });

  it('H and V, absolute and relative', () => {
    const [a] = rings('M0 0 H10 V10 h-10 Z');
    expect(a).toEqual([
      { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 },
    ]);
    const [b] = rings('M0 0 h10 v10 H0 Z');
    expect(b).toEqual(a);
  });

  it('implicit lineto after moveto and repeated commands', () => {
    expect(rings('M0 0 10 0 10 10')).toEqual([
      [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }],
    ]);
  });

  it('accepts commas, compact numbers and exponents', () => {
    expect(rings('M0,0L1e1-5L1e1,1E1')[0]).toEqual([
      { x: 0, y: 0 }, { x: 10, y: -5 }, { x: 10, y: 10 },
    ]);
  });

  it('cubic C ends at its endpoint and stays within tolerance', () => {
    const [r] = rings('M0 0 C 0 20, 20 20, 20 0 Z', 0.05);
    expect(r!.length).toBeGreaterThan(4);
    expect(r![0]).toEqual({ x: 0, y: 0 });
    expect(r![r!.length - 1]).toEqual({ x: 20, y: 0 });
    // Apex of the curve is at y = 15.
    const maxY = Math.max(...r!.map((p) => p.y));
    expect(maxY).toBeGreaterThan(14.9);
    expect(maxY).toBeLessThanOrEqual(15 + 1e-9);
  });

  it('smooth cubic S reflects the previous control point', () => {
    const [r] = rings('M0 0 C 0 10, 10 10, 10 0 S 20 -10, 20 0 Z');
    // Reflected control makes the second lobe dip below zero.
    expect(Math.min(...r!.map((p) => p.y))).toBeLessThan(-3);
    expect(r!.some((p) => p.x === 20 && p.y === 0)).toBe(true);
  });

  it('quadratic Q passes through the endpoint and peaks at half the control height', () => {
    const [r] = rings('M0 0 Q 10 20 20 0 Z');
    expect(Math.max(...r!.map((p) => p.y))).toBeGreaterThan(9.9);
    expect(Math.max(...r!.map((p) => p.y))).toBeLessThanOrEqual(10 + 1e-9);
  });

  it('smooth quadratic T reflects the previous control point', () => {
    const [r] = rings('M0 0 Q 5 10 10 0 T 20 0 Z');
    expect(Math.min(...r!.map((p) => p.y))).toBeLessThan(-4);
  });

  it('arc A: half circle has all vertices on the circle, chord deviation within tolerance', () => {
    const tol = 0.05;
    const [r] = rings('M10 0 A 10 10 0 0 1 -10 0 Z', tol);
    for (const p of r!) expect(Math.hypot(p.x, p.y)).toBeCloseTo(10, 6);
    // sweep=1 goes through positive y in SVG's y-down axis convention.
    expect(Math.max(...r!.map((p) => p.y))).toBeGreaterThan(9.9);
    for (let k = 0; k < r!.length - 1; k++) {
      const a = r![k]!, b = r![k + 1]!;
      const sagitta = 10 - Math.hypot((a.x + b.x) / 2, (a.y + b.y) / 2);
      expect(sagitta).toBeLessThanOrEqual(tol + 1e-9);
    }
  });

  it('arc flags select the large arc and sweep direction', () => {
    const small = rings('M10 0 A 10 10 0 0 1 0 10')[0]!;
    const large = rings('M10 0 A 10 10 0 1 1 0 10')[0]!;
    expect(large.length).toBeGreaterThan(small.length);
    const ccw = rings('M10 0 A 10 10 0 0 0 0 -10')[0]!;
    expect(ccw.some((p) => p.x > 0 && p.y < 0)).toBe(true);
  });

  it('relative arc a with compact flags', () => {
    const [r] = rings('M0 0 a5 5 0 0110 0z');
    expect(r![r!.length - 1]).toEqual({ x: 10, y: 0 });
    expect(Math.min(...r!.map((p) => p.y))).toBeLessThan(-4.9);
  });

  it('scales up radii that are too small to reach the endpoint', () => {
    const [r] = rings('M0 0 A 1 1 0 0 1 10 0 Z');
    expect(Math.min(...r!.map((p) => p.y))).toBeCloseTo(-5, 1);
  });

  it('multiple subpaths become separate polygons; z returns to subpath start', () => {
    const res = parseSvgPath('M0 0 L10 0 L10 10 Z l5 0 l0 5 Z M50 50 L60 50 L60 60 Z');
    expect(res.ok && res.value.length).toBe(3);
    if (res.ok) expect(res.value[1]!.outer[0]).toEqual({ x: 0, y: 0 });
  });

  it('drops a repeated closing vertex', () => {
    expect(rings('M0 0 L10 0 L10 10 L0 0 Z')[0]).toHaveLength(3);
  });
});

describe('parseSvgPath errors', () => {
  it('reports the offset of an invalid number token', () => {
    const r = parseSvgPath('M 0 0 L 10 x');
    expect(r).toMatchObject({ ok: false, offset: 11 });
  });

  it('reports the offset of an unknown command', () => {
    expect(parseSvgPath('M 0 0 L 5 5 X 1 1')).toMatchObject({ ok: false, offset: 12 });
  });

  it('reports end of input when arguments are missing', () => {
    const d = 'M 0 0 L 5';
    expect(parseSvgPath(d)).toMatchObject({ ok: false, offset: d.length });
  });

  it('requires a leading moveto', () => {
    expect(parseSvgPath('L 5 5')).toMatchObject({ ok: false, offset: 0 });
  });

  it('rejects numbers following Z and bad arc flags', () => {
    expect(parseSvgPath('M0 0 L1 0 L1 1 Z 5')).toMatchObject({ ok: false, offset: 17 });
    expect(parseSvgPath('M0 0 A 5 5 0 2 1 10 0')).toMatchObject({ ok: false, offset: 13 });
  });

  it('returns an empty design for empty path data', () => {
    expect(parseSvgPath('')).toEqual({ ok: true, value: [] });
  });
});

describe('parsePolygon', () => {
  const pts: Pt[] = [
    { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 12, y: 5 }, { x: 10, y: 10 }, { x: 0, y: 10 },
  ];

  it('keeps every vertex in order and has no holes', () => {
    const r = parsePolygon(pts);
    expect(r).toEqual({ ok: true, value: { outer: pts, holes: [] } });
  });

  it('does not repeat an explicit closing vertex', () => {
    const r = parsePolygon([...pts, { x: 0, y: 0 }]);
    expect(r.ok && r.value.outer).toEqual(pts);
  });

  it('rejects fewer than three vertices and non-finite points', () => {
    expect(parsePolygon(pts.slice(0, 2)).ok).toBe(false);
    expect(parsePolygon([...pts.slice(0, 2), { x: NaN, y: 0 }])).toMatchObject({
      ok: false,
      offset: 2,
    });
  });
});
