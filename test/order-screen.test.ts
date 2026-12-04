import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freshProgress } from '../src/game/progress';
import { initialState, reduce, type GameEvent } from '../src/game/machine';
import { foldedRegion, matchScore, removedRegion, type Pt } from '../src/core';
import { getLastCut } from '../src/game/last-cut';
import { targetSvg } from '../src/sheet/target-assets';
import { parseTargetSvg, unfoldTarget } from '../src/sheet/targets';
import { NIGHTS, orderDifficulty, type OrderDef } from '../src/stages';
import { TUTORIAL_STEPS } from '../src/game/tutorial';
import {
  CLOSE_LOOP_TEXT,
  DEFAULT_PRESSURE,
  REQUEST_BUBBLE_MS,
  SHEET_CANVAS,
  SHEET_PAD,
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
    expect(orderLabel('1-3')).toBe('NIGHT 1 \u00b7 2/3');
    expect(orderLabel('1-2')).toBe('NIGHT 1 \u00b7 3/3');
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
      'face-angry.webp', 'face-scare.webp', 'candle-unlit.webp', 'flame.webp',
      'skin-night-1.png', 'skin-night-2.png', 'skin-night-3.png',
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

  it('holds the request bubble until the tutorial ends, then shows it for 3 s', () => {
    const s = createOrderScreen(makeCtx(), '1-1', 0);
    const request = s.el.querySelector<HTMLElement>('.request-bubble')!;
    const guide = s.el.querySelector<HTMLElement>('button.guide-bubble')!;
    expect(guide.hidden).toBe(false);
    expect(request.hidden).toBe(true);
    vi.advanceTimersByTime(10_000);
    expect(request.hidden).toBe(true);
    s.setTutorialStep(null);
    expect(guide.hidden).toBe(true);
    expect(request.hidden).toBe(false);
    vi.advanceTimersByTime(REQUEST_BUBBLE_MS + 1);
    expect(request.hidden).toBe(true);
    s.dispose();
  });

  it('quotes the real Night 1 pass mark in the tutorial', () => {
    const percent = Math.round(orderDifficulty('1-1').passScore * 100);
    expect(TUTORIAL_STEPS.at(-1)!.text).toContain(`${percent}%`);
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
    // Drive frames at the candle clock's maximum step.
    let t = 0;
    const frames = NIGHTS[0].orders[0].candleSeconds * 4;
    for (let i = 0; i <= frames && !send.mock.calls.length; i++) {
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
    expect(send.mock.calls[0]![0]).toEqual({ type: 'serve', score: 0 });
    s.dispose();
  });

  it('pauses the candle clock while the enlarged target is open and resumes on close', () => {
    const s = createOrderScreen(makeCtx(), '1-1');
    const dialog = s.el.querySelector('dialog')!;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => {
      dialog.removeAttribute('open');
      dialog.dispatchEvent(new Event('close'));
    };
    s.el.querySelector<HTMLButtonElement>('.order-zoom')!.click();
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('canvas')!.width).toBeGreaterThan(s.el.querySelector<HTMLCanvasElement>('.order-thumb')!.width);
    let now = 0;
    const advance = (frames: number) => {
      for (let i = 0; i < frames; i++) rafCallbacks.shift()?.(now += 250);
    };
    const frames = NIGHTS[0].orders[0].candleSeconds * 4;
    advance(frames + 1);
    expect(send).not.toHaveBeenCalled();
    dialog.querySelector('button')!.click();
    expect(dialog.open).toBe(false);
    advance(frames + 1);
    expect(send).toHaveBeenCalledWith({ type: 'candles-out' });
    s.dispose();
  });

  it('freezes the candle clock until Resume and preserves the time already spent', () => {
    const s = createOrderScreen(makeCtx(), '1-1');
    const dialog = s.el.querySelector<HTMLDialogElement>('.pause-dialog')!;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => {
      dialog.removeAttribute('open');
      dialog.dispatchEvent(new Event('close'));
    };
    let now = 0;
    const advance = (frames: number) => {
      for (let i = 0; i < frames; i++) rafCallbacks.shift()?.(now += 250);
    };
    const totalFrames = NIGHTS[0].orders[0].candleSeconds * 4;
    advance(9);
    s.el.querySelector<HTMLButtonElement>('.order-pause')!.click();
    expect(dialog.open).toBe(true);
    expect(s.el.querySelector<HTMLButtonElement>('.order-serve')!.disabled).toBe(true);
    advance(totalFrames * 2);
    expect(send).not.toHaveBeenCalled();
    dialog.querySelector('button')!.click();
    advance(totalFrames - 8);
    expect(send).not.toHaveBeenCalled();
    advance(1);
    expect(send).toHaveBeenCalledWith({ type: 'candles-out' });
    s.dispose();
  });

  it('keeps committed cuts through pause and ignores attempted cuts until resumed', () => {
    const order = NIGHTS[0].orders[0];
    const s = createOrderScreen(makeCtx(), order.id);
    const dialog = s.el.querySelector<HTMLDialogElement>('.pause-dialog')!;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => {
      dialog.removeAttribute('open');
      dialog.dispatchEvent(new Event('close'));
    };
    const sheet = s.el.querySelector<HTMLCanvasElement>('.order-sheet')!;
    s.el.querySelector<HTMLButtonElement>('[data-tool="gouge"]')!.click();
    drawTarget(sheet, order);
    s.el.querySelector<HTMLButtonElement>('.order-pause')!.click();
    s.el.querySelector<HTMLButtonElement>('[data-tool="undo"]')!.click();
    const cutCount = play.mock.calls.filter(([sound]) => sound === 'sfx-cut').length;
    drawTarget(sheet, order);
    expect(play.mock.calls.filter(([sound]) => sound === 'sfx-cut')).toHaveLength(cutCount);
    dialog.querySelector('button')!.click();
    s.el.querySelector<HTMLButtonElement>('.order-serve')!.click();
    expect(getLastCut()?.cuts).toHaveLength(cutCount);
    expect(send.mock.calls[0]![0].score).toBeGreaterThan(orderDifficulty(order.id).passScore);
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

  it('keeps Serve disabled until the tutorial is finished and releases Peek on keyup or blur', () => {
    const screen = createOrderScreen(makeCtx(), '1-1', 0);
    const guide = screen.el.querySelector<HTMLButtonElement>('button.guide-bubble')!;
    const serve = screen.el.querySelector<HTMLButtonElement>('.order-serve')!;
    const peek = screen.el.querySelector<HTMLButtonElement>('[data-tool="peek"]')!;
    expect(guide.hidden).toBe(false);
    expect(serve.disabled).toBe(true);
    serve.click();
    expect(send).not.toHaveBeenCalled();
    guide.click();
    expect(send).toHaveBeenCalledWith({ type: 'tutorial-next' });
    peek.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect(peek.getAttribute('aria-pressed')).toBe('true');
    peek.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }));
    expect(peek.getAttribute('aria-pressed')).toBe('false');
    peek.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    peek.dispatchEvent(new FocusEvent('blur'));
    expect(peek.getAttribute('aria-pressed')).toBe('false');
    screen.setTutorialStep(null);
    expect(serve.disabled).toBe(false);
    screen.dispose();
  });

  function drawTarget(
    canvas: HTMLCanvasElement,
    order: OrderDef,
    trace: (outline: Pt[]) => Pt[] = (outline) => outline,
  ): void {
    const { w, h } = SHEET_CANVAS;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, w, h));
    const fit = fitTransform(boundsOf(foldedRegion(order.kind, order.sheet).outer), w, h, SHEET_PAD);
    const target = parseTargetSvg(targetSvg(order.id));
    if (!target.ok) throw new Error(target.error);
    function pointer(type: string, point: Pt): void {
      const event = new MouseEvent(type, {
        clientX: point.x * fit.scale + fit.ox,
        clientY: point.y * fit.scale + fit.oy,
        cancelable: true,
      });
      Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: 'mouse' } });
      canvas.dispatchEvent(event);
    }
    for (const { outer: outline } of target.value) {
      const outer = trace(outline);
      if (outer.length === 0) continue;
      pointer('pointerdown', outer[0]!);
      for (const point of outer.slice(1)) pointer('pointermove', point);
      pointer('pointerup', outer[0]!);
    }
  }

  it('serves a rough first skull with facial features, displaced dashes and missing decorations', () => {
    const order = NIGHTS[0].orders[0];
    const screen = createOrderScreen(makeCtx(), order.id);
    screen.el.querySelector<HTMLButtonElement>('[data-tool="gouge"]')!.click();
    drawTarget(screen.el.querySelector<HTMLCanvasElement>('.order-sheet')!, order, (outline) => {
      const bounds = boundsOf(outline);
      const cx = (bounds.minX + bounds.maxX) / 2;
      const cy = (bounds.minY + bounds.maxY) / 2;
      if (cx > 180 || cy > 160) return [];
      if (Math.hypot(cx - 120, cy - 98) > 52) {
        return outline.map(({ x, y }) => ({ x: 120 + (x - 120) * 1.2, y: 98 + (y - 98) * 1.2 }));
      }
      return outline.map(({ x, y }) => ({ x: 120 + (cx - 120) * 0.85 + (x - cx) * 0.75, y: cy + 3 + (y - cy) * 0.75 }));
    });
    screen.el.querySelector<HTMLButtonElement>('.order-serve')!.click();
    const target = parseTargetSvg(targetSvg(order.id));
    if (!target.ok) throw new Error(target.error);
    const cuts = removedRegion(getLastCut()!.design, order.sheet);
    const expected = removedRegion(unfoldTarget(order, target.value), order.sheet);
    const exactScore = matchScore(cuts, expected);
    expect(exactScore).toBeLessThan(orderDifficulty(order.id).passScore);
    expect(send.mock.calls[0]![0].score).toBeGreaterThanOrEqual(orderDifficulty(order.id).passScore);
    screen.dispose();
  });

  it.each([0, 2])('plays all nine orders with a %i mm tracing offset and unlocks all three nights', (offset) => {
    let game = initialState({ ...freshProgress(), skin: 'saved skin' });
    game = reduce(game, { type: 'enter' });
    for (const night of NIGHTS) {
      game = reduce(game, { type: 'pick-night', night: night.id });
      for (const order of night.orders) {
        if (game.screen.name === 'fold-intro') game = reduce(game, { type: 'intro-done' });
        expect(game.screen).toMatchObject({ name: 'order', order: order.id });
        if (game.screen.name !== 'order') throw new Error('Expected order screen.');
        let submitted: number | undefined;
        const screen = createOrderScreen({
          ...makeCtx(),
          progress: game.progress,
          send(event) {
            game = reduce(game, event);
            if (event.type === 'serve') submitted = event.score;
          },
        }, order.id, game.screen.tutorialStep);
        while (game.screen.name === 'order' && game.screen.tutorialStep !== null) {
          screen.el.querySelector<HTMLButtonElement>('button.guide-bubble')!.click();
          screen.setTutorialStep(game.screen.tutorialStep);
        }
        screen.el.querySelector<HTMLButtonElement>('[data-tool="gouge"]')!.click();
        drawTarget(screen.el.querySelector<HTMLCanvasElement>('.order-sheet')!, order,
          (outline) => outline.map(({ x, y }) => ({ x: x + offset, y: y + offset })));
        screen.el.querySelector<HTMLButtonElement>('.order-serve')!.click();
        expect(submitted, order.id).toBeGreaterThanOrEqual(orderDifficulty(order.id).passScore);
        expect(game.screen).toMatchObject({ name: 'result', passed: true, order: order.id });
        game = reduce(game, { type: 'next' });
        screen.dispose();
      }
      expect(game.screen).toEqual({ name: 'night-cleared', night: night.id });
      game = reduce(game, { type: 'cleared-done' });
    }
    expect(game.progress.served).toEqual(NIGHTS.flatMap((night) => night.orders.map((order) => order.id)));
  });

  it('exports the close-loop message', () => {
    expect(CLOSE_LOOP_TEXT).toBe('Close the loop.');
  });
});
