/** Screen 1: Title. */
import { bobOffset, type Drifter } from '../ghost/drift';
import { drawGhost } from '../render/ghost';
import { createStage, ghostParts, makeButton, type ScreenContext, type ScreenInstance } from './context';

const GHOST_SCALE = 1.1;
const BOB_PHASE: Drifter = { x: 0, y: 0, vx: 0, vy: 0, phase: 0, size: 0 };

export function createTitleScreen(ctx: ScreenContext): ScreenInstance {
  const { el, stage } = createStage(ctx.assets, 'bg-night.webp', 'title-screen');
  const parts = ghostParts(ctx.assets);

  const title = document.createElement('h1');
  title.className = 'ribbon title-ribbon';
  title.textContent = 'THE PAPER GHOST SHOP';

  const canvas = document.createElement('canvas');
  canvas.className = 'title-ghost';
  canvas.width = Math.round(parts.silhouette.width * GHOST_SCALE) + 32;
  canvas.height = Math.round(parts.silhouette.height * GHOST_SCALE) + 32;

  const enter = makeButton('▶ ENTER', 'title-enter');
  enter.addEventListener('click', () => {
    ctx.audio.play('sfx-click');
    ctx.send({ type: 'enter' });
  });
  const wall = makeButton('GHOST WALL', 'title-wall');
  wall.addEventListener('click', () => {
    ctx.audio.play('sfx-click');
    ctx.send({ type: 'open-wall' });
  });

  const leaderboard = makeButton('LEADERBOARD', 'leaderboard-nav');
  leaderboard.addEventListener('click', () => {
    ctx.audio.play('sfx-click');
    ctx.send({ type: 'open-leaderboard' });
  });
  stage.append(title, canvas, enter, wall, leaderboard);

  const g = canvas.getContext('2d');
  let raf = 0;
  const frame = (t: number): void => {
    if (g) {
      g.clearRect(0, 0, canvas.width, canvas.height);
      drawGhost(g, parts, null, 'neutral', 16, 16 + bobOffset(BOB_PHASE, t), GHOST_SCALE);
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    el,
    dispose(): void {
      cancelAnimationFrame(raf);
    },
  };
}
