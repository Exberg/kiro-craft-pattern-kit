import { PRESETS, toPreview } from '@paper-cut-kit/core';
import type { Design, GhostBridge, Polygon, Ring, SheetBox } from '@paper-cut-kit/core';

/** Sheet size of the pumpkin preset (300 x 250 mm). */
export const PUMPKIN_SHEET: SheetBox = { ...PRESETS.pumpkin.maxSheetMm };

/** Mask_Texture resolution in pixels per sheet mm. */
export const MASK_PX_PER_MM = 3;

/** A fresh full-sheet Design with no cuts: one solid rectangle covering the sheet. */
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

export interface PreviewLayers {
  /** Provisional islands, drawn in the green channel. */
  islands?: Polygon[];
  /** Ghost_Bridges, drawn in the blue channel as segments of their width. */
  ghostBridges?: GhostBridge[];
}

function tracePolygons(ctx: CanvasRenderingContext2D, polys: Polygon[], k: number): void {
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
 * top-left, row 0 = sheet top). Red = carved (sheet minus solids), green = provisional
 * island, blue = Ghost_Bridge. Returns null when 2D canvas is unavailable.
 */
export function rasterizeMask(
  design: Design,
  sheet: SheetBox,
  layers: PreviewLayers = {},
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
  if (layers.islands?.length) {
    ctx.fillStyle = '#00ff00';
    tracePolygons(ctx, layers.islands, k);
    ctx.fill('evenodd');
  }
  if (layers.ghostBridges?.length) {
    ctx.strokeStyle = '#0000ff';
    ctx.lineCap = 'butt';
    for (const g of layers.ghostBridges) {
      ctx.lineWidth = g.widthMm * k;
      ctx.beginPath();
      ctx.moveTo(g.a.x * k, g.a.y * k);
      ctx.lineTo(g.b.x * k, g.b.y * k);
      ctx.stroke();
    }
  }
  return canvas;
}
