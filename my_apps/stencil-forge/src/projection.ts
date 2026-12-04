/**
 * Pumpkin projection math. Pure functions that mirror the Pumpkin_Renderer
 * fragment shader (design.md, "Shader Design"):
 *
 *   uv  = fragCoord / resolution * 2 - 1       (y up)
 *   N   = normalize(uv, sqrt(1 - |uv|^2))      (discard when |uv| > 1)
 *   lon = atan2(N.x, N.z) + viewRot
 *   lat = asin(N.y)
 *   st  = (lon / (2*RAD60), lat / (2*RAD50)) + 0.5
 */

export interface Viewport {
  width: number;
  height: number;
}

export interface SheetSize {
  w: number;
  h: number;
}

export interface LonLat {
  lon: number;
  lat: number;
}

export interface SheetPoint {
  x: number;
  y: number;
}

export const RAD60 = (60 * Math.PI) / 180;
export const RAD50 = (50 * Math.PI) / 180;

/** Half-extents of the Carvable_Region in radians. */
export const CARVABLE_LON = RAD60;
export const CARVABLE_LAT = RAD50;

const TWO_PI = 2 * Math.PI;

/** Wrap an angle into (-π, π]. */
export function wrapAngle(a: number): number {
  const w = a - TWO_PI * Math.floor((a + Math.PI) / TWO_PI);
  // floor puts +π at -π; keep the (-π, π] convention.
  return w === -Math.PI ? Math.PI : w;
}

/**
 * Inverse of the shader projection. `px`, `py` are CSS/canvas pixels with the
 * origin at the top-left (y down). Returns null outside the pumpkin silhouette.
 */
export function screenToSurface(
  px: number,
  py: number,
  viewport: Viewport,
  viewRot: number,
): LonLat | null {
  const x = (px / viewport.width) * 2 - 1;
  const y = 1 - (py / viewport.height) * 2; // flip: shader's gl_FragCoord y is up
  const r2 = x * x + y * y;
  if (!(r2 <= 1)) return null; // also rejects NaN
  const z = Math.sqrt(1 - r2);
  // (x, y, z) is already unit length, so normalize() is the identity.
  const lon = Math.atan2(x, z) + viewRot;
  const lat = Math.asin(Math.max(-1, Math.min(1, y)));
  return { lon, lat };
}

/**
 * Map surface angles to sheet millimetres. The Carvable_Region
 * (lon ±60°, lat ±50°) spans the whole sheet. Sheet origin is top-left with y
 * down, so north (positive latitude) is the top edge.
 */
export function surfaceToStencil(lon: number, lat: number, sheet: SheetSize): SheetPoint {
  const s = lon / (2 * RAD60) + 0.5;
  const t = lat / (2 * RAD50) + 0.5;
  return { x: s * sheet.w, y: (1 - t) * sheet.h };
}

/** Unwrap the whole surface into a printable rectangle. The old front patch sits at its centre. */
export function surfaceToWrap(lon: number, lat: number, sheet: SheetSize): SheetPoint {
  const s = (lon + Math.PI) / TWO_PI;
  return { x: (s - Math.floor(s)) * sheet.w, y: (0.5 - lat / Math.PI) * sheet.h };
}

export function projectWrap(p: SheetPoint, sheet: SheetSize, viewport: Viewport, viewRot: number): SheetPoint | null {
  const lon = wrapAngle((p.x / sheet.w - 0.5) * TWO_PI - viewRot);
  const lat = (0.5 - p.y / sheet.h) * Math.PI;
  if (Math.abs(lon) >= Math.PI / 2) return null;
  return {
    x: (0.5 + Math.sin(lon) * Math.cos(lat) / 2) * viewport.width,
    y: (0.5 - Math.sin(lat) / 2) * viewport.height,
  };
}

export function nearestWrapX(x: number, reference: number, width: number): number {
  return x + Math.round((reference - x) / width) * width;
}

/**
 * Clamp a surface point to the Carvable_Region boundary. Longitude is wrapped
 * to (-π, π] first so rotated views clamp to the nearer edge.
 */
export function clampToCarvable(lon: number, lat: number): LonLat {
  const l = wrapAngle(lon);
  return {
    lon: Math.max(-CARVABLE_LON, Math.min(CARVABLE_LON, l)),
    lat: Math.max(-CARVABLE_LAT, Math.min(CARVABLE_LAT, lat)),
  };
}

/**
 * Closed polyline (first point repeated at the end) tracing the Carvable_Region
 * boundary in (lon, lat), `steps` segments per edge, counter-clockwise from the
 * bottom-left corner.
 */
export function carvableOutline(steps: number): LonLat[] {
  const n = Math.max(1, Math.floor(steps));
  const corners: LonLat[] = [
    { lon: -CARVABLE_LON, lat: -CARVABLE_LAT },
    { lon: CARVABLE_LON, lat: -CARVABLE_LAT },
    { lon: CARVABLE_LON, lat: CARVABLE_LAT },
    { lon: -CARVABLE_LON, lat: CARVABLE_LAT },
  ];
  const out: LonLat[] = [];
  for (let e = 0; e < 4; e++) {
    const a = corners[e]!;
    const b = corners[(e + 1) % 4]!;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      out.push({ lon: a.lon + (b.lon - a.lon) * t, lat: a.lat + (b.lat - a.lat) * t });
    }
  }
  out.push({ ...out[0]! });
  return out;
}
