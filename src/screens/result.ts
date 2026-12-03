/** Screen 7: Order served / Not quite. Shows the player's unfolded cut, the Customer, the score, NEXT or RETRY. */
import { getLastCut } from '../game/last-cut';
import { PASS_SCORE } from '../game/machine';
import { drawGhost } from '../render/ghost';
import { drawPaper } from '../render/sheet';
import type { OrderId } from '../stages';
import { customerSkin } from './order';
import { findOrder } from './fold-intro';
import { createStage, ghostParts, makeButton, type ScreenContext, type ScreenInstance } from './context';

const CUT_CANVAS = { w: 480, h: 360 } as const;
const GHOST_SCALE = 0.9;

/** Match_Score (0..1) as a whole percent. */
export function scorePercent(score: number): number {
  return Math.round(Math.max(0, Math.min(1, score)) * 100);
}

export function createResultScreen(ctx: ScreenContext, orderId: OrderId, score: number): ScreenInstance {
  const { night, order } = findOrder(orderId);
  const passed = score >= PASS_SCORE;
  const { el, stage } = createStage(ctx.assets, 'bg-shop.webp', 'result-screen');

  const ribbon = document.createElement('div');
  ribbon.className = 'ribbon result-ribbon';
  ribbon.textContent = passed ? 'ORDER SERVED' : 'NOT QUITE';

  const cut = document.createElement('canvas');
  cut.className = 'result-cut';
  cut.width = CUT_CANVAS.w;
  cut.height = CUT_CANVAS.h;

  const parts = ghostParts(ctx.assets);
  const ghost = document.createElement('canvas');
  ghost.className = 'result-ghost';
  ghost.width = Math.round(parts.silhouette.width * GHOST_SCALE);
  ghost.height = Math.round(parts.silhouette.height * GHOST_SCALE);

  const bubble = document.createElement('div');
  bubble.className = 'bubble result-bubble';
  bubble.textContent = passed ? order.served : order.failed;

  const pct = document.createElement('div');
  pct.className = 'panel result-score';
  pct.textContent = `${scorePercent(score)}%`;

  const button = makeButton(passed ? 'NEXT' : 'RETRY', 'result-button');
  button.addEventListener('click', () => {
    ctx.audio.play('sfx-click');
    ctx.send({ type: passed ? 'next' : 'retry' });
  });

  stage.append(ribbon, cut, ghost, bubble, pct, button);

  const cutCtx = cut.getContext('2d');
  if (cutCtx && typeof Path2D !== 'undefined') {
    const handoff = getLastCut();
    const design = handoff && handoff.order === orderId ? handoff.design : [];
    const grainAsset = ctx.assets.get('paper.webp');
    const grain = grainAsset instanceof HTMLImageElement ? grainAsset : null;
    const sc = Math.min(CUT_CANVAS.w / order.sheet.w, CUT_CANVAS.h / order.sheet.h) * 0.95;
    drawPaper(
      cutCtx,
      design,
      { scale: sc, ox: (CUT_CANVAS.w - order.sheet.w * sc) / 2, oy: (CUT_CANVAS.h - order.sheet.h * sc) / 2 },
      order.tint ?? night.tint,
      grain,
    );
  }
  const ghostCtx = ghost.getContext('2d');
  if (ghostCtx) {
    drawGhost(
      ghostCtx,
      parts,
      customerSkin(ctx.assets, night.skin, order.hueShiftDeg),
      passed ? 'happy' : 'angry',
      0,
      0,
      GHOST_SCALE,
    );
  }

  return { el, dispose: () => {} };
}
