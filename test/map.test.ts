import { describe, expect, it, vi } from 'vitest';
import { freshProgress } from '../src/game/progress';
import { CLEARINGS, createMapScreen, TOTAL_ORDERS } from '../src/screens/map';
import type { ScreenContext } from '../src/screens/context';
import type { GameEvent } from '../src/game/machine';

function makeCtx(send: (e: GameEvent) => void): ScreenContext {
  const img = () => new Image();
  const assets = new Map<string, unknown>(
    [
      'bg-night.webp', 'icon-lock.webp', 'paper.webp', 'ghost-silhouette.webp',
      'face-neutral.webp', 'face-happy.webp', 'face-angry.webp', 'face-scare.webp',
    ].map((n) => [n, img()]),
  );
  return {
    assets: assets as unknown as ScreenContext['assets'],
    audio: { play: vi.fn() } as unknown as ScreenContext['audio'],
    progress: freshProgress(),
    send,
  };
}

describe('Night map', () => {
  // jsdom has no canvas; the screen skips drawing when there is no 2D context.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

  it('opens only Night 1 with fresh Progress', () => {
    const send = vi.fn();
    const { el } = createMapScreen(makeCtx(send));
    const nodes = [...el.querySelectorAll<HTMLButtonElement>('.night-node')];
    expect(nodes).toHaveLength(3);
    nodes.forEach((n) => n.click());
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ type: 'pick-night', night: 1 });
    expect(el.querySelectorAll('.night-lock')).toHaveLength(2);
    expect(el.querySelector('.served-counter')?.textContent).toContain(`0 / ${TOTAL_ORDERS}`);
  });

  it('positions nodes by percentage of the clearing coordinates', () => {
    const { el } = createMapScreen(makeCtx(vi.fn()));
    const n2 = el.querySelector<HTMLElement>('[data-night="2"]')!;
    expect(parseFloat(n2.style.left)).toBeCloseTo((CLEARINGS[2].x / 1344) * 100, 3);
    expect(parseFloat(n2.style.top)).toBeCloseTo((CLEARINGS[2].y / 756) * 100, 3);
  });

  it('sends open-wall from the wall button', () => {
    const send = vi.fn();
    const { el } = createMapScreen(makeCtx(send));
    el.querySelector<HTMLButtonElement>('.map-wall')!.click();
    expect(send).toHaveBeenCalledWith({ type: 'open-wall' });
  });
});
