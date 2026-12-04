/** Screen 4: Night map. */
import { servedCount, unlockedNights } from '../game/progress';
import { drawGhost, skinToCanvas } from '../render/ghost';
import { drawPaper } from '../render/sheet';
import { targetSvg } from '../sheet/target-assets';
import { parseTargetSvg, unfoldTarget } from '../sheet/targets';
import { NIGHTS, type NightDef, type NightId } from '../stages';
import {
  STAGE_H,
  STAGE_W,
  createStage,
  ghostParts,
  image,
  makeButton,
  type ScreenContext,
  type ScreenInstance,
} from './context';

/** Centre of each stone clearing in `bg-night.webp` pixels (1344 x 756). */
export const CLEARINGS: Record<NightId, { x: number; y: number }> = {
  1: { x: 740, y: 595 },
  2: { x: 655, y: 415 },
  3: { x: 640, y: 250 },
};

export const TOTAL_ORDERS = NIGHTS.reduce((n, night) => n + night.orders.length, 0);

const THUMB_W = 160;
const THUMB_H = 120;
const PLAYER_GHOST_SCALE = 0.5;

/** The Night's first Target_Pattern, unfolded, drawn in the Night tint. Silent if the canvas is unavailable. */
function drawThumbnail(canvas: HTMLCanvasElement, night: NightDef, grain: HTMLImageElement | null): void {
  const g = canvas.getContext('2d');
  if (!g || typeof Path2D === 'undefined') return;
  const order = night.orders[0];
  const parsed = parseTargetSvg(targetSvg(order.id));
  if (!parsed.ok) return;
  const design = unfoldTarget(order, parsed.value);
  const scale = Math.min(THUMB_W / order.sheet.w, THUMB_H / order.sheet.h);
  const ox = (THUMB_W - order.sheet.w * scale) / 2;
  const oy = (THUMB_H - order.sheet.h * scale) / 2;
  drawPaper(g, design, { scale, ox, oy }, order.tint ?? night.tint, grain);
}

export function createMapScreen(ctx: ScreenContext): ScreenInstance {
  const { el, stage } = createStage(ctx.assets, 'bg-night.webp', 'map-screen');
  const unlocked = new Set<NightId>(unlockedNights(ctx.progress));
  const grain = ctx.assets.get('paper.webp');
  const grainImg = grain instanceof HTMLImageElement ? grain : null;

  for (const night of NIGHTS) {
    const pos = CLEARINGS[night.id];
    const isOpen = unlocked.has(night.id);
    const node = document.createElement('button');
    node.type = 'button';
    node.className = `panel night-node${isOpen ? '' : ' is-locked'}`;
    node.dataset.night = String(night.id);
    node.setAttribute('aria-disabled', String(!isOpen));
    node.style.left = `${(pos.x / STAGE_W) * 100}%`;
    node.style.top = `${(pos.y / STAGE_H) * 100}%`;

    const thumb = document.createElement('canvas');
    thumb.className = 'night-thumb';
    thumb.width = THUMB_W;
    thumb.height = THUMB_H;
    drawThumbnail(thumb, night, grainImg);

    const label = document.createElement('span');
    label.className = 'night-label';
    label.textContent = `NIGHT ${night.id}`;

    node.append(thumb, label);
    if (!isOpen) {
      const lock = document.createElement('img');
      lock.className = 'night-lock';
      lock.src = image(ctx.assets, 'icon-lock.webp').src;
      lock.alt = 'locked';
      node.append(lock);
    }
    node.addEventListener('click', () => {
      if (!isOpen) return;
      ctx.audio.play('sfx-click');
      ctx.send({ type: 'pick-night', night: night.id });
    });
    stage.append(node);
  }

  const counter = document.createElement('div');
  counter.className = 'panel served-counter';
  counter.textContent = `\u2620 ${servedCount(ctx.progress)} / ${TOTAL_ORDERS}`;
  stage.append(counter);

  const player = document.createElement('canvas');
  player.className = 'map-player';
  stage.append(player);
  let disposed = false;
  const parts = ghostParts(ctx.assets);
  const drawPlayer = (skin: HTMLCanvasElement | null): void => {
    if (disposed) return;
    const g = player.getContext('2d');
    if (!g) return;
    player.width = Math.round(parts.silhouette.width * PLAYER_GHOST_SCALE);
    player.height = Math.round(parts.silhouette.height * PLAYER_GHOST_SCALE);
    drawGhost(g, parts, skin, 'neutral', 0, 0, PLAYER_GHOST_SCALE);
  };
  if (ctx.progress.skin !== null) {
    skinToCanvas(ctx.progress.skin).then(drawPlayer, () => drawPlayer(null));
  } else {
    drawPlayer(null);
  }

  const wall = makeButton('GHOST WALL', 'map-wall');
  wall.addEventListener('click', () => {
    ctx.audio.play('sfx-click');
    ctx.send({ type: 'open-wall' });
  });
  const leaderboard = makeButton('LEADERBOARD', 'leaderboard-nav');
  leaderboard.addEventListener('click', () => {
    ctx.audio.play('sfx-click');
    ctx.send({ type: 'open-leaderboard' });
  });
  stage.append(wall, leaderboard);

  return {
    el,
    dispose(): void {
      disposed = true;
    },
  };
}
