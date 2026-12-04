/**
 * Handoff from the Order screen to the result screen. The machine's `result` Screen carries only the
 * score, so the Order screen stores the player's unfolded design here just before it sends `serve`.
 */
import type { Design } from '../core';
import type { RankableCut } from '../sheet/order-replay';
import type { OrderId } from '../stages';

export interface LastCut {
  order: OrderId;
  design: Design;
  cuts?: RankableCut[];
}

let last: LastCut | null = null;

export function setLastCut(cut: LastCut): void {
  last = cut;
}

export function getLastCut(): LastCut | null {
  return last;
}
