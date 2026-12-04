/** Screen 7: Order served / Not quite. Shows the player's unfolded cut, the Customer, the score, NEXT or RETRY. */
import { getLastCut } from '../game/last-cut';
import { createPublishControl } from '../leaderboard/publish';
import { findOrder, orderDifficulty, type OrderId } from '../stages';
import { drawGhost } from '../render/ghost';
import { drawPatternPreview } from '../render/sheet';
import { targetSvg } from '../sheet/target-assets';
import { parseTargetSvg, unfoldTarget } from '../sheet/targets';
import { customerSkin } from './order';
import { createStage, ghostParts, makeButton, type ScreenContext, type ScreenInstance } from './context';

const CUT_CANVAS = { w: 480, h: 360 } as const;
const GHOST_SCALE = 0.9;

/** Use a decimal near the pass mark so a failing score never displays as a passing score. */
export function scorePercent(score: number, passScore: number): number {
  const percent = Math.max(0, Math.min(1, score)) * 100;
  const rounded = Math.round(percent);
  const passPercent = Math.round(passScore * 100);
  if (score < passScore && rounded >= passPercent) return Math.min(Math.round(percent * 10) / 10, passPercent - 0.1);
  return rounded;
}

export function createResultScreen(ctx: ScreenContext, orderId: OrderId, score: number): ScreenInstance {
  const { night, order } = findOrder(orderId);
  const { passScore } = orderDifficulty(orderId);
  const passed = score >= passScore;
  ctx.audio.play(passed ? 'sfx-served' : 'sfx-angry');
  const { el, stage } = createStage(ctx.assets, 'bg-shop.webp', 'result-screen');
  el.classList.toggle('result-screen--retry', !passed);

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
  pct.textContent = `${scorePercent(score, passScore)}%`;

  const button = makeButton(passed ? 'NEXT' : 'RETRY', 'result-button');
  button.addEventListener('click', () => {
    ctx.audio.play('sfx-click');
    ctx.send({ type: passed ? 'next' : 'retry' });
  });

  const grainAsset = ctx.assets.get('paper.webp');
  const grain = grainAsset instanceof HTMLImageElement ? grainAsset : null;
  const tint = order.tint ?? night.tint;
  const handoff = getLastCut();
  const design = handoff && handoff.order === orderId ? handoff.design : [];
  drawPatternPreview(cut, design, order.sheet, tint, grain);

  let paper: HTMLElement = cut;
  if (!passed) {
    const target = document.createElement('canvas');
    target.width = CUT_CANVAS.w;
    target.height = CUT_CANVAS.h;
    const parsed = parseTargetSvg(targetSvg(order.id));
    if (parsed.ok) drawPatternPreview(target, unfoldTarget(order, parsed.value), order.sheet, tint, grain);
    const compare = document.createElement('div');
    compare.className = 'result-compare';
    const figure = (label: string, canvas: HTMLCanvasElement) => {
      const item = document.createElement('figure');
      const caption = document.createElement('figcaption');
      caption.textContent = label;
      canvas.setAttribute('aria-hidden', 'true');
      item.append(caption, canvas);
      return item;
    };
    compare.append(figure('Target pattern', target), figure('Your cut', cut));
    paper = compare;
  }
  stage.append(ribbon, paper, ghost, bubble, pct, button);
  if (passed && handoff?.order === orderId && handoff.cuts?.length) stage.append(createPublishControl(handoff));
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
