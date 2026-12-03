/** Jumpscares: the Summon scare (white ghost) and the Timeout scare (the Customer, from black). */
import { drawGhost } from '../render/ghost';
import { ghostParts, type ScreenContext } from './context';

/** White flash before the ghost appears (Summon only), ms. */
export const FLASH_MS = 120;
/** Growth phase, ms, ease-in. */
export const GROW_MS = 500;
/** Full-size hold, ms. */
export const HOLD_MS = 600;
/** Fade-out, ms. */
export const FADE_MS = 300;
/** Ghost height at the start of the growth, in viewport heights (Summon). */
export const START_SCALE_VH = 0.4;
/** Ghost height at the end of the growth, in viewport heights. */
export const END_SCALE_VH = 1.3;

/** Total Summon length. Requirement 3.2 caps it at 2000 ms. */
export const SUMMON_TOTAL_MS = FLASH_MS + GROW_MS + HOLD_MS + FADE_MS;
/** Timeout runs the same timeline without the white flash. */
export const TIMEOUT_TOTAL_MS = GROW_MS + HOLD_MS + FADE_MS;

export interface JumpscareOptions {
  /** The Customer's skin for the Timeout scare. `null` draws a white ghost. */
  skin: HTMLCanvasElement | null;
  /** Where the Customer sits on screen (Order_Card). `null` grows from the Summon start size. */
  fromRect: DOMRect | null;
  /** Timeout: black screen, no white flash. */
  blackout: boolean;
  ctx: ScreenContext;
}

export interface JumpscareFrame {
  /** White flash covers the screen. */
  flash: boolean;
  /** 0 = start size, 1 = end size. */
  grow: number;
  /** Overlay opacity, 1 until the fade. */
  opacity: number;
  /** The ghost is drawn. */
  ghost: boolean;
}

const easeIn = (t: number): number => t * t;

/** Pure timeline: what to show `t` ms after the jumpscare starts. */
export function jumpscareFrame(t: number, blackout: boolean): JumpscareFrame {
  const flashMs = blackout ? 0 : FLASH_MS;
  if (t < flashMs) return { flash: true, grow: 0, opacity: 1, ghost: false };
  const u = t - flashMs;
  if (u < GROW_MS) return { flash: false, grow: easeIn(u / GROW_MS), opacity: 1, ghost: true };
  if (u < GROW_MS + HOLD_MS) return { flash: false, grow: 1, opacity: 1, ghost: true };
  const f = Math.min(1, (u - GROW_MS - HOLD_MS) / FADE_MS);
  return { flash: false, grow: 1, opacity: 1 - f, ghost: true };
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

/** Plays the scare over `root`. Resolves when it ends; the caller sends the next event. */
export function playJumpscare(root: HTMLElement, opts: JumpscareOptions): Promise<void> {
  const { skin, fromRect, blackout, ctx } = opts;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const total = blackout ? TIMEOUT_TOTAL_MS : SUMMON_TOTAL_MS;

  const overlay = document.createElement('div');
  overlay.className = 'jumpscare';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:1000;background:#000;pointer-events:none';
  const canvas = document.createElement('canvas');
  canvas.width = vw;
  canvas.height = vh;
  canvas.style.cssText = 'width:100%;height:100%;display:block;image-rendering:pixelated';
  overlay.appendChild(canvas);
  root.appendChild(overlay);

  const g = canvas.getContext('2d');
  const parts = ghostParts(ctx.assets);
  const sil = parts.silhouette;

  // Start and end boxes, as center and height in px.
  const endH = END_SCALE_VH * vh;
  const startH = blackout && fromRect ? fromRect.height : START_SCALE_VH * vh;
  const startCx = blackout && fromRect ? fromRect.left + fromRect.width / 2 : vw / 2;
  const startCy = blackout && fromRect ? fromRect.top + fromRect.height / 2 : vh / 2;

  ctx.audio.play('sfx-scream');

  return new Promise<void>((resolve) => {
    const t0 = performance.now();
    const step = (now: number): void => {
      const t = now - t0;
      if (t >= total) {
        overlay.remove();
        resolve();
        return;
      }
      const fr = jumpscareFrame(t, blackout);
      overlay.style.opacity = String(fr.opacity);
      if (g) {
        g.fillStyle = fr.flash ? '#fff' : '#000';
        g.fillRect(0, 0, vw, vh);
        if (fr.ghost) {
          const h = lerp(startH, endH, fr.grow);
          const cx = lerp(startCx, vw / 2, fr.grow);
          const cy = lerp(startCy, vh / 2, fr.grow);
          const scale = h / sil.height;
          const w = sil.width * scale;
          drawGhost(g, parts, blackout ? skin : null, 'scare', cx - w / 2, cy - h / 2, scale);
        }
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
