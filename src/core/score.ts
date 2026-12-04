import { clipperEngine as engine } from './engine-clipper.js';
import type { Design, Pt, SheetBox } from './types.js';

function ringArea(r: Pt[]): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i]!;
    const q = r[(i + 1) % r.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

/** Area of a Design in mm², with holes subtracted. */
export function designArea(d: Design): number {
  let a = 0;
  for (const p of d) {
    a += ringArea(p.outer);
    for (const h of p.holes) a -= ringArea(h);
  }
  return a;
}

/** The part of the sheet that a Design does not cover (sheet minus design). */
export function removedRegion(design: Design, sheet: SheetBox): Design {
  const full: Design = [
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
  return engine.difference(full, design);
}

/**
 * Intersection over union of two regions, 0 to 1.
 * Two empty regions score 0, because an Order never has an empty target.
 */
export function matchScore(a: Design, b: Design): number {
  const inter = designArea(engine.intersect(a, b));
  const union = designArea(a) + designArea(b) - inter;
  if (!(union > 0)) return 0;
  return Math.min(1, Math.max(0, inter / union));
}

function expandCuts(cuts: Design, toleranceMm: number): Design {
  return cuts.reduce<Design>(
    (expanded, cut) => engine.union(expanded, engine.offsetClosed(cut, toleranceMm)),
    [],
  );
}

/** Give nearby cuts partial credit while still checking target coverage and stray cuts. */
export function orderMatchScore(cuts: Design, target: Design, toleranceMm: number): number {
  const cutArea = designArea(cuts);
  const targetArea = designArea(target);
  if (cutArea <= 0 || targetArea <= 0) return 0;

  const precision = Math.min(1, designArea(engine.intersect(cuts, expandCuts(target, toleranceMm))) / cutArea);
  const coverage = Math.min(1, designArea(engine.intersect(target, expandCuts(cuts, toleranceMm))) / targetArea);
  if (precision + coverage <= 0) return 0;

  const nearbyScore = (2 * precision * coverage) / (precision + coverage);
  return 0.8 * nearbyScore + 0.2 * matchScore(cuts, target);
}
