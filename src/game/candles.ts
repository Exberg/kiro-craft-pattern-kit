export const CANDLE_COUNT = 5;

/** One animation step never burns more than this, so a returning tab cannot snuff several candles at once. */
const MAX_STEP_MS = 250;

export interface CandleClock {
  totalMs: number;
  elapsedMs: number;
  running: boolean;
}

export function tick(c: CandleClock, dtMs: number): CandleClock {
  if (!c.running || !(dtMs > 0)) return c;
  const step = Math.min(dtMs, MAX_STEP_MS);
  return { ...c, elapsedMs: Math.min(c.totalMs, c.elapsedMs + step) };
}

/** Remaining wax per candle, top to bottom, each from 0 (out) to 1 (full). */
export function candleLevels(c: CandleClock): number[] {
  const slice = c.totalMs / CANDLE_COUNT;
  return Array.from({ length: CANDLE_COUNT }, (_, i) => {
    const level = 1 - (c.elapsedMs - i * slice) / slice;
    return Math.min(1, Math.max(0, level));
  });
}

export function isOut(c: CandleClock): boolean {
  return c.elapsedMs >= c.totalMs;
}
