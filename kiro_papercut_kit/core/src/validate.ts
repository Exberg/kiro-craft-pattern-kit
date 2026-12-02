import { clipperEngine as engine } from './engine-clipper.js';
import { detectIslands } from './islands.js';
import type { MaterialPreset } from './presets.js';
import type { Design, Polygon, Pt, Ring, SheetBox } from './types.js';

/** A bridge strip recorded by the Bridge_Builder: centreline endpoints and strip width. */
export interface BridgeRecord {
  a: Pt;
  b: Pt;
  widthMm: number;
}

export interface Finding {
  kind: 'island' | 'thin-feature' | 'narrow-bridge' | 'sheet-size';
  location: Pt;
  measuredMm?: number;
  limitMm?: number;
}

export interface ValidationReport {
  pieceCount: number;
  passing: boolean;
  findings: Finding[];
}

const EPS = 1e-6;
/** Smallest overlap area (mm²) that counts as "still present" while probing. */
const PRESENT_AREA = 1e-3;
/** Radius slack (mm) so features exactly at the threshold are not reported as thin. */
const OPENING_SLACK = 0.01;

function ringArea(r: Ring): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i]!;
    const q = r[(i + 1) % r.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

const designArea = (d: Design): number =>
  d.reduce((s, p) => s + ringArea(p.outer) - p.holes.reduce((h, r) => h + ringArea(r), 0), 0);

function centroid(r: Ring): Pt {
  return {
    x: r.reduce((s, v) => s + v.x, 0) / r.length,
    y: r.reduce((s, v) => s + v.y, 0) / r.length,
  };
}

const erode = (poly: Polygon, d: number): Design =>
  d <= 0 ? [poly] : engine.offsetClosed(poly, -d);

/**
 * Parts of `poly` thinner than `w`: the solid minus its morphological opening
 * (erode by w/2, dilate back). Corner-rounding crumbs are dropped by an area floor.
 */
function thinRegions(poly: Polygon, w: number): Design {
  // Probe slightly under w/2: eroding a feature of exactly width w collapses it to a
  // degenerate line, which would wrongly report features that are at the threshold.
  const r = w / 2 - OPENING_SLACK;
  const eroded = erode(poly, r);
  const reopened = eroded.flatMap((p) => engine.offsetClosed(p, r));
  const thin = engine.difference([poly], reopened);
  return thin.filter((p) => designArea([p]) > 0.25 * w * w);
}

/** Width of a thin region: twice the deepest erosion of `poly` that still touches it. */
function measureWidth(poly: Polygon, region: Polygon, w: number): number {
  let lo = 0;
  let hi = w / 2;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    const survives = designArea(engine.intersect(erode(poly, mid), [region])) > PRESENT_AREA;
    if (survives) lo = mid;
    else hi = mid;
  }
  return 2 * lo;
}

/**
 * Check a Design against a Material_Preset (Req 11.2-11.7).
 * Passes only when there is exactly one piece and no findings.
 */
export function validate(
  design: Design,
  sheet: SheetBox,
  preset: MaterialPreset,
  bridges: BridgeRecord[],
): ValidationReport {
  const findings: Finding[] = [];

  const { main, islands } = detectIslands(design);
  const pieceCount = main.outer.length === 0 ? 0 : 1 + islands.length;
  for (const isl of islands) findings.push({ kind: 'island', location: centroid(isl.outer) });

  const w = preset.minFeatureWidthMm;
  for (const poly of design) {
    for (const region of thinRegions(poly, w)) {
      findings.push({
        kind: 'thin-feature',
        location: centroid(region.outer),
        measuredMm: measureWidth(poly, region, w),
        limitMm: w,
      });
    }
  }

  for (const b of bridges) {
    if (b.widthMm < preset.minBridgeWidthMm - EPS) {
      findings.push({
        kind: 'narrow-bridge',
        location: { x: (b.a.x + b.b.x) / 2, y: (b.a.y + b.b.y) / 2 },
        measuredMm: b.widthMm,
        limitMm: preset.minBridgeWidthMm,
      });
    }
  }

  const max = preset.maxSheetMm;
  if (sheet.w > max.w + EPS || sheet.h > max.h + EPS) {
    const overW = sheet.w - max.w;
    const overH = sheet.h - max.h;
    const widthIsWorse = overW >= overH;
    findings.push({
      kind: 'sheet-size',
      location: { x: sheet.w / 2, y: sheet.h / 2 },
      measuredMm: widthIsWorse ? sheet.w : sheet.h,
      limitMm: widthIsWorse ? max.w : max.h,
    });
  }

  return { pieceCount, passing: pieceCount === 1 && findings.length === 0, findings };
}
