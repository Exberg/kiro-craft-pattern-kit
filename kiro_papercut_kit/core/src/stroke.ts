import { clipperEngine as engine } from './engine-clipper.js';
import type { MaterialPreset } from './presets.js';
import type { Design, Polygon, Pt, Result } from './types.js';

/** Perpendicular distance from p to the segment a-b. */
function segDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Ramer–Douglas–Peucker simplification. Endpoints are always kept. */
export function rdp(points: Pt[], epsilon: number): Pt[] {
  if (points.length < 3) return points.map((p) => ({ ...p }));
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [lo, hi] = stack.pop()!;
    let maxD = -1;
    let idx = -1;
    for (let i = lo + 1; i < hi; i++) {
      const d = segDist(points[i]!, points[lo]!, points[hi]!);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (idx >= 0 && maxD > epsilon) {
      keep[idx] = true;
      stack.push([lo, idx], [idx, hi]);
    }
  }
  return points.filter((_, i) => keep[i]).map((p) => ({ ...p }));
}

/** Chaikin corner-cutting. Open paths keep their endpoints. */
export function chaikin(points: Pt[], iterations: number, closed: boolean): Pt[] {
  let pts = points.map((p) => ({ ...p }));
  for (let it = 0; it < iterations; it++) {
    if (pts.length < 3) break;
    const out: Pt[] = [];
    const n = pts.length;
    const last = closed ? n : n - 1;
    if (!closed) out.push(pts[0]!);
    for (let i = 0; i < last; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % n]!;
      out.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y });
      out.push({ x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y });
    }
    if (!closed) out.push(pts[n - 1]!);
    pts = out;
  }
  return pts;
}

const RDP_EPSILON_MM = 0.3;
const CHAIKIN_ITERATIONS = 2;

/** RDP simplification followed by Chaikin smoothing (Req 13.1). Output in sheet mm. */
export function processStroke(samples: Pt[], mode: 'gouge' | 'blade'): Pt[] {
  if (samples.length < 3) return samples.map((p) => ({ ...p }));
  const closed = mode === 'gouge';
  return chaikin(rdp(samples, RDP_EPSILON_MM), CHAIKIN_ITERATIONS, closed);
}

/** Closest point to p on segment a-b. */
function closestOnSeg(p: Pt, a: Pt, b: Pt): Pt {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return { x: a.x + t * dx, y: a.y + t * dy };
}
/** Proper crossing point of segments p-q and r-s, or null. */
function crossing(p: Pt, q: Pt, r: Pt, s: Pt): Pt | null {
  const d1x = q.x - p.x;
  const d1y = q.y - p.y;
  const d2x = s.x - r.x;
  const d2y = s.y - r.y;
  const den = d1x * d2y - d1y * d2x;
  if (den === 0) return null;
  const t = ((r.x - p.x) * d2y - (r.y - p.y) * d2x) / den;
  const u = ((r.x - p.x) * d1y - (r.y - p.y) * d1x) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: p.x + t * d1x, y: p.y + t * d1y };
}
const ringOk = (outer: Pt[]): Result<Polygon> => ({ ok: true, value: { outer, holes: [] } });
/**
 * Close a lasso stroke (Req 13.2, 13.3). Tried in order:
 * 1. The last sample lies within `closingDistMm` of the first.
 * 2. The stroke overshot: after leaving the start, it later passed within `closingDistMm`
 *    of the start. The tail after that pass is trimmed.
 * 3. The tail crossed the head of the stroke. The loop between the crossings is kept.
 * Otherwise returns a not-closed error.
 */
export function closeStroke(samples: Pt[], closingDistMm: number): Result<Polygon> {
  if (samples.length < 3) {
    return { ok: false, error: 'not-closed: stroke has fewer than 3 samples', offset: 0 };
  }
  const n = samples.length;
  const first = samples[0]!;
  const last = samples[n - 1]!;
  const distTo = (p: Pt): number => Math.hypot(p.x - first.x, p.y - first.y);
  const dist = distTo(last);
  if (dist <= closingDistMm) {
    const outer = samples.map((p) => ({ ...p }));
    if (dist === 0) outer.pop();
    return ringOk(outer);
  }
  const left = samples.findIndex((p) => distTo(p) > closingDistMm);
  if (left > 0) {
    for (let i = n - 2; i >= left; i--) {
      const c = closestOnSeg(first, samples[i]!, samples[i + 1]!);
      if (distTo(c) <= closingDistMm) {
        const outer = samples.slice(0, i + 1).map((p) => ({ ...p }));
        if (distTo(c) > 0) outer.push(c);
        if (outer.length >= 3) return ringOk(outer);
      }
    }
  }
  for (let k = n - 2; k >= 2; k--) {
    for (let j = 0; j < k - 1; j++) {
      const x = crossing(samples[j]!, samples[j + 1]!, samples[k]!, samples[k + 1]!);
      if (!x) continue;
      const outer = [x, ...samples.slice(j + 1, k + 1).map((p) => ({ ...p }))];
      if (outer.length >= 3) return ringOk(outer);
    }
  }
  return {
    ok: false,
    error: `not-closed: end is ${dist.toFixed(3)} mm from start, limit ${closingDistMm} mm`,
    offset: n - 1,
  };
}

/** Resolve a self-intersecting ring with the NonZero fill rule (Req 13.4). */
export function resolveNonZero(ring: Pt[]): Design {
  return engine.resolveNonZero(ring);
}

/**
 * Map pressure 0..1 to blade widths in [minFeatureWidthMm, 3 × defaultBladeWidthMm]
 * and return the half-widths (Req 13.5).
 */
export function pressureToHalfWidths(pressures: number[], preset: MaterialPreset): number[] {
  const lo = preset.minFeatureWidthMm;
  const hi = Math.max(lo, 3 * preset.defaultBladeWidthMm);
  return pressures.map((p) => {
    const t = Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 0;
    return (lo + t * (hi - lo)) / 2;
  });
}
