import { foldLinesFor, replay, SCHEMA_VERSION, type Operation } from '../core/index.js';
import type { OrderDef } from '../stages.js';

export type RankableCut = Extract<Operation, { type: 'blade' | 'gouge' }>;

export function prepareOrderReplay(order: OrderDef) {
  const lines = foldLinesFor(order.kind, order.sheet);
  if (!lines.ok) throw new Error(`Order ${order.id}: ${lines.error}`);
  const folds = lines.value.map((line): Operation => ({ type: 'fold', line }));
  return (cuts: RankableCut[]) => replay({
    schemaVersion: SCHEMA_VERSION,
    sheet: order.sheet,
    presetName: 'paper',
    ops: [...folds, ...cuts],
  });
}
