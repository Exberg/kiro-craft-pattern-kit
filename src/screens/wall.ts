/** Screen 10: Ghost_Wall. */
import { BOB_AMPLITUDE, MAX_SPEED, MIN_SPEED, bobOffset, stepDrifters, type Drifter } from '../ghost/drift';
import { GUESTS } from '../stages';
import { guestSkin } from '../ghost/guests';
import { sampleGhosts } from '../leaderboard/client';
import { publicGuestId } from '../leaderboard/guest';
import { syncGhostCompletion } from '../leaderboard/ghost-progress';
import { drawGhost, skinToCanvas } from '../render/ghost';
import { actionButton } from './artwork-gallery';
import { createWallProfile, type WallProfile } from './wall-profile';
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
const WALL_TOP = 111;
const WALL_BOUNDS = { w: STAGE_W, h: STAGE_H - WALL_TOP - 92 };
const WALL_COLUMNS = 5;
const CELL_INSET = 18;

/** Evenly spaced start positions and random headings at 20 to 40 px/s, all inside the bounds. */
export function initialDrifters(count: number, rand: () => number = Math.random, bounds = BOUNDS): Drifter[] {
  const size = WALL_GHOST_SIZE;
  const cols = Math.ceil(Math.sqrt(count * (bounds.w / bounds.h)));
  const rows = Math.ceil(count / cols);
  const out: Drifter[] = [];
  for (let i = 0; i < count; i++) {
    const cx = (i % cols) + rand() * 0.5 + 0.25;
    const cy = Math.floor(i / cols) + rand() * 0.5 + 0.25;
    const speed = MIN_SPEED + rand() * (MAX_SPEED - MIN_SPEED);
    const angle = rand() * Math.PI * 2;
    out.push({
      x: Math.min(bounds.w - size, (cx / cols) * (bounds.w - size)),
      y: Math.min(
        bounds.h - size - BOB_AMPLITUDE,
        BOB_AMPLITUDE + (cy / rows) * (bounds.h - size - 2 * BOB_AMPLITUDE),
      ),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      phase: rand() * Math.PI * 2,
      size,
    });
  }
  return out;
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

  const profile = createWallProfile(ctx, parts);
  const status = document.createElement('p');
  status.className = 'wall-status';
  status.setAttribute('role', 'status');

  const back = makeButton('BACK', 'wall-back');
  back.addEventListener('click', () => {
    ctx.audio.play('sfx-click');
    ctx.send({ type: 'back' });
  });

  stage.append(canvas, title, status, back, profile.el);

  const mask = silhouetteMask(parts.silhouette);
  const ghosts: WallProfile[] = GUESTS.map(({ style, seed }, index) => ({
    kind: 'sample',
    nickname: `Sample guest ${index + 1}`,
    skin: skinToCanvas(guestSkin(style, seed, mask)),
  }));
  const savedSkin = ctx.progress.skin;
  if (savedSkin) {
    const own: WallProfile = { kind: 'self', skin: null };
    ghosts.push(own);
    void skinToCanvas(savedSkin).then((skin) => { own.skin = skin; }, () => {});
  }
  el.dataset.ghosts = String(ghosts.length);

  const controller = new AbortController();
  let disposed = false;
  const cell = { w: WALL_BOUNDS.w / WALL_COLUMNS, h: WALL_BOUNDS.h / Math.ceil(ghosts.length / WALL_COLUMNS) };
  const lane = { w: cell.w - CELL_INSET * 2, h: cell.h - CELL_INSET * 2 };
  const hitButtons = ghosts.map((ghost, index) => {
    const hit = actionButton(ghost.kind === 'self' ? 'You' : ghost.nickname);
    hit.className = 'wall-ghost-hit';
    hit.classList.toggle('wall-ghost-self', ghost.kind === 'self');
    hit.setAttribute('aria-haspopup', 'dialog');
    const x = (index % WALL_COLUMNS) * cell.w;
    const y = WALL_TOP + Math.floor(index / WALL_COLUMNS) * cell.h;
    hit.style.left = `${x / STAGE_W * 100}%`;
    hit.style.top = `${y / STAGE_H * 100}%`;
    hit.style.width = `${cell.w / STAGE_W * 100}%`;
    hit.style.height = `${cell.h / STAGE_H * 100}%`;
    hit.addEventListener('click', () => {
      ctx.audio.play('sfx-click');
      profile.open(ghosts[index]!);
    });
    const badge = document.createElement('span');
    badge.textContent = hit.textContent;
    hit.replaceChildren(badge);
    stage.insertBefore(hit, title);
    return { badge, x: x + CELL_INSET, y: y + CELL_INSET };
  });

  async function loadCommunity() {
    status.textContent = 'Looking for community ghosts…';
    try {
      const { ghosts: community } = await sampleGhosts(await publicGuestId(), controller.signal);
      const skins = await Promise.allSettled(community.map((ghost) => skinToCanvas(ghost.skin)));
      if (disposed) return;
      let loaded = 0;
      for (const [index, ghost] of community.entries()) {
        const image = skins[index];
        const item = hitButtons[index];
        if (!item || image?.status !== 'fulfilled') continue;
        ghosts[index] = { kind: 'community', skin: image.value, playerId: ghost.playerId, nickname: ghost.nickname, completed: ghost.completed };
        item.badge.textContent = ghost.nickname;
        loaded++;
      }
      status.textContent = loaded < GUESTS.length ? `${loaded}/9 community ghosts · other spots are sample guests` : '';
    } catch {
      if (!disposed) status.textContent = 'Community ghosts unavailable · showing sample guests';
    }
  }
  void loadCommunity();
  void syncGhostCompletion(ctx.progress).catch(() => {});

  const g = canvas.getContext('2d');
  let drifters = ghosts.map(() => initialDrifters(1, Math.random, lane)[0]!);
  let raf = 0;
  let last: number | null = null;
  let motionTime = 0;
  const frame = (t: number): void => {
    const dt = last === null || profile.el.open ? 0 : Math.min(t - last, 100);
    last = t;
    motionTime += dt;
    if (dt > 0) drifters = stepDrifters(drifters, dt, lane);
    if (g) {
      g.clearRect(0, 0, STAGE_W, STAGE_H);
      drifters.forEach((d, index) => {
        const { x, y } = hitButtons[index]!;
        drawGhost(g, parts, ghosts[index]!.skin, 'neutral', Math.round(x + d.x), Math.round(y + d.y + bobOffset(d, motionTime)), scale);
      });
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    el,
    dispose(): void {
      disposed = true;
      controller.abort();
      profile.dispose();
      cancelAnimationFrame(raf);
    },
  };
}
