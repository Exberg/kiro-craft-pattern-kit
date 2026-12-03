import { clipperEngine as engine } from './engine-clipper.js';
import {
  applyFold,
  cutRegionThroughFold,
  initialFoldState,
  unfold,
  type FoldState,
} from './fold.js';
import type { Operation, OperationLog } from './ops.js';
import { dropLoosePieces } from './pieces.js';
import type { Design, Polygon, SheetBox } from './types.js';

export interface ReplayResult {
  /** Material still attached after every cut, in sheet mm. */
  design: Design;
  /** Scraped surface, always inside `design`. */
  etched: Design;
  /** Fold state after the last op (identity layer only when no folds are active). */
  foldState: FoldState;
  /** Pieces that fell out during the most recent op. */
  dropped: Polygon[];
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

function clipToSheet(region: Design, sheet: SheetBox): Design {
  return engine.intersect(region, sheetDesign(sheet));
}

/** The starting state: the full sheet, nothing etched, no folds. */
export function initialState(sheet: SheetBox): ReplayResult {
  return { design: sheetDesign(sheet), etched: [], foldState: initialFoldState(sheet), dropped: [] };
}

/** Subtract a cut region, drop pieces it set loose, and trim the etch to what is left. */
function cut(state: ReplayResult, region: Design, sheet: SheetBox): ReplayResult {
  if (region.length === 0) return { ...state, dropped: [] };
  const { design, dropped } = dropLoosePieces(engine.difference(state.design, clipToSheet(region, sheet)), sheet);
  const etched = state.etched.length ? engine.intersect(state.etched, design) : state.etched;
  return { ...state, design, etched, dropped };
}

/** Apply one operation to a replay state; returns the new state. Inputs are not mutated. */
export function applyOperation(state: ReplayResult, op: Operation, sheet: SheetBox): ReplayResult {
  const { foldState } = state;
  switch (op.type) {
    case 'gouge':
      // Cuts are expressed in folded-view coordinates; map through every layer into sheet space.
      return cut(state, cutRegionThroughFold(foldState, [{ outer: op.lasso, holes: [] }]), sheet);
    case 'blade':
      if (op.path.length === 0) return { ...state, dropped: [] };
      return cut(state, cutRegionThroughFold(foldState, engine.offsetOpen(op.path, op.halfWidths)), sheet);
    case 'etch': {
      if (op.path.length === 0) return { ...state, dropped: [] };
      const region = cutRegionThroughFold(foldState, engine.offsetOpen(op.path, op.halfWidths));
      if (region.length === 0) return { ...state, dropped: [] };
      const etched = engine.intersect(engine.union(state.etched, region), state.design);
      return { ...state, etched, dropped: [] };
    }
    case 'fold':
      return { ...state, foldState: applyFold(foldState, op.line), dropped: [] };
    case 'unfold':
      // LIFO: pops only the most recent fold. With no active folds, `unfold` is a no-op.
      return { ...state, foldState: unfold(foldState), dropped: [] };
  }
}

/**
 * Deterministically rebuild the state from an Operation_Log, starting from the
 * full Sheet rectangle and applying ops in order.
 */
export function replay(log: OperationLog): ReplayResult {
  let state = initialState(log.sheet);
  for (const op of log.ops) state = applyOperation(state, op, log.sheet);
  return state;
}
