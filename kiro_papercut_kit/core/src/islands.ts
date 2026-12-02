import { clipperEngine as engine } from './engine-clipper.js';
import type { PolyNode } from './engine.js';
import type { Design, Polygon, Ring } from './types.js';

export interface IslandResult {
  /** Largest-area solid (outer area minus its holes). */
  main: Polygon;
  /** Every other solid, including solids nested inside holes. */
  islands: Polygon[];
}

function ringArea(r: Ring): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i]!;
    const q = r[(i + 1) % r.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

/** Net material area of a solid: outer area minus the area of its holes. */
function solidArea(p: Polygon): number {
  return ringArea(p.outer) - p.holes.reduce((s, h) => s + ringArea(h), 0);
}

function collectSolids(node: PolyNode, out: Polygon[]): void {
  if (node.isHole) {
    // A hole's children are solids nested inside it.
    for (const c of node.children) collectSolids(c, out);
    return;
  }
  const holes = node.children.filter((c) => c.isHole);
  out.push({ outer: node.ring, holes: holes.map((h) => h.ring) });
  for (const h of holes) {
    for (const c of h.children) collectSolids(c, out);
  }
}

/**
 * Split a design into its largest solid and all other solids (Islands).
 * A solid nested inside another solid's hole is a separate piece, so it is an island.
 *
 * Empty design: there is no piece to call main, so this returns
 * `main = { outer: [], holes: [] }` (an empty polygon) and `islands = []`.
 */
export function detectIslands(design: Design): IslandResult {
  const solids: Polygon[] = [];
  for (const n of engine.tree(design)) collectSolids(n, solids);
  if (solids.length === 0) return { main: { outer: [], holes: [] }, islands: [] };

  let mainIdx = 0;
  let best = solidArea(solids[0]!);
  for (let i = 1; i < solids.length; i++) {
    const a = solidArea(solids[i]!);
    if (a > best) {
      best = a;
      mainIdx = i;
    }
  }
  return {
    main: solids[mainIdx]!,
    islands: solids.filter((_, i) => i !== mainIdx),
  };
}
