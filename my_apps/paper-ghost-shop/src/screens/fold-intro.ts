/** Screen 6: Fold intro. A flat sheet folds itself along the Order's fold lines. */
import type { FoldKind } from '@paper-cut-kit/core';
import { drawGhost } from '../render/ghost';
import { drawPaper } from '../render/sheet';
import { foldSteps, introView } from '../sheet/fold-anim';
import { frameAt } from '../sheet/fold-timing';
import { NIGHTS, type NightDef, type OrderDef, type OrderId } from '../stages';
import {
  STAGE_H,
  STAGE_W,
  createStage,
  ghostParts,
  type ScreenContext,
  type ScreenInstance,
} from './context';

const GUIDE_CYAN = '#6fd6e0';
const GUIDE_SCALE = 0.9;
const SHEET_AREA = { x: 40, y: 60, w: 780, h: 640 };

const FOLD_NAMES: Record<FoldKind, string> = {
  half: 'Half fold',
  quarter: 'Quarter fold',
  eighth: 'Eighth fold',
};

export function findOrder(id: OrderId): { night: NightDef; order: OrderDef } {
  for (const night of NIGHTS) {
    for (const order of night.orders) if (order.id === id) return { night, order };
  }
  throw new Error(`Unknown order ${id}`);
}

function guideSkin(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = GUIDE_CYAN;
    g.fillRect(0, 0, 64, 64);
  }
  return c;
}

export function createFoldIntroScreen(ctx: ScreenContext, orderId: OrderId): ScreenInstance {
  const { night, order } = findOrder(orderId);
  const { el, stage } = createStage(ctx.assets, 'bg-shop.webp', 'fold-intro-screen');
  const steps = foldSteps(order.kind, order.sheet);
  const tint = order.tint ?? night.tint;
  const grainAsset = ctx.assets.get('paper.webp');
  const grain = grainAsset instanceof HTMLImageElement ? grainAsset : null;
  const parts = ghostParts(ctx.assets);
  const skin = guideSkin();

  const sheet = document.createElement('canvas');
  sheet.className = 'intro-sheet';
  sheet.width = STAGE_W;
  sheet.height = STAGE_H;

  const guide = document.createElement('canvas');
  guide.className = 'intro-guide';
  guide.width = Math.round(parts.silhouette.width * GUIDE_SCALE);
  guide.height = Math.round(parts.silhouette.height * GUIDE_SCALE);

  const bubble = document.createElement('div');
  bubble.className = 'bubble intro-bubble';
  const name = document.createElement('strong');
  name.className = 'intro-fold-name';
  name.textContent = FOLD_NAMES[order.kind];
  const note = document.createElement('p');
  note.className = 'intro-note';
  note.textContent = night.note;
  const hint = document.createElement('p');
  hint.className = 'intro-hint';
  hint.hidden = true;
  hint.textContent = 'Tap to start';
  bubble.append(name, note, hint);

  stage.append(sheet, guide, bubble);

  const g = sheet.getContext('2d');
  const gg = guide.getContext('2d');
  if (gg) drawGhost(gg, parts, skin, 'neutral', 0, 0, GUIDE_SCALE);

  const scale = Math.min(SHEET_AREA.w / order.sheet.w, SHEET_AREA.h / order.sheet.h);
  const fit = {
    scale,
    ox: SHEET_AREA.x + (SHEET_AREA.w - order.sheet.w * scale) / 2,
    oy: SHEET_AREA.y + (SHEET_AREA.h - order.sheet.h * scale) / 2,
  };

  let raf = 0;
  let start = -1;
  let clicked = 0;
  let done = steps.length === 0;
  let sent = false;
  let disposed = false;

  const render = (ms: number): void => {
    const f = frameAt(ms, steps.length);
    while (clicked < f.finished) {
      clicked += 1;
      ctx.audio.play('sfx-click');
    }
    if (g) {
      g.clearRect(0, 0, sheet.width, sheet.height);
      drawPaper(g, introView(steps, order.sheet, f.step, f.t), fit, tint, grain);
    }
    if (f.done && !done) done = true;
    if (done) hint.hidden = false;
  };

  const frame = (now: number): void => {
    if (disposed) return;
    if (start < 0) start = now;
    render(now - start);
    if (!done) raf = requestAnimationFrame(frame);
  };
  if (done) render(0);
  else raf = requestAnimationFrame(frame);

  el.addEventListener('click', () => {
    if (!done || sent) return;
    sent = true;
    ctx.send({ type: 'intro-done' });
  });

  return {
    el,
    dispose(): void {
      disposed = true;
      cancelAnimationFrame(raf);
    },
  };
}
