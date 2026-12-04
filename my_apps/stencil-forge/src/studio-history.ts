interface Action { label: string; undo(): boolean; redo(): boolean; }

export function createStudioHistory(changed: () => void) {
  const done: Action[] = [];
  const pending: Action[] = [];
  const history = {
    record(action: Action) {
      done.push(action);
      pending.length = 0;
      changed();
    },
    reset() {
      done.length = 0;
      pending.length = 0;
      changed();
    },
    canUndo: () => done.length > 0,
    canRedo: () => pending.length > 0,
    undo() {
      const action = done.at(-1);
      if (!action?.undo()) return false;
      pending.push(done.pop()!);
      changed();
      return true;
    },
    redo() {
      const action = pending.at(-1);
      if (!action?.redo()) return false;
      done.push(pending.pop()!);
      changed();
      return true;
    },
    entries: () => done.slice(-6).map(({ label }) => label).reverse(),
  };
  return history;
}
