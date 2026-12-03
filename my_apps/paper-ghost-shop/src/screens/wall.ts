/** Screen 10: Ghost_Wall. */
import { BOB_AMPLITUDE, MAX_SPEED, MIN_SPEED, bobOffset, stepDrifters, type Drifter } from '../ghost/drift';
import { GUESTS } from '../stages';
import { guestSkin } from '../ghost/guests';
import { drawGhost, skinToCanvas } from '../render/ghost';
import {
  STAGE_H,
  STAGE_W,
  createStage,
  ghostParts,
  makeButton,
  silhouetteMask,
  type ScreenContext,
  type ScreenInstance,
} from './context';

/** On-screen side length of one ghost, px in stage space. */
export const WALL_GHOST_SIZE = 150;
const BOUNDS = { w: STAGE_W, h: STAGE_H };

/** Evenly spaced start positions and random headings at 20 to 40 px/s, all inside the bounds. */
export function initialDrifters(count: number, rand: () => number = Math.random): Drifter[] {
  const size = WALL_GHOST_SIZE;
  const cols = Math.ceil(Math.sqrt(count * (BOUNDS.w / BOUNDS.h)));
  const rows = Math.ceil(count / cols);
  const out: Drifter[] = [];
  for (let i = 0; i < count; i++) {
    const cx = (i % cols) + rand() * 0.5 + 0.25;
    const cy = Math.floor(i / cols) + rand() * 0.5 + 0.25;
    const speed = MIN_SPEED + rand() * (MAX_SPEED - MIN_SPEED);
    const angle = rand() * Math.PI * 2;
    out.push({
      x: Math.min(BOUNDS.w - size, (cx / cols) * (BOUNDS.w - size)),
      y: Math.min(
        BOUNDS.h - size - BOB_AMPLITUDE,
        BOB_AMPLITUDE + (cy / rows) * (BOUNDS.h - size - 2 * BOB_AMPLITUDE),
      ),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      phase: rand() * Math.PI * 2,
      size,
    });
  }
  return out;
}

interface WallGhost {
  skin: HTMLCanvasElement | null;
}


export function createWallScreen(ctx: ScreenContext): ScreenInstance {
  const { el, stage } = createStage(ctx.assets, 'bg-night.webp', 'wall-screen');
  const parts = ghostParts(ctx.assets);
  const scale = WALL_GHOST_SIZE / parts.silhouette.width;

  const title = document.createElement('h1');
  title.className = 'ribbon wall-ribbon';
  title.textContent = 'APPRENTICES OF THE SHOP';

  const canvas = document.createElement('canvas');
  canvas.className = 'wall-canvas';
  canvas.width = STAGE_W;
  canvas.height = STAGE_H;

  const you = document.createElement('div');
  you.className = 'you-tag';
  you.textContent = 'YOU';
  you.hidden = true;

  const back = makeButton('BACK', 'wall-back');
  back.addEventListener('click', () => {
    ctx.audio.play('sfx-click');
    ctx.send({ type: 'back' });
  });

  stage.append(canvas, you, title, back);

  // Guests first, the Player_Ghost (when saved) last so it draws on top.
  const mask = silhouetteMask(parts.silhouette);
  const ghosts: WallGhost[] = GUESTS.map(({ style, seed }) => ({
    skin: skinToCanvas(guestSkin(style, seed, mask)),
  }));
  let drifters = initialDrifters(GUESTS.length);
  let disposed = false;
  let playerIndex = -1;

  const savedSkin = ctx.progress.skin;
  if (savedSkin !== null) {
    const add = (skin: HTMLCanvasElement | null): void => {
      if (disposed) return;
      playerIndex = ghosts.length;
      ghosts.push({ skin });
      drifters = [...drifters, ...initialDrifters(1)];
      you.hidden = false;
      el.dataset.ghosts = String(ghosts.length);
    };
    skinToCanvas(savedSkin).then(add, () => add(null));
  }
  el.dataset.ghosts = String(ghosts.length);

  const g = canvas.getContext('2d');
  let raf = 0;
  let last: number | null = null;
  const frame = (t: number): void => {
    const dt = last === null ? 0 : Math.min(t - last, 100);
    last = t;
    drifters = stepDrifters(drifters, dt, BOUNDS);
    if (g) {
      g.clearRect(0, 0, STAGE_W, STAGE_H);
      drifters.forEach((d, i) => {
        const ghost = ghosts[i];
        if (!ghost) return;
        drawGhost(g, parts, ghost.skin, 'neutral', Math.round(d.x), Math.round(d.y + bobOffset(d, t)), scale);
      });
    }
    const p = drifters[playerIndex];
    if (p) {
      you.style.left = `${((p.x + p.size / 2) / STAGE_W) * 100}%`;
      you.style.top = `${((p.y + bobOffset(p, t)) / STAGE_H) * 100}%`;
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
