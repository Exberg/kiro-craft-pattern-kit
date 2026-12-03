import { clipperEngine as engine } from './engine-clipper.js';
import type { Design, Polygon, Pt, SheetBox } from './types.js';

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

function sheetDesign(sheet: SheetBox): Design {
  return [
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
}

/** Clip `region` to the sheet, then subtract it from `d`; no-op when the clipped area is zero. */
function subtractClipped(d: Design, region: Design, sheet: SheetBox): Design {
  if (region.length === 0) return d;
  const clipped = engine.intersect(region, sheetDesign(sheet));
  if (clipped.length === 0 || !(designArea(clipped) > 0)) return d;
  return engine.difference(d, clipped);
}

/** Subtract a closed lasso polygon from the design (clipped to the sheet). */
export function applyGouge(d: Design, lasso: Polygon, sheet: SheetBox): Design {
  return subtractClipped(d, [lasso], sheet);
}

/**
 * Subtract a blade stroke (open polyline offset by per-sample half-widths,
 * round caps) from the design (clipped to the sheet).
 */
export function applyBlade(
  d: Design,
  path: Pt[],
  halfWidths: number[],
  sheet: SheetBox,
): Design {
  if (path.length === 0) return d;
  return subtractClipped(d, engine.offsetOpen(path, halfWidths), sheet);
}
