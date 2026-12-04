import {
  closeStroke,
  foldedView,
  History,
  orderMatchScore,
  pressureToHalfWidths,
  PRESETS,
  processStroke,
  removedRegion,
  tryEngine,
  type Design,
  type FoldKind,
  type Polygon,
  type Pt,
  type ReplayResult,
  type SheetBox,
} from '../core';
import { orderDifficulty, type OrderDef } from '../stages';
import { prepareOrderReplay, type RankableCut } from './order-replay';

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
  cuts(): RankableCut[];
  /** Match_Score against the Order's unfolded target, 0 to 1. */
  score(): number;
}

export function createOrderSession(order: OrderDef, target: Design): OrderSession {
  const { sheet, kind } = order;
  const history = new History(sheet, 'paper');
  const targetRemoved = removedRegion(target, sheet);
  const replay = prepareOrderReplay(order);
  const cuts = (): RankableCut[] => history.log().ops.filter((op): op is RankableCut => op.type === 'blade' || op.type === 'gouge');
  const run = (): ReplayResult => replay(cuts());

  let current: ReplayResult = run();

  /** Commit one stroke as one group; roll back if the engine overflows. */
  function commit(op: RankableCut): CutOutcome {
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
    cuts,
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
    score: () => orderMatchScore(removedRegion(current.design, sheet), targetRemoved, orderDifficulty(order.id).cutToleranceMm),
  };
}
