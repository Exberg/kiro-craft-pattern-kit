import type { Design, Pt, SheetBox } from '@paper-cut-kit/core';
import { paperPicture } from './preview';
import { fitFrame } from './raster';
import type { PapelSession } from './session';
import { screenToSheet, sheetToScreen } from './view';
import { createStencilOverlay } from '../../tutorial/stencil';

function button(text: string, action: () => void): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = text;
  el.addEventListener('click', action);
  return el;
}

export function addStampTools(toolbar: HTMLElement, stage: HTMLElement, session: PapelSession, getRotation: () => number) {
  const controls = document.createElement('div');
  controls.className = 'pp-stamp-tools';
  controls.hidden = true;
  controls.innerHTML = '<label>Shape <select><option>Circle</option><option>Diamond</option><option>Petal</option></select></label><label>Size <input type="range" min="8" max="80" value="32"></label><label>Angle <input type="range" min="0" max="360" value="0" step="5"></label>';
  const sheet = session.getSheet();
  let centre = { x: sheet.w / 2, y: sheet.h / 2 };
  const type = controls.querySelector('select')!;
  const [size, angle] = controls.querySelectorAll('input');
  const area = document.createElement('div');
  area.className = 'pp-stamp-placement';
  area.hidden = true;
  area.setAttribute('aria-label', 'Tap or drag to position stamp');
  stage.append(area);
  const outline = createStencilOverlay(stage);
  function vertices(): Pt[] {
    const radius = Number(size!.value) / 2;
    const turn = Number(angle!.value) * Math.PI / 180;
    const count = type.value === 'Diamond' ? 4 : 32;
    return Array.from({ length: count }, (_, i) => {
      const t = i * Math.PI * 2 / count;
      const petal = type.value === 'Petal' ? .70 + .30 * Math.cos(t * 5) : 1;
      return { x: centre.x + Math.cos(t + turn) * radius * petal, y: centre.y + Math.sin(t + turn) * radius * petal };
    });
  }
  function projection() {
    const vp = { width: stage.clientWidth, height: stage.clientHeight };
    return { vp, frame: fitFrame(sheet, vp.width, vp.height), rotation: getRotation() };
  }
  function render() {
    const { vp, frame, rotation } = projection();
    const ring = vertices();
    outline.draw(controls.hidden ? [] : [[...ring, ring[0]!]], (p) =>
      sheetToScreen({ x: frame.ox + p.x * frame.scale, y: frame.oy + p.y * frame.scale }, vp, rotation));
  }
  function setOpen(open: boolean) {
    controls.hidden = !open;
    area.hidden = !open;
    toggle.setAttribute('aria-pressed', String(open));
    if (open) {
      session.pointer.cancel();
      centre = { x: sheet.w * (session.getFoldState().stack.length ? .25 : .5), y: sheet.h / 2 };
    }
    render();
  }
  function place(e: PointerEvent) {
    const { vp, frame, rotation } = projection();
    const rect = stage.getBoundingClientRect();
    const p = screenToSheet({ x: e.clientX - rect.left, y: e.clientY - rect.top }, vp, rotation);
    centre = { x: Math.max(0, Math.min(sheet.w, (p.x - frame.ox) / frame.scale)), y: Math.max(0, Math.min(sheet.h, (p.y - frame.oy) / frame.scale)) };
    render();
  }
  area.addEventListener('pointerdown', (event) => {
    area.setPointerCapture(event.pointerId);
    place(event);
  });
  area.addEventListener('pointermove', (event) => {
    if (area.hasPointerCapture(event.pointerId)) place(event);
  });
  controls.addEventListener('input', render);
  const move = (x: number, y: number) => () => {
    centre.x = Math.max(0, Math.min(sheet.w, centre.x + x));
    centre.y = Math.max(0, Math.min(sheet.h, centre.y + y));
    render();
  };
  controls.append(button('←', move(-5, 0)), button('↑', move(0, -5)), button('↓', move(0, 5)), button('→', move(5, 0)),
    button('Cut shape', () => { if (session.cutStamp(vertices())) setOpen(false); }));
  const toggle = button('Shape stamp', () => setOpen(controls.hidden));
  toggle.setAttribute('aria-pressed', 'false');
  toolbar.append(toggle, controls);
  new ResizeObserver(render).observe(stage);
  return render;
}

interface Flag { sheet: SheetBox; design: Design; color: string; }
const garlandKey = 'kiro-craft-pattern-kit.paper-garland.v1';

export function addGarland(toolbar: HTMLElement, session: PapelSession): void {
  let flags: Flag[] = [];
  let spacing = 10;
  try {
    const saved = JSON.parse(localStorage.getItem(garlandKey) ?? '{}');
    if (Array.isArray(saved.flags)) flags = saved.flags;
    if (Number.isFinite(saved.spacing)) spacing = saved.spacing;
  } catch {}
  const dialog = document.createElement('dialog');
  dialog.className = 'craft-share pp-garland';
  dialog.setAttribute('aria-label', 'Paper garland');
  dialog.innerHTML = '<h2>Paper garland</h2><p>Hang up to five of your finished sheets and arrange them on the string.</p><label>Spacing <input type="range" min="4" max="30"></label><div class="pp-garland-line"></div>';
  const string = dialog.querySelector<HTMLElement>('.pp-garland-line')!;
  const gap = dialog.querySelector('input')!;
  gap.value = String(spacing);
  function render() {
    string.style.gap = `${spacing}px`;
    add.disabled = flags.length >= 5;
    string.replaceChildren(...flags.map((flag, index) => {
      const item = document.createElement('div');
      item.append(paperPicture(flag.sheet, flag.design, flag.color));
      const swap = (at: number) => () => {
        [flags[index], flags[at]] = [flags[at]!, flags[index]!];
        save();
      };
      const left = button('←', swap(index - 1));
      const right = button('→', swap(index + 1));
      left.disabled = index === 0;
      right.disabled = index === flags.length - 1;
      left.setAttribute('aria-label', `Move flag ${index + 1} left`);
      right.setAttribute('aria-label', `Move flag ${index + 1} right`);
      const color = document.createElement('input');
      color.type = 'color';
      color.value = flag.color;
      color.setAttribute('aria-label', `Colour of flag ${index + 1}`);
      color.addEventListener('change', () => { flag.color = color.value; save(); });
      item.append(left, right, color, button('Remove', () => { flags.splice(index, 1); save(); }));
      return item;
    }));
  }
  function save() {
    try { localStorage.setItem(garlandKey, JSON.stringify({ flags, spacing })); } catch {}
    render();
  }
  const add = button('Hang current design', () => {
    flags.push({ sheet: session.getSheet(), design: session.getDesign(), color: session.getSwatch() });
    save();
  });
  gap.addEventListener('input', () => { spacing = Number(gap.value); save(); });
  dialog.append(add, button('Close', () => dialog.close()));
  document.body.append(dialog);
  toolbar.append(button('Garland', () => { render(); dialog.showModal(); }));
}
