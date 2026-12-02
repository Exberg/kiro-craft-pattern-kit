import { addBridges } from './bridges.js';
import { initialFoldState, type FoldState } from './fold.js';
import { detectIslands } from './islands.js';
import type { Operation } from './ops.js';
import type { MaterialPreset } from './presets.js';
import { applyOperation } from './replay.js';
import type { Design, Polygon, Pt, SheetBox } from './types.js';

export interface GhostBridge {
  a: Pt;
  b: Pt;
  widthMm: number;
}

export interface ProvisionalResult {
  /** Design after the candidate op and its bridges. */
  design: Design;
  /** Islands produced by the candidate op, before bridging. */
  islands: Polygon[];
  /** One segment per bridge the Bridge_Builder inserted, in bridge order. */
  ghostBridges: GhostBridge[];
  /** The candidate op followed by its bridge ops; commit these as one Commit_Group. */
  ops: Operation[];
}

/**
 * Compute the live preview of a candidate op without committing anything (Req 14.1).
 *
 * Pure: neither `design` nor `ctx.foldState` is mutated. The op is applied through
 * `foldState` when given, otherwise against an unfolded sheet.
 *
 * Ghost bridges: `addBridges` emits one bridge per island it connects, unless an earlier
 * bridge strip already overlaps a later island, in which case that island gets no bridge of
 * its own and `ghostBridges.length < islands.length`. When the Bridge_Builder cannot
 * reconnect every island inside the Sheet, no bridges are reported (`ghostBridges` is empty
 * and `ops` is just the candidate op) and `islands` still lists the disconnected pieces.
 */
export function computeProvisional(
  design: Design,
  op: Operation,
  ctx: { sheet: SheetBox; preset: MaterialPreset; foldState?: FoldState },
): ProvisionalResult {
  const foldState = ctx.foldState ?? initialFoldState(ctx.sheet);
  const cut = applyOperation({ design, foldState }, op, ctx.sheet).design;
  const { islands } = detectIslands(cut);
  if (islands.length === 0) return { design: cut, islands, ghostBridges: [], ops: [op] };

  const bridged = addBridges(cut, ctx.sheet, ctx.preset);
  if (!bridged.ok) return { design: cut, islands, ghostBridges: [], ops: [op] };

  const bridgeOps = bridged.value.ops;
  return {
    design: bridged.value.design,
    islands,
    ghostBridges: bridgeOps.map((b) => ({ a: b.a, b: b.b, widthMm: b.widthMm })),
    ops: [op, ...bridgeOps],
  };
}
