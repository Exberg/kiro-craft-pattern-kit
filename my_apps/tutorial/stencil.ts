type Pt = { x: number; y: number };
type Operation = { type: string; lasso?: Pt[]; path?: Pt[] };

// Gus's sheet guide follows the studio mascot's rounded head, trailing hem, and face.
const body = [
  [.08, .94], [.08, .48], [.11, .33], [.18, .20], [.29, .11], [.41, .06], [.53, .05],
  [.65, .08], [.76, .15], [.85, .25], [.91, .38], [.93, .49], [.93, .94],
  [.80, .83], [.66, .94], [.52, .83], [.38, .94], [.24, .83], [.08, .94],
];
const eyes = [
  [[.36, .43], [.39, .39], [.42, .43], [.41, .49], [.38, .51], [.35, .48], [.36, .43]],
  [[.59, .43], [.62, .39], [.65, .43], [.64, .49], [.61, .51], [.58, .48], [.59, .43]],
];
const smile = [[.42, .57], [.46, .62], [.50, .64], [.55, .62], [.59, .57]];

export function ghostStencil(x: number, y: number, w: number, h: number) {
  const fit = (path: number[][]): Pt[] => path.map(([u = 0, v = 0]) => ({ x: x + u * w, y: y + v * h }));
  return { outline: fit(body), eyes: eyes.map(fit), smile: fit(smile) };
}

export function drawnPaths(ops: Operation[], tool: 'gouge' | 'blade' | 'etch'): Pt[][] {
  return ops.flatMap((op) => {
    if (op.type !== tool) return [];
    if (op.lasso) return [op.lasso.concat(op.lasso.slice(0, 1))];
    if (op.path) return [op.path];
    return [];
  });
}

function distanceToSegment(p: Pt, a: Pt, b: Pt): number {
  const x = b.x - a.x;
  const y = b.y - a.y;
  const lengthSquared = x * x + y * y;
  const t = lengthSquared > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / lengthSquared)) : 0;
  return Math.hypot(p.x - a.x - t * x, p.y - a.y - t * y);
}

/** Give an imperfect hand enough room without accepting a line that only clips the guide. */
export function traced(target: Pt[], paths: Pt[][], tolerance: number): boolean {
  let samples = 0;
  let hits = 0;
  for (const [index, a] of target.slice(0, -1).entries()) {
    const b = target[index + 1]!;
    const count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (tolerance / 2)));
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count;
      const point = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (paths.some((path) => path.some((end, k) => k > 0 && distanceToSegment(point, path[k - 1]!, end) <= tolerance))) hits++;
      samples++;
    }
  }
  return samples > 0 && hits / samples >= 0.72;
}

export function createStencilOverlay(stage: HTMLElement) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.classList.add('craft-stencil');
  svg.setAttribute('aria-hidden', 'true');
  stage.append(svg);
  return {
    draw(paths: Pt[][], project: (point: Pt) => Pt | null, reference?: Pt[], misses: Pt[][] = [], solid = false) {
      svg.setAttribute('viewBox', `0 0 ${Math.max(stage.clientWidth, 1)} ${Math.max(stage.clientHeight, 1)}`);
      svg.replaceChildren(...[...(reference ? [reference] : []), ...paths, ...misses].map((points) => {
        const path = document.createElementNS(ns, 'path');
        if (points === reference) path.classList.add('craft-stencil-reference');
        if (misses.includes(points)) path.classList.add('craft-stencil-missed');
        if (solid) path.classList.add('craft-stencil-solid');
        let penDown = false;
        const d = points.map((point) => {
          const p = project(point);
          if (!p) {
            penDown = false;
            return '';
          }
          const command = `${penDown ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
          penDown = true;
          return command;
        }).join('');
        path.setAttribute('d', d);
        return path;
      }));
    },
  };
}

export function createTraceCoach(stage: HTMLElement, project: (point: Pt) => Pt | null) {
  const stencil = createStencilOverlay(stage);
  const point = document.createElement('button');
  point.type = 'button';
  point.className = 'craft-trace-point';
  point.hidden = true;
  const arrow = document.createElement('span');
  arrow.className = 'craft-trace-arrow';
  arrow.textContent = '➜';
  arrow.setAttribute('aria-hidden', 'true');
  stage.append(point, arrow);
  let path: Pt[] | undefined;
  let index = 0;
  let taps = false;
  let run: (path: Pt[]) => void;
  let draw: () => void = () => {};
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.textContent = 'Tap guide points';
  toggle.className = 'craft-trace-toggle';
  toggle.setAttribute('aria-pressed', 'false');
  toggle.addEventListener('click', () => {
    taps = !taps;
    toggle.setAttribute('aria-pressed', String(taps));
    index = 0;
    draw();
  });
  stage.append(toggle);
  point.addEventListener('click', () => {
    if (!path || !taps) return;
    if (++index === path.length) {
      index = 0;
      run(path);
    }
    draw();
  });
  return (target: Pt[] | undefined, commit: (path: Pt[]) => void, drawn: Pt[][], tolerance: number, reference?: Pt[], lightTarget?: Pt[]) => {
    if (target !== path) index = 0;
    path = target;
    run = commit;
    draw = () => {
      const misses = path && drawn.length ? path.slice(1).flatMap((end, i) => {
        const segment = [path![i]!, end];
        return traced(segment, drawn, tolerance) ? [] : [segment];
      }) : [];
      stencil.draw(path ? [path] : lightTarget ? [lightTarget] : [], project, reference, misses);
      toggle.hidden = !path;
      const here = path && project(path[index]!);
      const next = path && project(path[1]!);
      point.hidden = !here;
      arrow.hidden = !here || !next || taps;
      if (!here) return;
      point.style.left = `${here.x}px`;
      point.style.top = `${here.y}px`;
      point.textContent = taps ? String(index + 1) : 'Start';
      point.disabled = !taps;
      point.setAttribute('aria-label', `Trace point ${index + 1} of ${path!.length}`);
      if (next) {
        arrow.style.left = `${here.x + (next.x - here.x) * .65}px`;
        arrow.style.top = `${here.y + (next.y - here.y) * .65}px`;
        arrow.style.rotate = `${Math.atan2(next.y - here.y, next.x - here.x)}rad`;
      }
    };
    draw();
  };
}
