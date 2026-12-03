/** Scale factor: 1 mm = 1000 integer units (micrometre grid). */
export const SCALE = 1000;

export const toInt = (v: number): number => Math.round(v * SCALE);

export const toMm = (i: number): number => i / SCALE;
