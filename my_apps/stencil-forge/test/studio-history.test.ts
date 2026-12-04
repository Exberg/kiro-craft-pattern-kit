import { describe, expect, it } from 'vitest';
import { createStudioHistory } from '../src/studio-history';

describe('studio history', () => {
  it('undos and redoes interleaved carving and candle actions and drops an abandoned branch', () => {
    const history = createStudioHistory(() => {});
    const active: string[] = [];
    function apply(label: string) {
      active.push(label);
      history.record({
        label,
        undo: () => active.pop() === label,
        redo: () => { active.push(label); return true; },
      });
    }
    apply('Knife cut');
    apply('Placed candle');
    apply('Changed candle colour');
    expect(history.entries()).toEqual(['Changed candle colour', 'Placed candle', 'Knife cut']);
    history.undo();
    history.undo();
    expect(active).toEqual(['Knife cut']);
    history.redo();
    expect(active).toEqual(['Knife cut', 'Placed candle']);
    apply('Cleared candles');
    expect(history.canRedo()).toBe(false);
    history.reset();
    expect(history.canUndo()).toBe(false);
  });
});
