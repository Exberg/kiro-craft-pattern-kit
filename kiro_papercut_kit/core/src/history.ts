import { append, createLog, type Operation, type OperationLog } from './ops.js';
import type { SheetBox } from './types.js';

/**
 * Commit_Group history. Each `commit` records a group of ops (e.g. a cut plus its
 * auto-inserted bridges) that undo and redo as one unit (Req 7.3, 7.4, 14.3).
 */
export class History {
  private groups: Operation[][] = [];
  private redoStack: Operation[][] = [];

  constructor(
    private readonly sheet: SheetBox,
    private readonly presetName: string,
  ) {}

  /** Record a group; clears the redo stack. Empty groups are ignored. */
  commit(ops: Operation[]): void {
    if (ops.length === 0) return;
    this.groups.push([...ops]);
    this.redoStack = [];
  }

  /** Drop the last group. Returns false when there is nothing to undo. */
  undo(): boolean {
    const g = this.groups.pop();
    if (!g) return false;
    this.redoStack.push(g);
    return true;
  }

  /** Re-append the last undone group. Returns false when there is nothing to redo. */
  redo(): boolean {
    const g = this.redoStack.pop();
    if (!g) return false;
    this.groups.push(g);
    return true;
  }

  canUndo(): boolean {
    return this.groups.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** The flat Operation_Log of all committed groups. */
  log(): OperationLog {
    let log = createLog(this.sheet, this.presetName);
    for (const g of this.groups) for (const op of g) log = append(log, op);
    return log;
  }
}
