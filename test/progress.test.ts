import { describe, expect, it } from 'vitest';
import {
  firstOrderToPlay,
  freshProgress,
  parseProgress,
  servedCount,
  unlockedNights,
} from '../src/game/progress';

describe('progress', () => {
  it('fresh Progress has only Night 1 unlocked', () => {
    const p = freshProgress();
    expect(unlockedNights(p)).toEqual([1]);
    expect(servedCount(p)).toBe(0);
    expect(firstOrderToPlay(p, 1)).toBe('1-1');
  });

  it('serving all of Night 1 unlocks Night 2', () => {
    const p = { ...freshProgress(), served: ['1-1', '1-2', '1-3'] as const };
    expect(unlockedNights({ ...p, served: [...p.served] })).toEqual([1, 2]);
    expect(unlockedNights({ ...p, served: ['1-1', '1-2'] })).toEqual([1]);
  });

  it('firstOrderToPlay picks the first unserved, else the first', () => {
    const p = { ...freshProgress(), served: ['1-1' as const, '1-3' as const] };
    expect(firstOrderToPlay(p, 1)).toBe('1-2');
    expect(firstOrderToPlay({ ...p, served: ['1-1', '1-2', '1-3'] }, 1)).toBe('1-1');
  });

  it('corrupt JSON gives fresh Progress', () => {
    expect(parseProgress('{not json')).toEqual(freshProgress());
    expect(parseProgress(null)).toEqual(freshProgress());
    expect(parseProgress('{"version":2}')).toEqual(freshProgress());
  });

  it('drops unknown order ids', () => {
    const json = JSON.stringify({ ...freshProgress(), served: ['1-1', '9-9'] });
    expect(parseProgress(json).served).toEqual(['1-1']);
  });
});
