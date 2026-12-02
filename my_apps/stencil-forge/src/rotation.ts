const TWO_PI = Math.PI * 2;

/** Wrap an angle in radians into [0, 2π). Non-finite input yields 0. */
export function wrapAngle(rad: number): number {
  if (!Number.isFinite(rad)) return 0;
  const r = rad % TWO_PI;
  const w = r < 0 ? r + TWO_PI : r;
  // r + 2π can round up to exactly 2π for tiny negative r.
  return w >= TWO_PI ? 0 : w;
}

/** Apply a horizontal drag of `dxPx` pixels; dragging one `widthPx` rotates a full 360°. */
export function applyDrag(viewRot: number, dxPx: number, widthPx: number): number {
  if (!(widthPx > 0)) return wrapAngle(viewRot);
  return wrapAngle(viewRot - (dxPx / widthPx) * TWO_PI);
}
