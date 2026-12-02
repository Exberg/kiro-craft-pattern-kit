import {
  ClipType,
  EndType,
  FillRule,
  JoinType,
  PolyTree64,
  Clipper,
  type Path64,
  type Paths64,
  type PolyPath64,
} from 'clipper2-ts';
import { toInt, toMm } from './coords.js';
import { EngineOverflowError, type GeometryEngine, type PolyNode } from './engine.js';
import type { Design, Polygon, Pt, Ring } from './types.js';

const CIRCLE_SEGMENTS = 32;

function toPath(ring: Ring): Path64 {
  return ring.map((p) => {
    const x = toInt(p.x);
    const y = toInt(p.y);
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) {
      throw new EngineOverflowError(`Coordinate (${p.x}, ${p.y}) mm exceeds the safe integer range`);
    }
    return { x, y };
  });
}

function toRing(path: Path64): Ring {
  return path.map((p) => ({ x: toMm(p.x), y: toMm(p.y) }));
}

/** Rings of a design, even-odd interpreted (outer and holes together). */
function designPaths(d: Design): Paths64 {
  const out: Paths64 = [];
  for (const poly of d) {
    out.push(toPath(poly.outer));
    for (const h of poly.holes) out.push(toPath(h));
  }
  return out;
}

function buildNodes(parent: PolyPath64): PolyNode[] {
  const nodes: PolyNode[] = [];
  for (let i = 0; i < parent.count; i++) {
    const c = parent.child(i);
    const poly = c.poly;
    if (!poly || poly.length < 3) continue;
    nodes.push({ ring: toRing(poly), isHole: c.isHole, children: buildNodes(c) });
  }
  return nodes;
}

function nodesToDesign(nodes: PolyNode[], out: Design): Design {
  for (const n of nodes) {
    if (n.isHole) {
      // Stray hole at top level: cannot happen from PolyTree roots; recurse anyway.
      nodesToDesign(n.children, out);
      continue;
    }
    const holes: Ring[] = [];
    for (const h of n.children) {
      holes.push(h.ring);
      nodesToDesign(h.children, out); // islands nested inside holes
    }
    out.push({ outer: n.ring, holes });
  }
  return out;
}

function treeOf(clip: ClipType, subject: Paths64, clipPaths: Paths64 | null, fill: FillRule): PolyNode[] {
  const tree = new PolyTree64();
  Clipper.booleanOpWithPolyTree(clip, subject, clipPaths, tree, fill);
  return buildNodes(tree);
}

function designOf(clip: ClipType, subject: Paths64, clipPaths: Paths64 | null, fill: FillRule): Design {
  return nodesToDesign(treeOf(clip, subject, clipPaths, fill), []);
}

function circle(c: Pt, r: number): Path64 {
  const cx = toInt(c.x);
  const cy = toInt(c.y);
  const ri = toInt(r);
  const path: Path64 = [];
  for (let i = 0; i < CIRCLE_SEGMENTS; i++) {
    const a = (2 * Math.PI * i) / CIRCLE_SEGMENTS;
    path.push({ x: Math.round(cx + ri * Math.cos(a)), y: Math.round(cy + ri * Math.sin(a)) });
  }
  return path;
}

/** Orient a polygon so the outer ring has positive area and holes negative. */
function orientedPolygonPaths(poly: Polygon): Paths64 {
  const out: Paths64 = [];
  const outer = toPath(poly.outer);
  out.push(Clipper.area(outer) >= 0 ? outer : Clipper.reversePath(outer));
  for (const h of poly.holes) {
    const hp = toPath(h);
    out.push(Clipper.area(hp) <= 0 ? hp : Clipper.reversePath(hp));
  }
  return out;
}

export const clipperEngine: GeometryEngine = {
  difference(subject, clip) {
    return designOf(ClipType.Difference, designPaths(subject), designPaths(clip), FillRule.EvenOdd);
  },

  union(a, b) {
    return designOf(ClipType.Union, designPaths(a), designPaths(b), FillRule.EvenOdd);
  },

  intersect(subject, clip) {
    return designOf(ClipType.Intersection, designPaths(subject), designPaths(clip), FillRule.EvenOdd);
  },

  offsetOpen(path, halfWidths) {
    if (path.length === 0) return [];
    const hwAt = (i: number): number => Math.max(0, halfWidths[i] ?? halfWidths[halfWidths.length - 1] ?? 0);
    const pieces: Paths64 = [];
    // A round dot at every sample guarantees the width at that sample.
    for (let i = 0; i < path.length; i++) {
      const p = path[i]!;
      const r = hwAt(i);
      if (toInt(r) > 0) pieces.push(circle(p, r));
    }
    // One round-capped offset per segment, using the mean of its endpoint half-widths.
    for (let i = 0; i + 1 < path.length; i++) {
      const delta = toInt((hwAt(i) + hwAt(i + 1)) / 2);
      if (delta <= 0) continue;
      const seg = toPath([path[i]!, path[i + 1]!]);
      pieces.push(...Clipper.inflatePaths([seg], delta, JoinType.Round, EndType.Round));
    }
    if (pieces.length === 0) return [];
    // NonZero: strokes may self-overlap and mix orientations.
    return designOf(ClipType.Union, pieces, null, FillRule.NonZero);
  },

  offsetClosed(poly, delta) {
    const inflated = Clipper.inflatePaths(orientedPolygonPaths(poly), toInt(delta), JoinType.Round, EndType.Polygon);
    if (inflated.length === 0) return [];
    return designOf(ClipType.Union, inflated, null, FillRule.NonZero);
  },

  resolveNonZero(ring) {
    if (ring.length < 3) return [];
    return designOf(ClipType.Union, [toPath(ring)], null, FillRule.NonZero);
  },
  tree(design) {
    return treeOf(ClipType.Union, designPaths(design), null, FillRule.EvenOdd);
  },
};
