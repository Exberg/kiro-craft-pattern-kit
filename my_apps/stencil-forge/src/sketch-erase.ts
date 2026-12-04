import type { Pt } from '@paper-cut-kit/core';
import { nearestWrapX } from './projection';

/** Remove only the portions of each line inside the eraser, across the surface seam too. */
export function eraseSketchAt(paths: Pt[][], center: Pt, radius: number, width: number): Pt[][] {
  let changed = false;
  const result = paths.flatMap((path) => {
    if (path.length < 2) return [path];
    const pieces: Pt[][] = [];
    let piece = [path[0]!];
    const finishPiece = () => { if (piece.length > 1) pieces.push(piece); };

    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!;
      const b = path[i]!;
      const ax = nearestWrapX(a.x, center.x, width);
      const dx = nearestWrapX(b.x, ax, width) - ax;
      const dy = b.y - a.y;
      const lengthSquared = dx * dx + dy * dy;
      if (!lengthSquared) continue;
      const offsetX = center.x - ax;
      const offsetY = center.y - a.y;
      const closest = (offsetX * dx + offsetY * dy) / lengthSquared;
      const cross = offsetX * dy - offsetY * dx;
      const reachSquared = (radius * radius - cross * cross / lengthSquared) / lengthSquared;
      const reach = Math.sqrt(Math.max(0, reachSquared));
      const start = Math.max(0, closest - reach);
      const end = Math.min(1, closest + reach);
      if (end <= start) {
        if (piece.length === 0) piece.push(a);
        piece.push(b);
        continue;
      }
      changed = true;
      const at = (t: number): Pt => ({ x: ((ax + t * dx) % width + width) % width, y: a.y + t * dy });
      if (start > 0) {
        if (piece.length === 0) piece.push(a);
        piece.push(at(start));
      }
      finishPiece();
      piece = end < 1 ? [at(end), b] : [];
    }
    finishPiece();
    return pieces;
  });
  return changed ? result : paths;
}
