import {
  closeStroke,
  foldedView,
  History,
  matchScore,
  pressureToHalfWidths,
  PRESETS,
  processStroke,
  removedRegion,
  replay,
  SCHEMA_VERSION,
  foldLinesFor,
  tryEngine,
  type Design,
  type FoldKind,
  type Operation,
  type Polygon,
  type Pt,
  type ReplayResult,
  type SheetBox,
} from '@paper-cut-kit/core';
import type { OrderDef } from '../stages';

export type CutOutcome = 'cut' | 'not-closed' | 'empty' | 'engine-error';

export interface OrderSession {
  readonly sheet: SheetBox;
  readonly kind: FoldKind;
  /** Material left on the unfolded sheet. */
  design(): Design;
  /** The Folded_Sheet the player sees and cuts. */
  folded(): Design;
  /** Pieces dropped by the last cut, in sheet mm, for the falling-paper effect. */
  lastDropped(): Polygon[];
  /** Blade stroke in folded-view mm with per-sample pointer pressure. */
  blade(samples: Pt[], pressures: number[]): CutOutcome;
  /** Gouge loop in folded-view mm. */
  gouge(samples: Pt[], closeDistMm: number): CutOutcome;
  undo(): boolean;
  /** Match_Score against the Order's unfolded target, 0 to 1. */
  score(): number;
}

export function createOrderSession(order: OrderDef, target: Design): OrderSession {
  const { sheet, kind } = order;
  const lines = foldLinesFor(kind, sheet);
  if (!lines.ok) throw new Error(`Order ${order.id}: ${lines.error}`);
  const foldOps: Operation[] = lines.value.map((line): Operation => ({ type: 'fold', line }));
  const history = new History(sheet, 'paper');
  const targetRemoved = removedRegion(target, sheet);

  const run = (): ReplayResult =>
    replay({ schemaVersion: SCHEMA_VERSION, sheet, presetName: 'paper', ops: [...foldOps, ...history.log().ops] });

  let current: ReplayResult = run();

  /** Commit one stroke as one group; roll back if the engine overflows. */
  function commit(op: Operation): CutOutcome {
    history.commit([op]);
    const r = tryEngine(run);
    if (!r.ok) {
      history.undo();
      console.error(`Order ${order.id}: engine error: ${r.error}`);
      return 'engine-error';
    }
    current = r.value;
    return 'cut';
  }

  return {
    sheet,
    kind,
    design: () => current.design,
    folded: () => foldedView(current.foldState, current.design),
    lastDropped: () => current.dropped,
    blade(samples, pressures) {
      if (samples.length < 2) return 'empty';
      const path = processStroke(samples, 'blade');
      const halfWidths = pressureToHalfWidths(
        // Resample pressures onto the processed path (smoothing changes the point count).
        path.map((_, i) => pressures[Math.min(pressures.length - 1, Math.round((i * (pressures.length - 1)) / Math.max(1, path.length - 1)))] ?? 0.5),
        PRESETS.paper,
      );
      return commit({ type: 'blade', path, halfWidths });
    },
    gouge(samples, closeDistMm) {
      if (samples.length < 3) return 'empty';
      // Close the raw stroke first, then smooth the ring. Smoothing an open stroke
      // moves its ends apart and can collapse loops with sharp corners.
      const closed = closeStroke(samples, closeDistMm);
      if (!closed.ok) return 'not-closed';
      return commit({ type: 'gouge', lasso: processStroke(closed.value.outer, 'gouge') });
    },
    undo() {
      if (!history.undo()) return false;
      current = run();
      return true;
    },
    score: () => matchScore(removedRegion(current.design, sheet), targetRemoved),
  };
}
