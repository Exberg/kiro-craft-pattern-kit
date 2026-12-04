import type { Operation, OperationLog, SheetBox } from '@paper-cut-kit/core';

export function translateOperation(op: Operation, x: number, y = 0): Operation {
  const offset = (p: { x: number; y: number }) => ({ x: p.x + x, y: p.y + y });
  if (op.type === 'gouge') return { ...op, lasso: op.lasso.map(offset) };
  if (op.type === 'blade' || op.type === 'etch') return { ...op, path: op.path.map(offset) };
  return op;
}

/** Put copies of a seam-crossing stroke at both ends of the flat surface. */
export function wrapOperations(ops: Operation[], width: number): Operation[] {
  return ops.flatMap((op) => {
    if (op.type === 'fold' || op.type === 'unfold') return [op];
    const points = op.type === 'gouge' ? op.lasso : op.path;
    const radius = op.type === 'gouge' ? 0 : Math.max(0, ...op.halfWidths);
    const left = Math.min(...points.map(({ x }) => x)) - radius;
    const right = Math.max(...points.map(({ x }) => x)) + radius;
    return [-width, 0, width]
      .filter((offset) => left + offset < width && right + offset >= 0)
      .map((offset) => offset ? translateOperation(op, offset) : op);
  });
}

export function centreLegacyLog(log: OperationLog, sheet: SheetBox): OperationLog {
  const x = (sheet.w - log.sheet.w) / 2;
  const y = (sheet.h - log.sheet.h) / 2;
  return { ...log, sheet, ops: log.ops.map((op) => translateOperation(op, x, y)) };
}
