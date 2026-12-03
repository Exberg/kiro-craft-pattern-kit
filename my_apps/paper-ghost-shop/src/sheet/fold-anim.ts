/**
 * Fold-flip interpolation for the Fold intro. Pure math, no DOM. Copied from papel-picado, which
 * shares nothing with this app at import level.
 *
 * `applyFold` keeps the layers left of a→b stationary and reflects the rest onto them. To
 * animate that, each reflected ("moving") layer is rendered through a partial reflection
 * `S(t)` that squashes it across the fold line by cos(πt): t = 0 is the flat paper, t = 1 is
 * the finished reflection. Stationary layers are untouched.
 */
import {
  applyFold,
  applyMat,
  foldLinesFor,
  foldedView,
  initialFoldState,
  mul,
  reflectAcross,
} from '@paper-cut-kit/core';
import type { Design, FoldKind, FoldLine, FoldState, Layer, Mat3, Polygon, SheetBox } from '@paper-cut-kit/core';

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

/** One fold of the intro: the stack before it, the stack after it, and the line. */
export interface FoldStep {
  line: FoldLine;
  lower: Layer[];
  upper: Layer[];
  state: FoldState;
}

/** The fold steps for `kind` on `sheet`, in order. Empty when the kind does not fit the sheet. */
export function foldSteps(kind: FoldKind, sheet: SheetBox): FoldStep[] {
  const lines = foldLinesFor(kind, sheet);
  if (!lines.ok) return [];
  let state = initialFoldState(sheet);
  return lines.value.map((line) => {
    const lower = state.layers;
    state = applyFold(state, line);
    return { line, lower, upper: state.layers, state };
  });
}

/**
 * What the intro shows when fold `step` is `t` of the way done: the flat sheet seen through the
 * partially folded layers. `step` -1 is the flat sheet.
 */
export function introView(steps: readonly FoldStep[], sheet: SheetBox, step: number, t: number): Design {
  const flat: Design = [
    {
      outer: [
        { x: 0, y: 0 },
        { x: sheet.w, y: 0 },
        { x: sheet.w, y: sheet.h },
        { x: 0, y: sheet.h },
      ],
      holes: [],
    },
  ];
  const s = steps[step];
  if (s === undefined) return flat;
  const layers = interpolateLayers(s.lower, s.upper, s.line, t);
  return foldedView({ sheet, layers, stack: [] }, flat);
}
