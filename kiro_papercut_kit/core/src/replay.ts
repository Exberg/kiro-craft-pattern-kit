import { clipperEngine as engine } from './engine-clipper.js';
import {
  applyFold,
  cutRegionThroughFold,
  initialFoldState,
  unfold,
  type FoldState,
} from './fold.js';
import type { Operation, OperationLog } from './ops.js';
import type { Design, SheetBox } from './types.js';

export interface ReplayResult {
  design: Design;
  /** Fold state after the last op (identity layer only when no folds are active). */
  foldState: FoldState;
}

function sheetDesign(sheet: SheetBox): Design {
  return [
    {
      outer: [
        { x: 0, y: 0 },
        { x: sheet.w, y: 0 },
        { x: sheet.w, y: sheet.h },
        { x: 0, y: sheet.h },
      ],
      holes: [],
    },
  ];
}

/** Apply one operation to a replay state; returns the new state. */
export function applyOperation(state: ReplayResult, op: Operation, sheet: SheetBox): ReplayResult {
  const { design, foldState } = state;
  switch (op.type) {
    case 'gouge': {
      // Cuts are expressed in folded-view coordinates; map through every layer into sheet space.
      const region = cutRegionThroughFold(foldState, [{ outer: op.lasso, holes: [] }]);
      return { design: region.length ? engine.difference(design, clipToSheet(region, sheet)) : design, foldState };
    }
    case 'blade': {
      if (op.path.length === 0) return state;
      const region = cutRegionThroughFold(foldState, engine.offsetOpen(op.path, op.halfWidths));
      return { design: region.length ? engine.difference(design, clipToSheet(region, sheet)) : design, foldState };
    }
    case 'fold':
      return { design, foldState: applyFold(foldState, op.line) };
    case 'unfold':
      // Semantics: LIFO (Req 8.5). `unfold` pops only the most recent fold, restoring the
      // layer stack that existed before it. design.md describes a reset to the identity layer;
      // that is the special case of popping the last remaining fold, after which the state is
      // the identity layer over the full Sheet and later cuts apply to the flat sheet while
      // later folds start a fresh stack. With no active folds, `unfold` is a no-op.
      return { design, foldState: unfold(foldState) };
    case 'bridge': {
      // Bridges are already in sheet coordinates and are not routed through folds.
      const strip = engine.intersect(
        engine.offsetOpen([op.a, op.b], [op.widthMm / 2, op.widthMm / 2]),
        sheetDesign(sheet),
      );
      return { design: engine.union(design, strip), foldState };
    }
  }
}

function clipToSheet(region: Design, sheet: SheetBox): Design {
  return engine.intersect(region, sheetDesign(sheet));
}

/**
 * Deterministically rebuild the Design from an Operation_Log, starting from the
 * full Sheet rectangle and applying ops in order.
 */
export function replay(log: OperationLog): ReplayResult {
  let state: ReplayResult = {
    design: sheetDesign(log.sheet),
    foldState: initialFoldState(log.sheet),
  };
  for (const op of log.ops) state = applyOperation(state, op, log.sheet);
  return state;
}
