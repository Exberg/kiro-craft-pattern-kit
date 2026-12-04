import type { Pt } from '@paper-cut-kit/core';
import { createStencilOverlay } from '../../tutorial/stencil';
import type { Input } from './input';
import { projectWrap, nearestWrapX } from './projection';
import { PUMPKIN_SURFACE } from './mask';
import { eraseSketchAt } from './sketch-erase';
import type { createStudioHistory } from './studio-history';

export function addViewControls(app: HTMLElement, stage: HTMLElement, turn: (angle: number) => void) {
  const nav = document.createElement('nav');
  nav.className = 'sf-view-controls';
  nav.setAttribute('aria-label', 'Pumpkin viewpoints');
  const directions = [['Front', 0], ['Right', Math.PI / 2], ['Back', Math.PI], ['Left', -Math.PI / 2]] as const;
  const buttons = directions.map(([name, angle]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.addEventListener('click', () => turn(angle));
    return button;
  });
  const status = document.createElement('output');
  nav.append(...buttons, status);
  app.insertBefore(nav, stage);
  let previous = -1;
  return (angle: number) => {
    const degrees = (Math.round(angle * 180 / Math.PI) % 360 + 360) % 360;
    if (degrees === previous) return;
    previous = degrees;
    const direction = Math.round(degrees / 90) % 4;
    status.textContent = `${directions[direction]![0]} · ${degrees}°`;
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === direction)));
  };
}

export function addSketchTools(
  app: HTMLElement,
  stage: HTMLElement,
  input: Input,
  getRotation: () => number,
  chooseRotate: () => void,
  history: Pick<ReturnType<typeof createStudioHistory>, 'record'>,
) {
  const controls = document.createElement('details');
  controls.className = 'sf-sketch-tools';
  controls.innerHTML = '<summary>Sketch layer</summary><div><button type="button">Draw sketch</button><button type="button">Erase sketch</button><label><input type="checkbox" checked> Show sketch</label><label>Opacity <input type="range" min="15" max="100" value="65"></label><button type="button">Clear sketch</button></div>';
  app.insertBefore(controls, stage);
  const [draw, erase, clear] = controls.querySelectorAll('button');
  const [shown, opacity] = controls.querySelectorAll('input');
  const hit = document.createElement('div');
  hit.className = 'sf-sketch-hit';
  hit.hidden = true;
  stage.append(hit);
  const layer = createStencilOverlay(stage);
  stage.querySelector<SVGSVGElement>('svg.craft-stencil')?.classList.add('sf-sketch-layer');
  const svg = stage.querySelector<SVGSVGElement>('.sf-sketch-layer')!;
  let paths: Pt[][] = [];
  let active: Pt[] | undefined;
  let beforeErase: Pt[][] | undefined;
  let lastErased: Pt | undefined;
  let tool: 'draw' | 'erase' | undefined;
  let owner: number | undefined;
  let lastAngle = Number.NaN;
  let dirty = true;
  const cancelStroke = () => {
    const pointer = owner;
    owner = undefined;
    if (beforeErase) paths = beforeErase;
    if (pointer !== undefined && hit.hasPointerCapture(pointer)) hit.releasePointerCapture(pointer);
    active = undefined;
    beforeErase = undefined;
    lastErased = undefined;
    dirty = true;
  };
  const setTool = (next: typeof tool) => {
    cancelStroke();
    tool = next;
    hit.hidden = !tool;
    draw!.setAttribute('aria-pressed', String(tool === 'draw'));
    erase!.setAttribute('aria-pressed', String(tool === 'erase'));
  };
  function record(label: string, before: Pt[][], after: Pt[][]) {
    if (before === after) return;
    const restore = (snapshot: Pt[][]) => {
      cancelStroke();
      paths = snapshot;
      return true;
    };
    paths = after;
    dirty = true;
    history.record({ label, undo: () => restore(before), redo: () => restore(after) });
  }
  draw!.addEventListener('click', () => { chooseRotate(); setTool(tool === 'draw' ? undefined : 'draw'); });
  erase!.addEventListener('click', () => { chooseRotate(); setTool(tool === 'erase' ? undefined : 'erase'); });
  clear!.addEventListener('click', () => {
    cancelStroke();
    if (paths.length) record('Cleared sketch', paths, []);
  });
  controls.addEventListener('input', () => { dirty = true; });
  controls.addEventListener('toggle', () => { if (!controls.open) setTool(undefined); });

  function sample(event: PointerEvent): Pt | null {
    const r = stage.getBoundingClientRect();
    const x = event.clientX - r.left;
    const y = event.clientY - r.top;
    if (Math.hypot(x / r.width - .5, y / r.height - .5) > .5) return null;
    return input.mapToSheet(x, y);
  }
  function edit(event: PointerEvent) {
    const p = sample(event);
    if (!p) return;
    if (tool === 'erase') {
      const radius = 11;
      const width = PUMPKIN_SURFACE.w;
      const previous = lastErased ?? p;
      const x = nearestWrapX(p.x, previous.x, width);
      const dx = x - previous.x;
      const dy = p.y - previous.y;
      const count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (radius / 2)));
      for (let i = 1; i <= count; i++) {
        paths = eraseSketchAt(paths, { x: previous.x + dx * i / count, y: previous.y + dy * i / count }, radius, width);
      }
      lastErased = p;
    } else active?.push(p);
    dirty = true;
  }
  hit.addEventListener('pointerdown', (event) => {
    if (owner !== undefined || !sample(event)) return;
    owner = event.pointerId;
    hit.setPointerCapture(owner);
    if (tool === 'draw') active = [];
    else beforeErase = paths;
    edit(event);
  });
  hit.addEventListener('pointermove', (event) => { if (owner === event.pointerId) edit(event); });
  hit.addEventListener('pointerup', (event) => {
    if (owner !== event.pointerId) return;
    edit(event);
    const before = beforeErase ?? paths;
    const after = active && active.length > 1 ? [...paths, active] : paths;
    cancelStroke();
    record(tool === 'erase' ? 'Erased part of sketch' : 'Drew sketch', before, after);
  });
  const cancelPointer = (event: PointerEvent) => { if (event.pointerId === owner) cancelStroke(); };
  hit.addEventListener('pointercancel', cancelPointer);
  hit.addEventListener('lostpointercapture', cancelPointer);
  new ResizeObserver(() => { dirty = true; }).observe(stage);
  return {
    stop: () => setTool(undefined),
    reset() { setTool(undefined); paths = []; },
    render() {
      const angle = getRotation();
      if (!dirty && angle === lastAngle) return;
      lastAngle = angle;
      dirty = false;
      svg.style.opacity = String(Number(opacity!.value) / 100);
      const size = { width: stage.clientWidth, height: stage.clientHeight };
      layer.draw(shown!.checked ? [...paths, ...(active ? [active] : [])] : [], (p) => projectWrap(p, PUMPKIN_SURFACE, size, angle), undefined, [], true);
    },
  };
}
