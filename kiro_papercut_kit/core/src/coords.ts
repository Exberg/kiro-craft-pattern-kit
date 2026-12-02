/** Scale factor: 1 mm = 1000 integer units (micrometre grid). */
export const SCALE = 1000;

/** Convert millimetres to integer grid units. */
export const toInt = (v: number): number => Math.round(v * SCALE);

/** Convert integer grid units to millimetres. */
export const toMm = (i: number): number => i / SCALE;
