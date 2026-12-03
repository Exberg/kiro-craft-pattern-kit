/** Screen 9: Night cleared. The night's three Customers drift upward under the ribbon. */
import { NIGHTS, type NightId } from '../stages';
import { drawGhost } from '../render/ghost';
import { customerSkin } from './order';
import {
  STAGE_H,
  STAGE_W,
  createStage,
  ghostParts,
  makeButton,
  type ScreenContext,
  type ScreenInstance,
} from './context';

const GHOST_SCALE = 0.8;
const RISE_PX_PER_MS = 0.06;

/** Vertical position of a rising ghost: starts below the stage and wraps back to the bottom after leaving the top. */
export function riseY(t: number, index: number, ghostH: number): number {
  const span = STAGE_H + ghostH;
  const start = STAGE_H - 1 - index * (span / 3);
  const y = start - t * RISE_PX_PER_MS;
  return ((((y + ghostH) % span) + span) % span) - ghostH;
}

export function createNightClearedScreen(ctx: ScreenContext, nightId: NightId): ScreenInstance {
  const night = NIGHTS[nightId - 1]!;
  const { el, stage } = createStage(ctx.assets, 'bg-night.webp', 'night-cleared-screen');

  const canvas = document.createElement('canvas');
  canvas.className = 'cleared-canvas';
  canvas.width = STAGE_W;
  canvas.height = STAGE_H;
  const ribbon = document.createElement('div');
  ribbon.className = 'ribbon cleared-ribbon';
  ribbon.textContent = `NIGHT ${nightId} CLEARED`;
  const button = makeButton('CONTINUE', 'cleared-button');
  let sent = false;
  const done = (): void => {
    if (sent) return;
    sent = true;
    ctx.audio.play('sfx-click');
    ctx.send({ type: 'cleared-done' });
  };
  button.addEventListener('click', done);
  stage.append(canvas, ribbon, button);

  const parts = ghostParts(ctx.assets);
  const skins = night.orders.map((o) => customerSkin(ctx.assets, night.skin, o.hueShiftDeg));
  const g = canvas.getContext('2d');
  const ghostW = Math.round(parts.silhouette.width * GHOST_SCALE);
  const ghostH = Math.round(parts.silhouette.height * GHOST_SCALE);
  let disposed = false;
  let raf = 0;
  let t0 = -1;

  const frame = (now: number): void => {
    if (disposed) return;
    if (t0 < 0) t0 = now;
    if (g) {
      g.clearRect(0, 0, STAGE_W, STAGE_H);
      skins.forEach((skin, i) => {
        const x = STAGE_W * (0.25 + 0.25 * i) - ghostW / 2;
        drawGhost(g, parts, skin, 'happy', Math.round(x), Math.round(riseY(now - t0, i, ghostH)), GHOST_SCALE);
      });
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    el,
    dispose(): void {
      disposed = true;
      cancelAnimationFrame(raf);
    },
  };
}
