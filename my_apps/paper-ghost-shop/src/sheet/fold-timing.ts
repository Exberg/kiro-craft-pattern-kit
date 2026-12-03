/** Fold intro timing (design "Fold intro"). Pure. */
export const FOLD_MS = 700;
export const PAUSE_MS = 250;

/** n folds of FOLD_MS with PAUSE_MS between them. */
export function totalDuration(n: number): number {
  if (n <= 0) return 0;
  return n * FOLD_MS + (n - 1) * PAUSE_MS;
}

export interface IntroFrame {
  /** Fold being drawn: the one in progress, or the last one finished. -1 before the first fold. */
  step: number;
  /** Progress of `step`, 0 to 1. */
  t: number;
  /** Folds finished by this time. */
  finished: number;
  /** True once the last fold has finished. */
  done: boolean;
}

/** Frame at `ms` after the intro started, for `n` folds. */
export function frameAt(ms: number, n: number): IntroFrame {
  if (n <= 0) return { step: -1, t: 0, finished: 0, done: true };
  const elapsed = Math.max(0, ms);
  if (elapsed >= totalDuration(n)) return { step: n - 1, t: 1, finished: n, done: true };
  const slot = FOLD_MS + PAUSE_MS;
  const step = Math.floor(elapsed / slot);
  const into = elapsed - step * slot;
  if (into >= FOLD_MS) return { step, t: 1, finished: step + 1, done: false };
  return { step, t: into / FOLD_MS, finished: step, done: false };
}
