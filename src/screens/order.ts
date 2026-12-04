/** Screen 5: Order. Cut the Folded_Sheet to match the Customer's Target_Pattern before the candles die. */
import { foldedRegion, type Design, type Polygon, type Pt } from '../core';
import { setLastCut } from '../game/last-cut';
import { candleLevels, isOut, tick, type CandleClock } from '../game/candles';
import { TUTORIAL_STEPS, type ElementKey } from '../game/tutorial';
import { hueShift, SKIN_SIZE } from '../ghost/skin';
import { drawCandleColumn } from '../render/candles';
import { drawGhost, skinToCanvas } from '../render/ghost';
import { designPath2D, drawPaper, drawPatternPreview, type SheetFit } from '../render/sheet';
import { createOrderSession, type OrderSession } from '../sheet/order-session';
import { targetSvg } from '../sheet/target-assets';
import { parseTargetSvg, unfoldTarget } from '../sheet/targets';
import { findOrder, type OrderId } from '../stages';
import {
  STAGE_H,
  createStage,
  ghostParts,
  image,
  makeButton,
  type ScreenContext,
  type ScreenInstance,
} from './context';

/** Internal resolution of the Folded_Sheet canvas. CSS scales it with `object-fit: contain`. */
export const SHEET_CANVAS = { w: 1000, h: 480 } as const;
/** Internal resolution of the Candle_Column canvas. */
export const CANDLE_CANVAS = { w: 150, h: STAGE_H } as const;
/** Blank margin around the paper, canvas px. */
export const SHEET_PAD = 24;
/** Gouge loop closes when its ends are this close, in CSS px. */
export const GOUGE_CLOSE_CSS_PX = 24;
export const DEFAULT_PRESSURE = 0.5;
export const REQUEST_BUBBLE_MS = 3000;
export const CLOSE_LOOP_MS = 1500;
export const CLOSE_LOOP_TEXT = 'Close the loop.';
const FALL_MS = 700;
const FALL_ACCEL = 0.0012; // canvas px per ms^2
const CUSTOMER_SCALE = 0.45;
const THUMB = { w: 160, h: 120 } as const;

// ---------------------------------------------------------------- pure helpers

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function boundsOf(points: Pt[]): Bounds {
  const b: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const p of points) {
    b.minX = Math.min(b.minX, p.x);
    b.minY = Math.min(b.minY, p.y);
    b.maxX = Math.max(b.maxX, p.x);
    b.maxY = Math.max(b.maxY, p.y);
  }
  return b;
}

/** Scale and offset that center `b` (mm) in a `viewW` x `viewH` canvas with `pad` px around it. */
export function fitTransform(b: Bounds, viewW: number, viewH: number, pad: number): SheetFit {
  const bw = Math.max(1e-9, b.maxX - b.minX);
  const bh = Math.max(1e-9, b.maxY - b.minY);
  const scale = Math.max(1e-9, Math.min((viewW - 2 * pad) / bw, (viewH - 2 * pad) / bh));
  return {
    scale,
    ox: (viewW - bw * scale) / 2 - b.minX * scale,
    oy: (viewH - bh * scale) / 2 - b.minY * scale,
  };
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** CSS px per canvas px, and the letterbox offset, for a canvas drawn with `object-fit: contain`. */
export function containBox(
  rect: Box,
  canvasW: number,
  canvasH: number,
): { s: number; dx: number; dy: number } {
  const s = Math.min(rect.width / canvasW, rect.height / canvasH);
  return { s, dx: (rect.width - canvasW * s) / 2, dy: (rect.height - canvasH * s) / 2 };
}

/** Client (CSS) coordinates to canvas pixel coordinates. */
export function clientToCanvas(clientX: number, clientY: number, rect: Box, canvasW: number, canvasH: number): Pt {
  const { s, dx, dy } = containBox(rect, canvasW, canvasH);
  if (!(s > 0)) return { x: 0, y: 0 };
  return { x: (clientX - rect.left - dx) / s, y: (clientY - rect.top - dy) / s };
}

/** Canvas pixels to folded-view (sheet) millimetres through the fit transform. */
export function canvasToMm(p: Pt, fit: SheetFit): Pt {
  return { x: (p.x - fit.ox) / fit.scale, y: (p.y - fit.oy) / fit.scale };
}

/** Client coordinates straight to mm. */
export function clientToMm(clientX: number, clientY: number, rect: Box, canvasW: number, canvasH: number, fit: SheetFit): Pt {
  return canvasToMm(clientToCanvas(clientX, clientY, rect, canvasW, canvasH), fit);
}

/** A distance in CSS px to mm, given the canvas letterbox scale and the fit scale. */
export function cssDistToMm(cssPx: number, boxScale: number, fitScale: number): number {
  const d = boxScale * fitScale;
  return d > 0 ? cssPx / d : Infinity;
}

/** Pointer pressure for the blade: mouse and devices that report 0 get the default. */
export function pointerPressure(e: { pressure: number; pointerType: string }): number {
  if (e.pointerType === 'mouse' || !(e.pressure > 0)) return DEFAULT_PRESSURE;
  return Math.min(1, e.pressure);
}

/** Label on the Order_Card, e.g. `NIGHT 2 · 3/3`. */
export function orderLabel(id: OrderId): string {
  const { night, position } = findOrder(id);
  return `NIGHT ${night.id} \u00b7 ${position}/${night.orders.length}`;
}

// ---------------------------------------------------------------- screen

export type Tool = 'blade' | 'gouge';

export interface OrderScreenInstance extends ScreenInstance {
  /** Router calls this when only `tutorialStep` changed, so the session and candles survive. */
  setTutorialStep(step: number | null): void;
}

interface Falling {
  pieces: Polygon[];
  start: number;
}

export function customerSkin(assets: ScreenContext['assets'], name: string, deg: number): HTMLCanvasElement | null {
  const c = document.createElement('canvas');
  c.width = SKIN_SIZE;
  c.height = SKIN_SIZE;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.imageSmoothingEnabled = false;
  g.drawImage(image(assets, name), 0, 0, SKIN_SIZE, SKIN_SIZE);
  if (deg === 0) return c;
  return skinToCanvas(hueShift(g.getImageData(0, 0, SKIN_SIZE, SKIN_SIZE).data, deg));
}

export function createOrderScreen(
  ctx: ScreenContext,
  orderId: OrderId,
  tutorialStep: number | null = null,
): OrderScreenInstance {
  const { night, order } = findOrder(orderId);
  const { el, stage } = createStage(ctx.assets, 'bg-shop.webp', 'order-screen');
  const grainAsset = ctx.assets.get('paper.webp');
  const grain = grainAsset instanceof HTMLImageElement ? grainAsset : null;
  const tint = order.tint ?? night.tint;

  const parsed = parseTargetSvg(targetSvg(order.id));
  const targetDesign: Design = parsed.ok ? unfoldTarget(order, parsed.value) : [];
  const session: OrderSession = createOrderSession(order, targetDesign);

  const region = foldedRegion(order.kind, order.sheet);
  const foldedFit = fitTransform(boundsOf(region.outer), SHEET_CANVAS.w, SHEET_CANVAS.h, SHEET_PAD);
  const fullFit = fitTransform(
    { minX: 0, minY: 0, maxX: order.sheet.w, maxY: order.sheet.h },
    SHEET_CANVAS.w,
    SHEET_CANVAS.h,
    SHEET_PAD,
  );

  // ---- DOM
  const root = document.createElement('div');
  root.className = 'order-grid';

  const card = document.createElement('div');
  card.className = 'panel order-card';
  const customer = document.createElement('canvas');
  customer.className = 'order-customer';
  customer.setAttribute('aria-hidden', 'true');
  const parts = ghostParts(ctx.assets);
  customer.width = Math.round(parts.silhouette.width * CUSTOMER_SCALE);
  customer.height = Math.round(parts.silhouette.height * CUSTOMER_SCALE);
  const thumb = document.createElement('canvas');
  thumb.className = 'order-thumb';
  thumb.setAttribute('aria-hidden', 'true');
  thumb.width = THUMB.w;
  thumb.height = THUMB.h;
  const zoom = document.createElement('button');
  zoom.type = 'button';
  zoom.className = 'order-zoom';
  zoom.setAttribute('aria-label', 'Enlarge target pattern');
  zoom.setAttribute('aria-haspopup', 'dialog');
  const magnifier = document.createElement('img');
  magnifier.src = image(ctx.assets, 'icon-peek.webp').src;
  magnifier.alt = '';
  zoom.append(thumb, magnifier);
  const label = document.createElement('span');
  label.className = 'order-label';
  label.textContent = orderLabel(order.id);
  card.append(customer, zoom, label);

  const patternDialog = document.createElement('dialog');
  patternDialog.className = 'pattern-dialog';
  patternDialog.setAttribute('aria-labelledby', 'pattern-dialog-title');
  const patternTitle = document.createElement('h2');
  patternTitle.id = 'pattern-dialog-title';
  patternTitle.textContent = 'Target pattern';
  const pattern = document.createElement('canvas');
  pattern.width = 640;
  pattern.height = 480;
  pattern.setAttribute('role', 'img');
  pattern.setAttribute('aria-label', 'Unfolded pattern requested by the customer');
  const pauseNote = document.createElement('p');
  pauseNote.textContent = 'Candles pause while you inspect the pattern.';
  const closePattern = document.createElement('button');
  closePattern.type = 'button';
  closePattern.autofocus = true;
  closePattern.textContent = 'Back to cutting';
  patternDialog.append(patternTitle, pattern, pauseNote, closePattern);

  const pauseButton = document.createElement('button');
  pauseButton.type = 'button';
  pauseButton.className = 'order-pause';
  pauseButton.textContent = 'Pause';
  pauseButton.setAttribute('aria-haspopup', 'dialog');

  const pauseDialog = document.createElement('dialog');
  pauseDialog.className = 'pattern-dialog pause-dialog';
  pauseDialog.setAttribute('aria-labelledby', 'pause-dialog-title');
  pauseDialog.setAttribute('aria-describedby', 'pause-dialog-description');
  const pauseTitle = document.createElement('h2');
  pauseTitle.id = 'pause-dialog-title';
  pauseTitle.textContent = 'Order paused';
  const pauseDescription = document.createElement('p');
  pauseDescription.id = 'pause-dialog-description';
  pauseDescription.textContent = 'Restarting or quitting discards this cut. Completed orders stay saved.';
  const pauseActions = document.createElement('div');
  pauseActions.className = 'pause-actions';
  const resumeButton = document.createElement('button');
  resumeButton.type = 'button';
  resumeButton.autofocus = true;
  resumeButton.textContent = 'Resume';
  const restartButton = document.createElement('button');
  restartButton.type = 'button';
  restartButton.textContent = 'Restart Order';
  const quitButton = document.createElement('button');
  quitButton.type = 'button';
  quitButton.textContent = 'Quit to Title';
  pauseActions.append(resumeButton, restartButton, quitButton);
  pauseDialog.append(pauseTitle, pauseDescription, pauseActions);

  const rail = document.createElement('div');
  rail.className = 'order-rail';
  const toolSlot = (key: string, icon: string, title: string): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tool-slot';
    b.dataset.tool = key;
    b.title = title;
    b.setAttribute('aria-label', title);
    const img = document.createElement('img');
    img.src = image(ctx.assets, icon).src;
    img.alt = '';
    b.append(img);
    return b;
  };
  const bladeBtn = toolSlot('blade', 'icon-blade.webp', 'Blade');
  const gougeBtn = toolSlot('gouge', 'icon-gouge.webp', 'Gouge');
  const undoBtn = toolSlot('undo', 'icon-undo.webp', 'Undo');
  const peekBtn = toolSlot('peek', 'icon-peek.webp', 'Peek (hold)');
  rail.append(bladeBtn, gougeBtn, undoBtn, peekBtn);

  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.className = 'order-sheet';
  sheetCanvas.width = SHEET_CANVAS.w;
  sheetCanvas.height = SHEET_CANVAS.h;
  sheetCanvas.style.touchAction = 'none';

  const footer = document.createElement('div');
  footer.className = 'order-footer';
  const serveBtn = makeButton('SERVE', 'order-serve');
  const serveIcon = document.createElement('img');
  serveIcon.src = image(ctx.assets, 'icon-serve.webp').src;
  serveIcon.alt = '';
  serveIcon.className = 'order-serve-icon';
  serveBtn.prepend(serveIcon);
  footer.append(serveBtn, pauseButton);

  const candleCanvas = document.createElement('canvas');
  candleCanvas.className = 'order-candles';
  candleCanvas.width = CANDLE_CANVAS.w;
  candleCanvas.height = CANDLE_CANVAS.h;

  root.append(card, rail, sheetCanvas, footer, candleCanvas);

  const requestBubble = document.createElement('div');
  requestBubble.className = 'bubble request-bubble';
  requestBubble.textContent = order.request;
  const guideBubble = document.createElement('button');
  guideBubble.type = 'button';
  guideBubble.className = 'bubble guide-bubble';
  guideBubble.hidden = true;
  const notice = document.createElement('div');
  notice.className = 'bubble guide-bubble';
  notice.setAttribute('role', 'status');
  notice.hidden = true;
  stage.append(root, requestBubble, guideBubble, notice, patternDialog, pauseDialog);

  const highlightTargets: Record<ElementKey, HTMLElement> = {
    orderCard: card,
    foldedSheet: sheetCanvas,
    blade: bladeBtn,
    gouge: gougeBtn,
    peek: peekBtn,
    candles: candleCanvas,
    serve: serveBtn,
  };

  // ---- state
  let tool: Tool = 'blade';
  let tutorial: number | null = tutorialStep;
  let flash: string | null = null;
  let peeking = false;
  let finished = false;
  let disposed = false;
  let dirty = true;
  let falling: Falling | null = null;
  let pausedAt: number | null = null;
  let clock: CandleClock = { totalMs: order.candleSeconds * 1000, elapsedMs: 0, running: true };
  let prevLevels = candleLevels(clock);
  let hidden = typeof document !== 'undefined' && document.hidden;
  let lastT = -1;
  let raf = 0;
  let outSent = false;
  let requestShown = false;

  let activePointer: number | null = null;
  let samples: Pt[] = [];
  let pressures: number[] = [];
  let livePx: Pt[] = [];

  const sheetCtx = sheetCanvas.getContext('2d');
  const candleCtx = candleCanvas.getContext('2d');
  const candleArt = { unlit: image(ctx.assets, 'candle-unlit.webp'), flame: image(ctx.assets, 'flame.webp') };

  // ---- drawing
  const drawCard = (): void => {
    const g = customer.getContext('2d');
    if (g) {
      g.clearRect(0, 0, customer.width, customer.height);
      drawGhost(g, parts, customerSkin(ctx.assets, night.skin, order.hueShiftDeg), 'neutral', 0, 0, CUSTOMER_SCALE);
    }
    drawPatternPreview(thumb, targetDesign, order.sheet, tint, grain);
  };

  const drawSheet = (now: number): void => {
    if (!sheetCtx || typeof Path2D === 'undefined') return;
    const g = sheetCtx;
    g.clearRect(0, 0, SHEET_CANVAS.w, SHEET_CANVAS.h);
    const fit = peeking ? fullFit : foldedFit;
    drawPaper(g, peeking ? session.design() : session.folded(), fit, tint, grain);
    if (!peeking) {
      g.save();
      g.strokeStyle = night.id === 2 ? 'rgba(255,255,255,0.65)' : 'rgba(43,34,56,0.45)';
      g.setLineDash([8, 6]);
      g.lineWidth = 2;
      g.stroke(designPath2D([region], foldedFit));
      g.restore();
    }
    if (falling) {
      const t = now - falling.start;
      if (t >= FALL_MS) {
        falling = null;
      } else {
        g.save();
        g.globalAlpha = 1 - t / FALL_MS;
        g.fillStyle = tint;
        // Pieces from layers folded over the stack lie outside the folded region: draw only what is on it.
        g.clip(designPath2D([region], foldedFit), 'nonzero');
        g.translate(0, 0.5 * FALL_ACCEL * t * t);
        g.fill(designPath2D(falling.pieces, foldedFit), 'nonzero');
        g.restore();
      }
    }
    if (livePx.length > 1) {
      g.save();
      g.strokeStyle = night.id === 2 ? '#fff' : tool === 'blade' ? '#2b2238' : '#6fd6e0';
      g.lineWidth = tool === 'blade' ? 3 : 4;
      g.lineJoin = 'round';
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(livePx[0]!.x, livePx[0]!.y);
      for (const p of livePx) g.lineTo(p.x, p.y);
      g.stroke();
      g.restore();
    }
  };

  const drawCandles = (now: number): void => {
    if (!candleCtx) return;
    candleCtx.clearRect(0, 0, CANDLE_CANVAS.w, CANDLE_CANVAS.h);
    drawCandleColumn(
      candleCtx,
      candleArt,
      candleLevels(clock),
      { x: 0, y: 0, w: CANDLE_CANVAS.w, h: CANDLE_CANVAS.h },
      now,
    );
  };

  // ---- guide bubble and tutorial
  const refreshGuide = (): void => {
    const step = tutorial !== null ? TUTORIAL_STEPS[tutorial] : undefined;
    const showGuide = !finished && !!step && flash === null;
    guideBubble.hidden = !showGuide;
    guideBubble.textContent = step?.text ?? '';
    if (step) guideBubble.setAttribute('aria-label', `${step.text} Continue tutorial.`);
    notice.hidden = flash === null;
    notice.textContent = flash ?? '';
    // One bubble at a time: the request waits for the tutorial, then shows for REQUEST_BUBBLE_MS.
    if (step) {
      requestBubble.hidden = true;
    } else if (!requestShown) {
      requestShown = true;
      requestBubble.hidden = false;
      later(() => {
        requestBubble.hidden = true;
      }, REQUEST_BUBBLE_MS);
    }
    serveBtn.disabled = finished || tutorial !== null || pauseDialog.open;
    pauseButton.disabled = finished;
    for (const [key, node] of Object.entries(highlightTargets)) {
      node.classList.toggle('is-highlighted', step?.target === key);
    }
    clock = { ...clock, running: !finished && !hidden && !patternDialog.open && !pauseDialog.open && step === undefined };
    lastT = -1;
  };

  zoom.addEventListener('click', () => {
    if (finished || patternDialog.open || pauseDialog.open) return;
    drawPatternPreview(pattern, targetDesign, order.sheet, tint, grain);
    patternDialog.showModal();
    refreshGuide();
  });
  closePattern.addEventListener('click', () => patternDialog.close());
  patternDialog.addEventListener('close', () => { if (!disposed) refreshGuide(); });

  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (fn: () => void, ms: number): ReturnType<typeof setTimeout> => {
    const id = setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
    return id;
  };
  let flashTimer: ReturnType<typeof setTimeout> | null = null;
  const showFlash = (text: string, ms: number): void => {
    if (flashTimer !== null) {
      clearTimeout(flashTimer);
      timers.delete(flashTimer);
    }
    flash = text;
    refreshGuide();
    flashTimer = later(() => {
      flash = null;
      flashTimer = null;
      refreshGuide();
    }, ms);
  };

  guideBubble.addEventListener('click', () => {
    if (tutorial !== null && flash === null && !finished && !pauseDialog.open) ctx.send({ type: 'tutorial-next' });
  });


  // ---- tools
  const selectTool = (t: Tool): void => {
    tool = t;
    bladeBtn.classList.toggle('is-active', t === 'blade');
    gougeBtn.classList.toggle('is-active', t === 'gouge');
  };
  bladeBtn.addEventListener('click', () => {
    ctx.audio.play('sfx-click');
    selectTool('blade');
  });
  gougeBtn.addEventListener('click', () => {
    ctx.audio.play('sfx-click');
    selectTool('gouge');
  });
  undoBtn.addEventListener('click', () => {
    if (finished || pauseDialog.open) return;
    ctx.audio.play('sfx-click');
    session.undo();
    falling = null;
    dirty = true;
  });

  const setPeek = (on: boolean): void => {
    if (peeking === on) return;
    peeking = on;
    peekBtn.classList.toggle('is-active', on);
    peekBtn.setAttribute('aria-pressed', String(on));
    dirty = true;
  };
  peekBtn.setAttribute('aria-pressed', 'false');
  peekBtn.addEventListener('pointerdown', (e) => {
    try {
      peekBtn.setPointerCapture?.(e.pointerId);
    } catch {
      /* capture is optional */
    }
    if (!finished && !pauseDialog.open) setPeek(true);
  });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'lostpointercapture', 'blur'] as const) {
    peekBtn.addEventListener(type, () => setPeek(false));
  }

  const isPeekKey = (key: string) => key === ' ' || key === 'Enter';
  peekBtn.addEventListener('keydown', (e) => {
    if (!isPeekKey(e.key)) return;
    e.preventDefault();
    if (!finished && !pauseDialog.open) setPeek(true);
  });
  peekBtn.addEventListener('keyup', (e) => {
    if (!isPeekKey(e.key)) return;
    e.preventDefault();
    setPeek(false);
  });

  serveBtn.addEventListener('click', () => {
    if (finished || tutorial !== null || pauseDialog.open) return;
    finished = true;
    refreshGuide();
    setLastCut({ order: order.id, design: session.design(), cuts: session.cuts() });
    ctx.send({ type: 'serve', score: session.score() });
  });

  // ---- pointer input on the sheet
  const reset = (): void => {
    activePointer = null;
    samples = [];
    pressures = [];
    livePx = [];
    dirty = true;
  };

  pauseButton.addEventListener('click', () => {
    if (finished || patternDialog.open || pauseDialog.open) return;
    if (activePointer !== null && sheetCanvas.hasPointerCapture?.(activePointer)) {
      sheetCanvas.releasePointerCapture(activePointer);
    }
    reset();
    setPeek(false);
    ctx.audio.play('sfx-click');
    pauseDialog.showModal();
    pausedAt = performance.now();
    refreshGuide();
  });
  resumeButton.addEventListener('click', () => pauseDialog.close());
  pauseDialog.addEventListener('close', () => {
    if (disposed || pauseDialog.open) return;
    if (falling && pausedAt !== null) falling.start += performance.now() - pausedAt;
    pausedAt = null;
    refreshGuide();
  });
  restartButton.addEventListener('click', () => {
    if (pauseDialog.open) ctx.send({ type: 'restart-order' });
  });
  quitButton.addEventListener('click', () => {
    if (pauseDialog.open) ctx.send({ type: 'quit-to-title' });
  });

  const addSample = (e: PointerEvent): void => {
    const rect = sheetCanvas.getBoundingClientRect();
    const px = clientToCanvas(e.clientX, e.clientY, rect, SHEET_CANVAS.w, SHEET_CANVAS.h);
    const last = livePx[livePx.length - 1];
    if (last && Math.hypot(px.x - last.x, px.y - last.y) < 1) return;
    livePx.push(px);
    samples.push(canvasToMm(px, foldedFit));
    pressures.push(pointerPressure(e));
    dirty = true;
  };

  sheetCanvas.addEventListener('pointerdown', (e) => {
    if (finished || peeking || pauseDialog.open || activePointer !== null) return;
    activePointer = e.pointerId;
    try {
      sheetCanvas.setPointerCapture?.(e.pointerId);
    } catch {
      /* capture is optional */
    }
    e.preventDefault();
    addSample(e);
  });
  sheetCanvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointer) return;
    addSample(e);
  });
  sheetCanvas.addEventListener('pointercancel', (e) => {
    if (e.pointerId === activePointer) reset();
  });
  sheetCanvas.addEventListener('pointerup', (e) => {
    if (e.pointerId !== activePointer) return;
    addSample(e);
    const strokeMm = samples;
    const strokePressures = pressures;
    const rect = sheetCanvas.getBoundingClientRect();
    const boxScale = containBox(rect, SHEET_CANVAS.w, SHEET_CANVAS.h).s;
    reset();
    if (finished) return;
    const outcome =
      tool === 'blade'
        ? session.blade(strokeMm, strokePressures)
        : session.gouge(strokeMm, cssDistToMm(GOUGE_CLOSE_CSS_PX, boxScale, foldedFit.scale));
    if (outcome === 'cut') {
      ctx.audio.play('sfx-cut');
      const dropped = session.lastDropped();
      falling = dropped.length > 0 ? { pieces: dropped, start: performance.now() } : null;
    } else if (outcome === 'not-closed') {
      showFlash(CLOSE_LOOP_TEXT, CLOSE_LOOP_MS);
    }
  });

  // ---- clock and frame loop
  const onVisibility = (): void => {
    hidden = document.hidden;
    refreshGuide();
  };
  document.addEventListener('visibilitychange', onVisibility);

  const frame = (now: number): void => {
    if (disposed) return;
    if (clock.running) {
      if (lastT >= 0) clock = tick(clock, now - lastT);
      lastT = now;
      const levels = candleLevels(clock);
      for (let i = 0; i < levels.length; i++) {
        if ((prevLevels[i] ?? 0) > 0 && levels[i] === 0) ctx.audio.play('sfx-snuff');
      }
      prevLevels = levels;
      if (isOut(clock) && !outSent) {
        outSent = true;
        finished = true;
        refreshGuide();
        ctx.send({ type: 'candles-out' });
      }
    } else {
      lastT = -1;
    }
    drawCandles(pausedAt ?? now);
    if (dirty || (falling && pausedAt === null)) {
      drawSheet(pausedAt ?? now);
      dirty = false;
    }
    raf = requestAnimationFrame(frame);
  };

  selectTool('blade');
  drawCard();
  refreshGuide();
  raf = requestAnimationFrame(frame);

  return {
    el,
    setTutorialStep(step: number | null): void {
      tutorial = step;
      refreshGuide();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      for (const id of timers) clearTimeout(id);
      timers.clear();
    },
  };
}
