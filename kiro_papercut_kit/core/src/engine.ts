import type { Design, Polygon, Pt, Result, Ring } from './types.js';

/** One node of the polygon nesting tree. */
export interface PolyNode {
  ring: Ring;
  isHole: boolean;
  children: PolyNode[];
}

/**
 * Backend seam for polygon boolean, offset, and nesting operations.
 *
 * Error convention: methods return plain `Design`/`PolyNode[]` values and
 * THROW `EngineOverflowError` when a coordinate leaves the backend's
 * safe-integer range. Callers that need a `Result` use `tryEngine(() => ...)`.
 */
export interface GeometryEngine {
  difference(subject: Design, clip: Design): Design;
  union(a: Design, b: Design): Design;
  intersect(subject: Design, clip: Design): Design;
  /** Round caps, per-sample half-widths (mm). */
  offsetOpen(path: Pt[], halfWidths: number[]): Design;
  offsetClosed(poly: Polygon, delta: number): Design;
  /** Resolve a possibly self-intersecting ring into simple polygons using the NonZero fill rule. */
  resolveNonZero(ring: Ring): Design;
  /**
   * PolyTree: outer rings are solids, their direct children are holes,
   * grandchildren are nested solids (Islands inside holes), and so on.
   */
  tree(design: Design): PolyNode[];
}

/** Thrown by an engine when coordinates exceed the backend's safe-integer range. */
export class EngineOverflowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineOverflowError';
  }
}

/** Run an engine call and convert an overflow throw into an error `Result`. */
export function tryEngine<T>(fn: () => T): Result<T> {
  try {
    return { ok: true, value: fn() };
  } catch (e) {
    if (e instanceof EngineOverflowError) {
      return { ok: false, error: e.message, offset: 0 };
    }
    throw e;
  }
}
