/** Screen 2: Draw yourself. */
import {
  SWATCHES,
  createGrid,
  createHistory,
  hexToRgb,
  paintLine,
  snapshot,
  undo,
} from '../ghost/paint-grid';
import { SKIN_SIZE } from '../ghost/skin';
import { drawGhost, invalidateSkinCache, skinToCanvas } from '../render/ghost';
import {
  createStage,
  ghostParts,
  image,
  makeButton,
  silhouetteMask,
  type ScreenContext,
  type ScreenInstance,
} from './context';

/** Canvas pixels per silhouette pixel. The 234 x 235 silhouette becomes about 632 x 634. */
const SCALE = 2.7;

type Tool = 'brush' | 'eraser';

function iconButton(ctx: ScreenContext, icon: string, label: string): HTMLButtonElement {
  const b = makeButton('', 'tool-button');
  b.title = label;
  b.setAttribute('aria-label', label);
  const img = document.createElement('img');
  img.src = image(ctx.assets, `icon-${icon}.webp`).src;
  img.alt = '';
  b.appendChild(img);
  return b;
}

export function createDrawScreen(ctx: ScreenContext): ScreenInstance {
  const { el, stage } = createStage(ctx.assets, 'bg-night.webp', 'draw-screen');
  const parts = ghostParts(ctx.assets);
  const mask = silhouetteMask(parts.silhouette);
  const grid = createGrid();
  const history = createHistory();
  const skin = skinToCanvas(grid);
  const skinCtx = skin.getContext('2d');
  let tool: Tool = 'brush';
  let color = hexToRgb(SWATCHES[0]);

  const title = document.createElement('h1');
  title.className = 'ribbon draw-ribbon';
  title.textContent = "YOU'RE DEAD. DRAW YOURSELF.";

  const canvas = document.createElement('canvas');
  canvas.className = 'draw-canvas';
  canvas.width = Math.round(parts.silhouette.width * SCALE);
  canvas.height = Math.round(parts.silhouette.height * SCALE);
  canvas.style.touchAction = 'none';
  const g = canvas.getContext('2d');

  const render = (): void => {
    if (skinCtx) skinCtx.putImageData(new ImageData(new Uint8ClampedArray(grid), SKIN_SIZE, SKIN_SIZE), 0, 0);
    invalidateSkinCache(skin);
    if (!g) return;
    g.clearRect(0, 0, canvas.width, canvas.height);
    drawGhost(g, parts, skin, 'neutral', 0, 0, SCALE);
    // Faint grid so the 64 x 64 cells are visible, over the cells that accept paint.
    g.save();
    g.fillStyle = 'rgba(43, 34, 56, 0.12)';
    const cw = canvas.width / SKIN_SIZE;
    const ch = canvas.height / SKIN_SIZE;
    for (let i = 1; i < SKIN_SIZE; i++) {
      g.fillRect(Math.round(i * cw), 0, 1, canvas.height);
      g.fillRect(0, Math.round(i * ch), canvas.width, 1);
    }
    g.restore();
  };

  // Tools
  const toolBar = document.createElement('div');
  toolBar.className = 'draw-tools';
  const brushBtn = iconButton(ctx, 'brush', 'Brush');
  const eraserBtn = iconButton(ctx, 'eraser', 'Eraser');
  const undoBtn = iconButton(ctx, 'undo', 'Undo');
  const setTool = (t: Tool): void => {
    tool = t;
    brushBtn.classList.toggle('is-selected', t === 'brush');
    eraserBtn.classList.toggle('is-selected', t === 'eraser');
  };
  brushBtn.addEventListener('click', () => setTool('brush'));
  eraserBtn.addEventListener('click', () => setTool('eraser'));
  undoBtn.addEventListener('click', () => {
    if (undo(history, grid)) {
      ctx.audio.play('sfx-click');
      render();
    }
  });
  toolBar.append(brushBtn, eraserBtn, undoBtn);

  // Swatches
  const swatches = document.createElement('div');
  swatches.className = 'draw-swatches';
  const swatchButtons = SWATCHES.map((hex) => {
    const s = document.createElement('button');
    s.type = 'button';
    s.className = 'swatch';
    s.style.background = hex;
    s.setAttribute('aria-label', `Color ${hex}`);
    s.addEventListener('click', () => {
      color = hexToRgb(hex);
      setTool('brush');
      swatchButtons.forEach((o) => o.classList.toggle('is-selected', o === s));
    });
    return s;
  });
  swatchButtons[0]?.classList.add('is-selected');
  swatches.append(...swatchButtons);
  setTool('brush');

  const summon = makeButton('SUMMON ☠', 'draw-summon');
  summon.addEventListener('click', () => {
    ctx.audio.play('sfx-click');
    // The skin canvas holds the grid exactly; an unpainted grid encodes as a transparent PNG.
    ctx.send({ type: 'summoned', skin: skin.toDataURL('image/png') });
  });

  // Pointer painting: one snapshot per stroke, taken before its first change.
  let drawing = false;
  let snapshotTaken = false;
  let lastCell: { x: number; y: number } | null = null;
  const cellAt = (e: PointerEvent): { x: number; y: number } => {
    const r = canvas.getBoundingClientRect();
    return {
      x: Math.floor(((e.clientX - r.left) / r.width) * SKIN_SIZE),
      y: Math.floor(((e.clientY - r.top) / r.height) * SKIN_SIZE),
    };
  };
  const dab = (e: PointerEvent): void => {
    const c = cellAt(e);
    const from = lastCell ?? c;
    // Snapshot the grid before the stroke's first change, so Undo restores it.
    const before = snapshotTaken ? null : snapshot(grid);
    const changed = paintLine(grid, mask, from.x, from.y, c.x, c.y, tool === 'brush' ? color : null);
    lastCell = c;
    if (!changed) return;
    if (before) {
      history.stack.push(before);
      snapshotTaken = true;
    }
    render();
  };
  const end = (): void => {
    drawing = false;
    snapshotTaken = false;
    lastCell = null;
  };
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    drawing = true;
    snapshotTaken = false;
    lastCell = null;
    canvas.setPointerCapture(e.pointerId);
    dab(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drawing) dab(e);
  });
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  stage.append(title, toolBar, canvas, swatches, summon);
  render();

  return {
    el,
    dispose(): void {
      end();
    },
  };
}
