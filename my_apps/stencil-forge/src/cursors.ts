import type { LoadedAssets } from './assets';
import type { Tool } from './input';

const SIZE = 56;
const ALPHA_CUTOFF = 128;

interface CursorSpec {
  asset: string;
  /** Hotspot as a fraction of the artwork's visible bounds (0,0 = top-left). */
  hotspot: [number, number];
}

const SPECS: Partial<Record<Tool, CursorSpec>> = {
  gouge: { asset: 'scoop.png', hotspot: [0.26, 0.75] },
  blade: { asset: 'precision_knife.png', hotspot: [0, 1] },
  scrape: { asset: 'icon-scrape.svg', hotspot: [0.2, 0.8] },
  light: { asset: 'candle.png', hotspot: [0.5, 0.92] },
};

const FALLBACK: Record<Tool, string> = {
  gouge: 'crosshair',
  blade: 'crosshair',
  scrape: 'crosshair',
  light: 'crosshair',
  none: 'grab',
};

/** Shrinks a large tool image into a small cursor, cropped to its visible pixels. */
function toCursor(img: HTMLImageElement, spec: CursorSpec): string | null {
  if (!img.complete || img.naturalWidth === 0) return null;
  const probe = document.createElement('canvas');
  const probeSize = 256;
  probe.width = probe.height = probeSize;
  const pctx = probe.getContext('2d', { willReadFrequently: true });
  if (!pctx) return null;
  pctx.drawImage(img, 0, 0, probeSize, probeSize);
  const { data } = pctx.getImageData(0, 0, probeSize, probeSize);
  let x0 = probeSize, y0 = probeSize, x1 = -1, y1 = -1;
  for (let y = 0; y < probeSize; y++) {
    for (let x = 0; x < probeSize; x++) {
      if (data[(y * probeSize + x) * 4 + 3]! < ALPHA_CUTOFF) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  const k = img.naturalWidth / probeSize;
  const sx = x0 * k, sy = y0 * k, sw = (x1 - x0 + 1) * k, sh = (y1 - y0 + 1) * k;
  const scale = SIZE / Math.max(sw, sh);
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d');
  if (!octx) return null;
  octx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  const hx = Math.min(w - 1, Math.round(spec.hotspot[0] * (w - 1)));
  const hy = Math.min(h - 1, Math.round(spec.hotspot[1] * (h - 1)));
  return `url("${out.toDataURL('image/png')}") ${hx} ${hy}`;
}

/** CSS `cursor` value for each tool; falls back to a stock cursor when an image can't be used. */
export function buildCursors(assets: LoadedAssets): Record<Tool, string> {
  const result = { ...FALLBACK };
  for (const [tool, spec] of Object.entries(SPECS) as Array<[Tool, CursorSpec]>) {
    try {
      const url = toCursor(assets.get(spec.asset) as HTMLImageElement, spec);
      if (url) result[tool] = `${url}, ${FALLBACK[tool]}`;
    } catch (err) {
      console.warn(`Cursor for "${spec.asset}" could not be built; using a stock cursor.`, err);
    }
  }
  return result;
}
