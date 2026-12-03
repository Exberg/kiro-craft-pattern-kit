/** Ghost_Wall motion. Pure: no DOM, no clock, no randomness. */

export interface Drifter {
  /** Top-left corner, px. */
  x: number;
  y: number;
  /** Velocity in px/s. Speed is 20 to 40 px/s for drifters made by the game. */
  vx: number;
  vy: number;
  /** Bob phase, radians. */
  phase: number;
  /** Side length of the square ghost, px. */
  size: number;
}

export const BOB_AMPLITUDE = 8;
export const MIN_SPEED = 20;
export const MAX_SPEED = 40;
const BOB_RADIANS_PER_MS = (2 * Math.PI) / 2000;

/** Vertical bob offset in px, within ±BOB_AMPLITUDE. */
export function bobOffset(d: Drifter, tMs: number): number {
  return Math.sin(d.phase + tMs * BOB_RADIANS_PER_MS) * BOB_AMPLITUDE;
}

/** Move one axis and reflect off [lo, hi]. Returns the new position and velocity. */
function stepAxis(p: number, v: number, dt: number, lo: number, hi: number): [number, number] {
  if (hi <= lo) return [lo, v];
  const span = hi - lo;
  // Unfold the motion onto a triangle wave so any dt reflects correctly.
  const u = (((p - lo + v * dt) % (2 * span)) + 2 * span) % (2 * span);
  const reflected = u <= span;
  const pos = lo + (reflected ? u : 2 * span - u);
  // Direction after the move: the sign of v flips once per wall crossing.
  const crossings = Math.floor((p - lo + v * dt) / span);
  const flips = Math.abs(crossings) % 2 === 1;
  return [Math.min(hi, Math.max(lo, pos)), flips ? -v : v];
}

/**
 * Advance every drifter by dtMs. The bob amplitude is reserved at the top and
 * bottom, so x,y plus any bob offset stays inside [0, w] x [0, h].
 */
export function stepDrifters(ds: Drifter[], dtMs: number, bounds: { w: number; h: number }): Drifter[] {
  const dt = Math.max(0, dtMs) / 1000;
  return ds.map((d) => {
    const [x, vx] = stepAxis(d.x, d.vx, dt, 0, bounds.w - d.size);
    const [y, vy] = stepAxis(d.y, d.vy, dt, BOB_AMPLITUDE, bounds.h - d.size - BOB_AMPLITUDE);
    return { ...d, x, y, vx, vy };
  });
}
