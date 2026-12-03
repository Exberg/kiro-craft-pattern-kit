import type { FoldLine } from './fold.js';
import type { Polygon, Result, SheetBox } from './types.js';

export type FoldKind = 'half' | 'quarter' | 'eighth';

/** Fold lines that produce `kind` on `sheet`, in the order they are applied. */
export function foldLinesFor(kind: FoldKind, sheet: SheetBox): Result<FoldLine[]> {
  const { w, h } = sheet;
  if (kind === 'eighth' && w !== h) {
    return { ok: false, error: `eighth fold needs a square sheet, got ${w} x ${h}`, offset: 0 };
  }
  const lines: FoldLine[] = [{ a: { x: w / 2, y: h }, b: { x: w / 2, y: 0 } }];
  if (kind !== 'half') lines.push({ a: { x: 0, y: h / 2 }, b: { x: w, y: h / 2 } });
  if (kind === 'eighth') lines.push({ a: { x: w / 2, y: h / 2 }, b: { x: w, y: h } });
  return { ok: true, value: lines };
}

/** The stationary region every layer stacks onto after folding with `kind`. */
export function foldedRegion(kind: FoldKind, sheet: SheetBox): Polygon {
  const { w, h } = sheet;
  const outer =
    kind === 'half'
      ? [
          { x: w / 2, y: 0 },
          { x: w, y: 0 },
          { x: w, y: h },
          { x: w / 2, y: h },
        ]
      : kind === 'quarter'
        ? [
            { x: w / 2, y: h / 2 },
            { x: w, y: h / 2 },
            { x: w, y: h },
            { x: w / 2, y: h },
          ]
        : [
            { x: w / 2, y: h / 2 },
            { x: w, y: h },
            { x: w / 2, y: h },
          ];
  return { outer, holes: [] };
}
