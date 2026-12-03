import { clipperEngine as engine } from './engine-clipper.js';
import type { PolyNode } from './engine.js';
import type { Design, Polygon, Ring, SheetBox } from './types.js';

/** A vertex this close (mm) to the sheet border counts as touching it. */
const EDGE_EPS_MM = 1e-3;

export interface FalloutResult {
  /** Pieces still attached to the material around the sheet. */
  design: Design;
  /** Pieces that fell out. */
  dropped: Polygon[];
}

function collectSolids(node: PolyNode, out: Polygon[]): void {
  if (node.isHole) {
    for (const c of node.children) collectSolids(c, out);
    return;
  }
  const holes = node.children.filter((c) => c.isHole);
  out.push({ outer: node.ring, holes: holes.map((h) => h.ring) });
  for (const h of holes) {
    for (const c of h.children) collectSolids(c, out);
  }
}

function touchesEdge(ring: Ring, sheet: SheetBox): boolean {
  return ring.some(
    (p) =>
      p.x <= EDGE_EPS_MM ||
      p.y <= EDGE_EPS_MM ||
      p.x >= sheet.w - EDGE_EPS_MM ||
      p.y >= sheet.h - EDGE_EPS_MM,
  );
}

/**
 * Drop every piece that no longer reaches the sheet edge. The material past the edge (the rest
 * of the pumpkin, or the hand holding the paper) holds pieces that touch it; a piece your cuts
 * have fully surrounded falls out, like the middle of a carved letter O.
 */
export function dropLoosePieces(design: Design, sheet: SheetBox): FalloutResult {
  const solids: Polygon[] = [];
  for (const n of engine.tree(design)) collectSolids(n, solids);
  const kept: Polygon[] = [];
  const dropped: Polygon[] = [];
  for (const s of solids) (touchesEdge(s.outer, sheet) ? kept : dropped).push(s);
  return dropped.length === 0 ? { design, dropped } : { design: kept, dropped };
}
