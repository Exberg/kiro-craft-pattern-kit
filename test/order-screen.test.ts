import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freshProgress } from '../src/game/progress';
import type { GameEvent } from '../src/game/machine';
import { TUTORIAL_STEPS } from '../src/game/tutorial';
import {
  CLOSE_LOOP_TEXT,
  DEFAULT_PRESSURE,
  boundsOf,
  canvasToMm,
  clientToCanvas,
  clientToMm,
  containBox,
  createOrderScreen,
  cssDistToMm,
  fitTransform,
  orderLabel,
  pointerPressure,
} from '../src/screens/order';
import type { ScreenContext } from '../src/screens/context';

describe('order screen pure helpers', () => {
  const b = boundsOf([{ x: 100, y: 0 }, { x: 200, y: 200 }]);

  it('fit transform centers the bounds inside the padding', () => {
    const fit = fitTransform(b, 1000, 480, 24);
    expect(fit.scale).toBeCloseTo((480 - 48) / 200);
    // center of bounds (150, 100) lands on the canvas center
    expect(150 * fit.scale + fit.ox).toBeCloseTo(500);
    expect(100 * fit.scale + fit.oy).toBeCloseTo(240);
  });

  it('canvasToMm inverts the fit transform', () => {
    const fit = fitTransform(b, 1000, 480, 24);
    const mm = canvasToMm({ x: 150 * fit.scale + fit.ox, y: 30 * fit.scale + fit.oy }, fit);
    expect(mm.x).toBeCloseTo(150);
    expect(mm.y).toBeCloseTo(30);
  });

  it('maps client px through the object-fit letterbox', () => {
    // 2000 x 480 css box around a 1000 x 480 canvas: s = 1, letterbox 500 px each side.
    const rect = { left: 10, top: 20, width: 2000, height: 480 };
    expect(containBox(rect, 1000, 480)).toEqual({ s: 1, dx: 500, dy: 0 });
    expect(clientToCanvas(10 + 500 + 250, 20 + 100, rect, 1000, 480)).toEqual({ x: 250, y: 100 });
    const fit = { scale: 2, ox: 50, oy: 0 };
    expect(clientToMm(10 + 500 + 250, 20 + 100, rect, 1000, 480, fit)).toEqual({ x: 100, y: 50 });
  });

  it('converts the 24 css px close distance to mm', () => {
    // 0.5 css px per canvas px, 2 canvas px per mm: 1 css px = 1 mm.
    expect(cssDistToMm(24, 0.5, 2)).toBeCloseTo(24);
    expect(cssDistToMm(24, 1, 4)).toBeCloseTo(6);
  });

  it('uses default pressure for mouse and zero pressure', () => {
    expect(pointerPressure({ pressure: 0.9, pointerType: 'mouse' })).toBe(DEFAULT_PRESSURE);
    expect(pointerPressure({ pressure: 0, pointerType: 'pen' })).toBe(DEFAULT_PRESSURE);
    expect(pointerPressure({ pressure: 0.8, pointerType: 'pen' })).toBe(0.8);
  });

  it('labels the order card', () => {
    expect(orderLabel('2-3')).toBe('NIGHT 2 \u00b7 3/3');
  });
});

describe('order screen', () => {
  let send: ReturnType<typeof vi.fn>;
  let play: ReturnType<typeof vi.fn>;
  let rafCallbacks: Array<(t: number) => void>;

  function makeCtx(): ScreenContext {
    const names = [
      'bg-shop.webp', 'paper.webp', 'ghost-silhouette.webp', 'face-neutral.webp', 'face-happy.webp',
      'face-angry.webp', 'face-scare.webp', 'candle-unlit.webp', 'flame.webp', 'skin-night-1.png',
      'icon-blade.webp', 'icon-gouge.webp', 'icon-undo.webp', 'icon-peek.webp', 'icon-serve.webp',
    ];
    const assets = new Map<string, unknown>(names.map((n) => [n, new Image()]));
    return {
      assets: assets as unknown as ScreenContext['assets'],
      audio: { play } as unknown as ScreenContext['audio'],
      progress: freshProgress(),
      send: send as unknown as (e: GameEvent) => void,
    };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    send = vi.fn();
    play = vi.fn();
    rafCallbacks = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => rafCallbacks.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('builds the grid, tool rail and card label', () => {
    const s = createOrderScreen(makeCtx(), '1-1');
    expect(s.el.querySelectorAll('.order-rail .tool-slot')).toHaveLength(4);
    expect(s.el.querySelector('.order-label')?.textContent).toBe('NIGHT 1 \u00b7 1/3');
    expect(s.el.querySelector<HTMLCanvasElement>('.order-sheet')!.style.touchAction).toBe('none');
    s.dispose();
  });

  it('hides the request bubble after 3 s', () => {
    const s = createOrderScreen(makeCtx(), '1-1');
    const bubble = s.el.querySelector<HTMLElement>('.request-bubble')!;
    expect(bubble.hidden).toBe(false);
    vi.advanceTimersByTime(2999);
    expect(bubble.hidden).toBe(false);
    vi.advanceTimersByTime(2);
    expect(bubble.hidden).toBe(true);
    s.dispose();
  });

  it('shows tutorial text, highlights the target, and sends tutorial-next on tap', () => {
    const s = createOrderScreen(makeCtx(), '1-1', 2);
    const bubble = s.el.querySelector<HTMLElement>('.guide-bubble')!;
    expect(bubble.hidden).toBe(false);
    expect(bubble.textContent).toBe(TUTORIAL_STEPS[2]!.text);
    expect(s.el.querySelector('[data-tool="blade"]')!.classList.contains('is-highlighted')).toBe(true);
    bubble.click();
    expect(send).toHaveBeenCalledWith({ type: 'tutorial-next' });
    s.setTutorialStep(4);
    expect(s.el.querySelector('[data-tool="blade"]')!.classList.contains('is-highlighted')).toBe(false);
    expect(s.el.querySelector('[data-tool="gouge"]')!.classList.contains('is-highlighted')).toBe(true);
    s.setTutorialStep(null);
    expect(bubble.hidden).toBe(true);
    s.dispose();
  });

  it('pauses candles while a tutorial bubble shows and sends candles-out at the end', () => {
    const s = createOrderScreen(makeCtx(), '1-1', 0);
    const run = (frames: number, startMs: number): number => {
      let t = startMs;
      for (let i = 0; i < frames; i++) {
        t += 100;
        const cb = rafCallbacks.shift();
        cb?.(t);
      }
      return t;
    };
    run(50, 0);
    expect(send).not.toHaveBeenCalled();
    s.setTutorialStep(null);
    // 120 s of burn at <= 250 ms per step: drive frames of 250 ms.
    let t = 0;
    for (let i = 0; i < 600 && !send.mock.calls.length; i++) {
      t += 250;
      rafCallbacks.shift()?.(t);
    }
    expect(send).toHaveBeenCalledWith({ type: 'candles-out' });
    expect(play).toHaveBeenCalledWith('sfx-snuff');
    s.dispose();
  });

  it('serve sends the session score once', () => {
    const s = createOrderScreen(makeCtx(), '1-1');
    const serve = s.el.querySelector<HTMLButtonElement>('.order-serve')!;
    serve.click();
    serve.click();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toMatchObject({ type: 'serve', score: expect.any(Number) });
    s.dispose();
  });

  it('dispose is idempotent and stops the frame loop', () => {
    const s = createOrderScreen(makeCtx(), '1-1');
    s.dispose();
    s.dispose();
    const cb = rafCallbacks.shift();
    const before = rafCallbacks.length;
    cb?.(16);
    expect(rafCallbacks.length).toBe(before);
  });

  it('exports the close-loop message', () => {
    expect(CLOSE_LOOP_TEXT).toBe('Close the loop.');
  });
});
