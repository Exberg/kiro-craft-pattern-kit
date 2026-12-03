/** Shared by every screen module: what a screen receives and what it hands back. */
import type { GameAudio } from '../audio';
import type { LoadedAssets } from '../assets';
import type { GameEvent } from '../game/machine';
import type { Progress } from '../game/progress';
import { SKIN_SIZE, paintMask } from '../ghost/skin';
import type { GhostParts, Mood } from '../render/ghost';

export interface ScreenContext {
  assets: LoadedAssets;
  audio: GameAudio;
  progress: Progress;
  send(event: GameEvent): void;
}

/** A mounted screen. `dispose` stops animation loops and listeners; calling it twice is safe. */
export interface ScreenInstance {
  el: HTMLElement;
  dispose(): void;
}

/** Logical stage size, the size of `bg-night.webp` and `bg-shop.webp`. Canvases use this resolution. */
export const STAGE_W = 1344;
export const STAGE_H = 756;

const MOODS: Mood[] = ['neutral', 'happy', 'angry', 'scare'];

export function image(assets: LoadedAssets, name: string): HTMLImageElement {
  const v = assets.get(name);
  if (!(v instanceof HTMLImageElement)) throw new Error(`Asset ${name} is not an image`);
  return v;
}

/** Silhouette and the four Faces, ready for `drawGhost`. */
export function ghostParts(assets: LoadedAssets): GhostParts {
  const faces = {} as Record<Mood, HTMLImageElement>;
  for (const m of MOODS) faces[m] = image(assets, `face-${m}.webp`);
  return { silhouette: image(assets, 'ghost-silhouette.webp'), faces };
}

/**
 * A full-viewport root with a 16:9 stage inside it, the stage showing `background`.
 * Children go in `stage` and are positioned inside the 16:9 area.
 */
export function createStage(
  assets: LoadedAssets,
  background: string,
  className: string,
): { el: HTMLElement; stage: HTMLElement } {
  const el = document.createElement('div');
  el.className = `screen ${className}`;
  const stage = document.createElement('div');
  stage.className = 'stage';
  stage.style.backgroundImage = `url("${image(assets, background).src}")`;
  el.appendChild(stage);
  return { el, stage };
}

export function makeButton(label: string, className = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `button ${className}`.trim();
  b.textContent = label;
  return b;
}

/** Paint mask of the silhouette: which 64 x 64 cells lie on the body. */
export function silhouetteMask(sil: HTMLImageElement): boolean[] {
  const c = document.createElement('canvas');
  c.width = sil.width;
  c.height = sil.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return new Array<boolean>(SKIN_SIZE * SKIN_SIZE).fill(true);
  g.drawImage(sil, 0, 0);
  return paintMask(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
}
