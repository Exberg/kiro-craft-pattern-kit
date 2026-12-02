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

/**
 * Add a light at `p`, replacing any light already in the same carved area so a click
 * recolours that area. Returns the original array when `p` is not on a carved area.
 */
export function placeLight(lights: Light[], regions: Polygon[], p: Pt, color: string): Light[] {
  const region = regionAt(regions, p);
  if (!region) return lights;
  const kept = lights.filter((l) => regionAt([region], l) === null);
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
    tracePolygons(ctx, [region], pxPerMm);
    ctx.fill('evenodd');
  }
  return canvas;
}
