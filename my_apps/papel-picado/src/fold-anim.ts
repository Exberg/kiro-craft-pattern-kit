/**
 * Fold-flip interpolation (Req 18.6, 19.3). Pure math, no DOM.
 *
 * `applyFold` keeps the layers left of a→b stationary and reflects the rest onto them. To
 * animate that, each reflected ("moving") layer is rendered through a partial reflection
 * `S(t)` that squashes it across the fold line by cos(πt): t = 0 is the flat paper, t = 1 is
 * the finished reflection. Stationary layers are untouched.
 */
import { applyMat, mul, reflectAcross } from '@paper-cut-kit/core';
import type { FoldLine, Layer, Mat3, Polygon } from '@paper-cut-kit/core';

/** Partial reflection across `line`: p' = p - (1 - cos πt) ((p - a)·n) n. t = 1 equals `reflectAcross`. */
export function partialReflection(line: FoldLine, t: number): Mat3 {
  const dx = line.b.x - line.a.x;
  const dy = line.b.y - line.a.y;
  const len = Math.hypot(dx, dy);
  const nx = -dy / len;
  const ny = dx / len;
  const k = 1 - Math.cos(Math.PI * t);
  const an = line.a.x * nx + line.a.y * ny;
  return [1 - k * nx * nx, -k * nx * ny, k * an * nx, -k * nx * ny, 1 - k * ny * ny, k * an * ny, 0, 0, 1];
}

function mapPolygon(m: Mat3, p: Polygon): Polygon {
  return {
    outer: p.outer.map((v) => applyMat(m, v)),
    holes: p.holes.map((h) => h.map((v) => applyMat(m, v))),
  };
}

/**
 * Layers shown part-way through a fold. `lower` is the stack before the fold, `upper` the stack
 * after it (both from the same lineage, so stationary layers share `transform` references).
 * `t` runs 0 (lower) to 1 (upper).
 */
export function interpolateLayers(lower: readonly Layer[], upper: readonly Layer[], line: FoldLine, t: number): Layer[] {
  const stationary = new Set<Mat3>(lower.map((l) => l.transform));
  const refl = reflectAcross(line);
  const s = partialReflection(line, t);
  const toOriginal = mul(s, refl);
  return upper.map((layer) => {
    if (stationary.has(layer.transform)) return layer;
    // layer.transform = refl ∘ parent, so parent = refl ∘ layer.transform (refl is an involution).
    const parent = mul(refl, layer.transform);
    return { transform: mul(s, parent), coverage: mapPolygon(toOriginal, layer.coverage) };
  });
}

/** True when at least one layer in `upper` was reflected by the fold (not shared with `lower`). */
export function hasMovingLayer(lower: readonly Layer[], upper: readonly Layer[]): boolean {
  const stationary = new Set<Mat3>(lower.map((l) => l.transform));
  return upper.some((l) => !stationary.has(l.transform));
}
