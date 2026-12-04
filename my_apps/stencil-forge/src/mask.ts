import { PRESETS, toPreview } from '@paper-cut-kit/core';
import type { Design, Polygon, Ring, SheetBox } from '@paper-cut-kit/core';

export const PUMPKIN_SHEET: SheetBox = { ...PRESETS.pumpkin.maxSheetMm };
export const PUMPKIN_SURFACE: SheetBox = { w: 3 * PUMPKIN_SHEET.w, h: 1.8 * PUMPKIN_SHEET.h };

export const MASK_PX_PER_MM = 3;

export function fullSheetDesign(sheet: SheetBox): Design {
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

export function tracePolygons(ctx: CanvasRenderingContext2D, polys: Polygon[], k: number): void {
  ctx.beginPath();
  const ring = (r: Ring) => {
    r.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x * k, p.y * k) : ctx.lineTo(p.x * k, p.y * k)));
    ctx.closePath();
  };
  for (const p of polys) {
    ring(p.outer);
    for (const h of p.holes) ring(h);
  }
}

/**
 * Rasterize a Design into a Mask_Texture canvas in Stencil_Coordinates (sheet mm, origin
 * top-left, row 0 = sheet top). Red = carved through (sheet minus solids), green = scraped
 * skin. Returns null when 2D canvas is unavailable.
 */
export function rasterizeMask(
  design: Design,
  sheet: SheetBox,
  etched: Design = [],
  pxPerMm: number = MASK_PX_PER_MM,
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sheet.w * pxPerMm));
  canvas.height = Math.max(1, Math.round(sheet.h * pxPerMm));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const k = pxPerMm;
  // Everything carved, then clear the solids (holes inside solids stay carved).
  ctx.fillStyle = '#ff0000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000000';
  tracePolygons(ctx, toPreview(design), k);
  ctx.fill('evenodd');
  if (etched.length) {
    ctx.fillStyle = '#00ff00';
    tracePolygons(ctx, etched, k);
    ctx.fill('nonzero');
  }
  return canvas;
}
