import { applyMat, invert, type FoldLine, type Mat3, type Pt } from '@paper-cut-kit/core';

export interface Viewport {
  width: number;
  height: number;
}

/** Snap_Angles in degrees (Req 18.3). */
export const SNAP_ANGLES_DEG = [15, 22.5, 45] as const;

/**
 * View matrix (sheet → screen): rotation by `viewRot` radians about the viewport center.
 * Sheet coordinates share the viewport's pixel frame when `viewRot` is 0. View_Rotation is a
 * view transform only; Design geometry is never modified (Req 18.4).
 */
export function viewMatrix(viewport: Viewport, viewRot: number): Mat3 {
  const cx = viewport.width / 2;
  const cy = viewport.height / 2;
  const c = Math.cos(viewRot);
  const s = Math.sin(viewRot);
  return [c, -s, cx - c * cx + s * cy, s, c, cy - s * cx - c * cy, 0, 0, 1];
}

/** Inverse view matrix (screen → sheet) (Req 18.5). */
export function inverseViewMatrix(viewport: Viewport, viewRot: number): Mat3 {
  return invert(viewMatrix(viewport, viewRot));
}

export function screenToSheet(p: Pt, viewport: Viewport, viewRot: number): Pt {
  return applyMat(inverseViewMatrix(viewport, viewRot), p);
}

export function sheetToScreen(p: Pt, viewport: Viewport, viewRot: number): Pt {
  return applyMat(viewMatrix(viewport, viewRot), p);
}

/** Snap `angle` to the nearest multiple of `step` (same unit as `angle`). Non-positive step returns the angle. */
export function snapAngle(angle: number, step: number): number {
  if (!(step > 0) || !Number.isFinite(angle)) return angle;
  const snapped = Math.round(angle / step) * step;
  return snapped === 0 ? 0 : snapped;
}

/**
 * The fixed vertical center Fold_Line (screen x = width / 2) expressed in sheet coordinates,
 * running from the screen top edge to the screen bottom edge (Req 18.1, 18.4).
 */
export function foldLineInSheet(viewport: Viewport, viewRot: number): FoldLine {
  const x = viewport.width / 2;
  const inv = inverseViewMatrix(viewport, viewRot);
  return {
    a: applyMat(inv, { x, y: 0 }),
    b: applyMat(inv, { x, y: viewport.height }),
  };
}
