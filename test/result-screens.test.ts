import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freshProgress } from '../src/game/progress';
import type { GameEvent } from '../src/game/machine';
import { getLastCut, setLastCut } from '../src/game/last-cut';
import type { ScreenContext } from '../src/screens/context';
import { createNightClearedScreen, riseY } from '../src/screens/night-cleared';
import { createResultScreen, scorePercent } from '../src/screens/result';
import { createTimeoutScreen } from '../src/screens/timeout';

describe('result, timeout and night cleared screens', () => {
  let send: ReturnType<typeof vi.fn>;
  function makeCtx(): ScreenContext {
    const names = [
      'bg-shop.webp', 'bg-night.webp', 'paper.webp', 'ghost-silhouette.webp', 'face-neutral.webp',
      'face-happy.webp', 'face-angry.webp', 'face-scare.webp', 'skin-night-1.png',
    ];
    const assets = new Map<string, unknown>(names.map((n) => [n, new Image()]));
    return {
      assets: assets as unknown as ScreenContext['assets'],
      audio: { play: vi.fn() } as unknown as ScreenContext['audio'],
      progress: freshProgress(),
      send: send as unknown as (e: GameEvent) => void,
    };
  }
  beforeEach(() => {
    send = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows ORDER SERVED and NEXT at exactly 70%', () => {
    const s = createResultScreen(makeCtx(), '1-1', 0.7);
    expect(s.el.querySelector('.result-ribbon')!.textContent).toBe('ORDER SERVED');
    expect(s.el.querySelector('.result-score')!.textContent).toBe('70%');
    const b = s.el.querySelector<HTMLButtonElement>('.result-button')!;
    expect(b.textContent).toBe('NEXT');
    b.click();
    expect(send).toHaveBeenCalledWith({ type: 'next' });
  });

  it('shows NOT QUITE and RETRY below 70%', () => {
    const s = createResultScreen(makeCtx(), '1-1', 0.69);
    expect(s.el.querySelector('.result-ribbon')!.textContent).toBe('NOT QUITE');
    expect(s.el.querySelector('.result-score')!.textContent).toBe('69%');
    const b = s.el.querySelector<HTMLButtonElement>('.result-button')!;
    expect(b.textContent).toBe('RETRY');
    b.click();
    expect(send).toHaveBeenCalledWith({ type: 'retry' });
  });

  it('clamps and rounds the percent', () => {
    expect(scorePercent(0.845)).toBe(85);
    expect(scorePercent(2)).toBe(100);
    expect(scorePercent(-1)).toBe(0);
  });

  it('keeps the last cut handoff', () => {
    setLastCut({ order: '1-2', design: [] });
    expect(getLastCut()).toEqual({ order: '1-2', design: [] });
  });

  it('timeout shows the banner and RETRY sends retry', () => {
    const s = createTimeoutScreen(makeCtx(), '1-1');
    expect(s.el.querySelector('.timeout-ribbon')!.textContent).toBe('THE CANDLES DIED');
    s.el.querySelector<HTMLButtonElement>('.timeout-button')!.click();
    expect(send).toHaveBeenCalledWith({ type: 'retry' });
  });

  it('night cleared shows the ribbon and sends cleared-done once', () => {
    const s = createNightClearedScreen(makeCtx(), 1);
    expect(s.el.querySelector('.cleared-ribbon')!.textContent).toBe('NIGHT 1 CLEARED');
    const b = s.el.querySelector<HTMLButtonElement>('.cleared-button')!;
    b.click();
    b.click();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ type: 'cleared-done' });
    s.dispose();
  });

  it('ghosts rise over time', () => {
    expect(riseY(1000, 0, 100)).toBeLessThan(riseY(0, 0, 100));
  });
});
