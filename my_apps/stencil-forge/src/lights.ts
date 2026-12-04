import { engine } from '@paper-cut-kit/core';
import type { Design, Polygon, Pt, SheetBox } from '@paper-cut-kit/core';
import { fullSheetDesign, tracePolygons } from './mask';

/** A candle placed in a carved or scraped area. Its colour fills the whole area it sits in. */
export interface Light {
  /** Sheet mm, origin top-left. */
  x: number;
  y: number;
  /** CSS colour, e.g. "#ff9a2e". */
  color: string;
}

export const LIGHT_PX_PER_MM = 2;
const PROBE_MM = 0.2;

/**
 * Areas a candle can light: every carved-through hole, plus every patch of scraped skin.
 * Computed by the Core_Library engine.
 */
export function carvedRegions(design: Design, sheet: SheetBox, etched: Design = []): Polygon[] {
  const holes = engine.difference(fullSheetDesign(sheet), design);
  return etched.length ? [...holes, ...engine.union(etched, [])] : holes;
}

function probeAt(p: Pt): Design {
  const r = PROBE_MM;
  return [
    {
      outer: [
        { x: p.x - r, y: p.y - r },
        { x: p.x + r, y: p.y - r },
        { x: p.x + r, y: p.y + r },
        { x: p.x - r, y: p.y + r },
      ],
      holes: [],
    },
  ];
}

/** The carved region under `p`, or null when `p` is on solid pumpkin. */
export function regionAt(regions: Polygon[], p: Pt): Polygon | null {
  const probe = probeAt(p);
  for (const region of regions) {
    if (engine.intersect([region], probe).length > 0) return region;
  }
  return null;
}

/** Find a point on an actual scraped patch, closest to the guide's preferred point. */
export function findScrapedAnchor(regions: Polygon[], candidates: Pt[], preferred: Pt): Pt | undefined {
  const ranked = candidates.map((point) => ({
    point,
    distance: Math.hypot(point.x - preferred.x, point.y - preferred.y),
  }));
  ranked.sort((a, b) => a.distance - b.distance);
  return ranked.find(({ point }) => regionAt(regions, point))?.point;
}

/** The printable seam can divide one surface opening into two flat regions. */
function connectedAtSeam(region: Polygon, regions: Polygon[], width: number): Polygon[] {
  const left = region.outer.some(({ x }) => x <= .002);
  const right = region.outer.some(({ x }) => x >= width - .002);
  if (!left && !right) return [region];
  const crosses = (candidate: Polygon, offset: number) => {
    const slide = (p: Pt) => ({ x: p.x + offset, y: p.y });
    return engine.intersect([region], [{
      outer: candidate.outer.map(slide),
      holes: candidate.holes.map((ring) => ring.map(slide)),
    }]).length > 0;
  };
  return [region, ...regions.filter((candidate) => candidate !== region && (
    (left && candidate.outer.some(({ x }) => x >= width - .002) && crosses(candidate, -width + .15)) ||
    (right && candidate.outer.some(({ x }) => x <= .002) && crosses(candidate, width - .15))
  ))];
}

/**
 * Add a light at `p`, replacing any light already in the same carved area so a click
 * recolours that area. Returns the original array when `p` is not on a carved area.
 */
export function placeLight(lights: Light[], regions: Polygon[], p: Pt, color: string, wrapWidth?: number): Light[] {
  const region = regionAt(regions, p);
  if (!region) return lights;
  const connected = wrapWidth ? connectedAtSeam(region, regions, wrapWidth) : [region];
  const kept = lights.filter((l) => regionAt(connected, l) === null);
  return [...kept, { x: p.x, y: p.y, color }];
}

/**
 * Paint each light's colour over the carved area it sits in. Black = unlit. Overlapping
 * lights in one area add together. Row 0 is the sheet top, like the Mask_Texture.
 */
export function paintLights(
  design: Design,
  sheet: SheetBox,
  lights: Light[],
  etched: Design = [],
  pxPerMm: number = LIGHT_PX_PER_MM,
  wrapSurface = false,
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sheet.w * pxPerMm));
  canvas.height = Math.max(1, Math.round(sheet.h * pxPerMm));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (lights.length === 0) return canvas;
  const regions = carvedRegions(design, sheet, etched);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  ctx.lineWidth = pxPerMm; // 1 mm dilation hides the dark fringe at hole edges
  for (const light of lights) {
    const region = regionAt(regions, light);
    if (!region) continue;
    ctx.fillStyle = light.color;
    ctx.strokeStyle = light.color;
    tracePolygons(ctx, wrapSurface ? connectedAtSeam(region, regions, sheet.w) : [region], pxPerMm);
    ctx.fill('evenodd');
  }
  return canvas;
}
