import { clipperEngine as engine } from './engine-clipper.js';
import type { Design, Polygon, Pt, SheetBox } from './types.js';

/** Row-major 3x3 affine matrix [a b c; d e f; 0 0 1] stored as 9 numbers. */
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number];

export interface FoldLine {
  a: Pt;
  b: Pt;
}

export interface Layer {
  /** Composed sheet → folded-view affine. */
  transform: Mat3;
  /** Covered region in folded-view coordinates. */
  coverage: Polygon;
}

export interface FoldState {
  sheet: SheetBox;
  layers: Layer[];
  /** Layer stacks before each fold, most recent last (for LIFO unfold). */
  stack: Layer[][];
}

/** Layers with area at or below this (mm²) are dropped as degenerate. */
const MIN_AREA = 1e-4;

export const identity: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** Matrix product `a ∘ b` (apply `b` first). */
export function mul(a: Mat3, b: Mat3): Mat3 {
  const r = new Array<number>(9).fill(0);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++) r[i * 3 + j]! += a[i * 3 + k]! * b[k * 3 + j]!;
  return r as unknown as Mat3;
}

/** Inverse of an affine matrix (bottom row 0 0 1). */
export function invert(m: Mat3): Mat3 {
  const [a, b, c, d, e, f] = m;
  const det = a * e - b * d;
  if (det === 0) throw new Error('Singular matrix');
  const ia = e / det;
  const ib = -b / det;
  const id = -d / det;
  const ie = a / det;
  return [ia, ib, -(ia * c + ib * f), id, ie, -(id * c + ie * f), 0, 0, 1];
}

export function applyMat(m: Mat3, p: Pt): Pt {
  return { x: m[0] * p.x + m[1] * p.y + m[2], y: m[3] * p.x + m[4] * p.y + m[5] };
}

export function reflectAcross(line: FoldLine): Mat3 {
  const dx = line.b.x - line.a.x;
  const dy = line.b.y - line.a.y;
  const len = Math.hypot(dx, dy);
  if (!(len > 0)) throw new Error('Fold line has zero length');
  const nx = -dy / len;
  const ny = dx / len;
  // p' = p - 2((p - a)·n) n
  const k = 2 * (line.a.x * nx + line.a.y * ny);
  return [1 - 2 * nx * nx, -2 * nx * ny, k * nx, -2 * nx * ny, 1 - 2 * ny * ny, k * ny, 0, 0, 1];
}

function mapDesign(m: Mat3, d: Design): Design {
  const mapped = d.map((p) => ({
    outer: p.outer.map((v) => applyMat(m, v)),
    holes: p.holes.map((h) => h.map((v) => applyMat(m, v))),
  }));
  // Reflections reverse ring winding; the engine union normalizes it.
  return engine.union(mapped, []);
}

function ringArea(r: Pt[]): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i]!;
    const q = r[(i + 1) % r.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

function designArea(d: Design): number {
  let a = 0;
  for (const p of d) {
    a += ringArea(p.outer);
    for (const h of p.holes) a -= ringArea(h);
  }
  return a;
}

/** Half-plane to the left (side=+1) or right (side=-1) of a→b, large enough to cover `around`. */
function halfPlane(line: FoldLine, side: 1 | -1, around: Polygon): Design {
  let ext = 1;
  for (const v of around.outer) {
    ext = Math.max(ext, Math.abs(v.x - line.a.x) + Math.abs(v.y - line.a.y));
  }
  ext = ext * 4 + 1;
  const dx = line.b.x - line.a.x;
  const dy = line.b.y - line.a.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * side;
  const ny = ux * side;
  const p0 = { x: line.a.x - ux * ext, y: line.a.y - uy * ext };
  const p1 = { x: line.a.x + ux * ext, y: line.a.y + uy * ext };
  return [
    {
      outer: [
        p0,
        p1,
        { x: p1.x + nx * ext, y: p1.y + ny * ext },
        { x: p0.x + nx * ext, y: p0.y + ny * ext },
      ],
      holes: [],
    },
  ];
}

export function initialFoldState(sheet: SheetBox): FoldState {
  return {
    sheet,
    layers: [
      {
        transform: identity,
        coverage: {
          outer: [
            { x: 0, y: 0 },
            { x: sheet.w, y: 0 },
            { x: sheet.w, y: sheet.h },
            { x: 0, y: sheet.h },
          ],
          holes: [],
        },
      },
    ],
    stack: [],
  };
}

/**
 * Fold the stack along `line` (folded-view coordinates). The side to the left
 * of a→b is stationary; the right side is reflected onto it. Returns a new state.
 */
export function applyFold(state: FoldState, line: FoldLine): FoldState {
  const refl = reflectAcross(line);
  const left = (p: Polygon) => engine.intersect([p], halfPlane(line, 1, p));
  const right = (p: Polygon) => engine.intersect([p], halfPlane(line, -1, p));
  const next: Layer[] = [];

  for (const layer of state.layers) {
    for (const s of left(layer.coverage)) {
      if (designArea([s]) > MIN_AREA) next.push({ transform: layer.transform, coverage: s });
    }
    for (const m of right(layer.coverage)) {
      if (designArea([m]) <= MIN_AREA) continue;
      for (const r of mapDesign(refl, [m])) {
        if (designArea([r]) > MIN_AREA) {
          next.push({ transform: mul(refl, layer.transform), coverage: r });
        }
      }
    }
  }
  return { sheet: state.sheet, layers: next, stack: [...state.stack, state.layers] };
}

/** Undo the most recent fold (LIFO). With no folds, returns the state unchanged. */
export function unfold(state: FoldState): FoldState {
  if (state.stack.length === 0) return state;
  const layers = state.stack[state.stack.length - 1]!;
  return { sheet: state.sheet, layers, stack: state.stack.slice(0, -1) };
}

/**
 * Map a cut region (folded-view coordinates) to sheet coordinates: clip to each
 * layer's coverage, apply the layer's inverse transform, union the results.
 */
export function cutRegionThroughFold(state: FoldState, region: Design): Design {
  let acc: Design = [];
  for (const layer of state.layers) {
    const clipped = engine.intersect(region, [layer.coverage]);
    if (clipped.length === 0 || !(designArea(clipped) > 0)) continue;
    acc = engine.union(acc, mapDesign(invert(layer.transform), clipped));
  }
  return acc;
}

/**
 * What the folded stack looks like from above, in folded-view coordinates: the union
 * over layers of the layer's transform applied to `design`, clipped to the layer's coverage.
 */
export function foldedView(state: FoldState, design: Design): Design {
  let acc: Design = [];
  for (const layer of state.layers) {
    const clipped = engine.intersect(mapDesign(layer.transform, design), [layer.coverage]);
    if (clipped.length === 0) continue;
    acc = engine.union(acc, clipped);
  }
  return acc;
}
