import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { parseSvgPath } from '../src/index.js';
import type { Pt } from '../src/index.js';

const TOL = 0.05;
// Allowance for the numeric error of the dense reference sampling itself.
const SLACK = 1e-3;
const SAMPLES = 4000;

const coord = fc.double({ min: -50, max: 50, noNaN: true, noDefaultInfinity: true });
const pt = fc.record({ x: coord, y: coord });

/** Squared distance from p to segment a-b. */
function dist2ToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  const ex = p.x - (a.x + t * dx);
  const ey = p.y - (a.y + t * dy);
  return ex * ex + ey * ey;
}

function distToPolyline(p: Pt, line: Pt[], closed: boolean): number {
  let best = Infinity;
  const n = line.length;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    best = Math.min(best, dist2ToSegment(p, line[i]!, line[(i + 1) % n]!));
  }
  return Math.sqrt(best);
}

/** Densely sample a true curve at SAMPLES + 1 parameter values in [0, 1]. */
function sample(curve: (t: number) => Pt): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= SAMPLES; i++) out.push(curve(i / SAMPLES));
  return out;
}

type Case = { d: string; curve: Pt[] };

const cubicCase: fc.Arbitrary<Case> = fc.tuple(pt, pt, pt, pt).map(([p0, p1, p2, p3]) => ({
  d: `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y} ${p2.x} ${p2.y} ${p3.x} ${p3.y} Z`,
  curve: sample((t) => {
    const u = 1 - t;
    const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t;
    return {
      x: a * p0.x + b * p1.x + c * p2.x + e * p3.x,
      y: a * p0.y + b * p1.y + c * p2.y + e * p3.y,
    };
  }),
}));

const quadCase: fc.Arbitrary<Case> = fc.tuple(pt, pt, pt).map(([p0, p1, p2]) => ({
  d: `M ${p0.x} ${p0.y} Q ${p1.x} ${p1.y} ${p2.x} ${p2.y} Z`,
  curve: sample((t) => {
    const u = 1 - t;
    return {
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    };
  }),
}));

// Arcs are built from center parameterization so the true ellipse is known.
const arcCase: fc.Arbitrary<Case> = fc
  .record({
    c: pt,
    rx: fc.double({ min: 0.5, max: 60, noNaN: true, noDefaultInfinity: true }),
    ry: fc.double({ min: 0.5, max: 60, noNaN: true, noDefaultInfinity: true }),
    rot: fc.double({ min: -180, max: 180, noNaN: true, noDefaultInfinity: true }),
    theta1: fc.double({ min: -Math.PI, max: Math.PI, noNaN: true, noDefaultInfinity: true }),
    mag: fc
      .double({ min: 0.3, max: 2 * Math.PI - 0.3, noNaN: true, noDefaultInfinity: true })
      // Keep away from exactly half an ellipse, where the large-arc flag is ambiguous.
      .filter((m) => Math.abs(m - Math.PI) > 0.05),
    sweep: fc.boolean(),
  })
  .map(({ c, rx, ry, rot, theta1, mag, sweep }) => {
    const phi = (rot * Math.PI) / 180;
    const dTheta = sweep ? mag : -mag;
    const at = (th: number): Pt => {
      const ex = rx * Math.cos(th), ey = ry * Math.sin(th);
      return {
        x: Math.cos(phi) * ex - Math.sin(phi) * ey + c.x,
        y: Math.sin(phi) * ex + Math.cos(phi) * ey + c.y,
      };
    };
    const p0 = at(theta1);
    const p1 = at(theta1 + dTheta);
    const large = mag > Math.PI ? 1 : 0;
    return {
      d: `M ${p0.x} ${p0.y} A ${rx} ${ry} ${rot} ${large} ${sweep ? 1 : 0} ${p1.x} ${p1.y} Z`,
      curve: sample((t) => at(theta1 + dTheta * t)),
    };
  });

describe('Shape_Parser properties', () => {
  // Feature: paper-cut-kit, Property 1: SVG flattening stays within tolerance
  // **Validates: Requirements 5.1**
  it('Feature: paper-cut-kit, Property 1: SVG flattening stays within tolerance', () => {
    fc.assert(
      fc.property(fc.oneof(cubicCase, quadCase, arcCase), ({ d, curve }) => {
        const res = parseSvgPath(d);
        expect(res.ok).toBe(true);
        if (!res.ok) return;
        // Degenerate curves may collapse below three vertices and be dropped.
        for (const poly of res.value) {
          // Every flattened vertex lies on (within tolerance of) the source curve.
          for (const v of poly.outer) {
            expect(distToPolyline(v, curve, false)).toBeLessThanOrEqual(TOL + SLACK);
          }
          // Conversely, the source curve never strays from the flattened boundary.
          for (let i = 0; i < curve.length; i += 8) {
            expect(distToPolyline(curve[i]!, poly.outer, true)).toBeLessThanOrEqual(TOL + SLACK);
          }
        }
      }),
      { numRuns: 100 },
    );
  });
});
