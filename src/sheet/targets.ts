import {
  engine,
  foldLinesFor,
  parseSvgPath,
  replay,
  SCHEMA_VERSION,
  type Design,
  type Operation,
  type Result,
} from '../core/index.js';
import type { OrderDef } from '../stages.js';

const PATH_D = /<path\b[^>]*?\sd\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

/** Read every <path d="..."> from the SVG text, parse with parseSvgPath, union them. */
export function parseTargetSvg(svg: string): Result<Design> {
  let design: Design = [];
  let found = false;
  for (const m of svg.matchAll(PATH_D)) {
    found = true;
    const parsed = parseSvgPath(m[1] ?? m[2] ?? '');
    if (!parsed.ok) return parsed;
    design = engine.union(design, parsed.value);
  }
  if (!found) return { ok: false, error: 'no <path d> found in target SVG', offset: 0 };
  return { ok: true, value: design };
}

/**
 * Cut the target through the Order's folds and return the unfolded design in sheet mm.
 * Holes in target polygons are ignored: a hole in a removed region would be a loose piece.
 */
export function unfoldTarget(order: OrderDef, target: Design): Design {
  const lines = foldLinesFor(order.kind, order.sheet);
  if (!lines.ok) throw new Error(`Order ${order.id}: ${lines.error}`);
  const ops: Operation[] = [
    ...lines.value.map((line): Operation => ({ type: 'fold', line })),
    ...target.map((poly): Operation => ({ type: 'gouge', lasso: poly.outer })),
  ];
  return replay({ schemaVersion: SCHEMA_VERSION, sheet: order.sheet, presetName: 'paper', ops }).design;
}
