/** A point in sheet millimetres. */
export type Pt = { x: number; y: number };

/** Closed ring; the first vertex is not repeated at the end. */
export type Ring = Pt[];

/** A solid region with holes, in sheet mm. */
export type Polygon = { outer: Ring; holes: Ring[] };

/** A set of solid regions with holes, in sheet mm. */
export type Design = Polygon[];

/** Sheet dimensions in mm, origin at (0,0). */
export interface SheetBox {
  w: number;
  h: number;
}

export type ParseOk<T> = { ok: true; value: T };
export type ParseErr = { ok: false; error: string; offset: number };
export type Result<T> = ParseOk<T> | ParseErr;
