/** Vanilla-DOM toolbar, swatch picker, snap selector, and export panel for Papel_Picado_Studio. */
import type { PapelSession, Tool } from './session';
import { SNAP_ANGLES_DEG } from './view';
import { oplogFileName, oplogJson, runExport } from './export-pipeline';
import type { LoadedAssets } from './assets';
/** Tissue colors, in the order they appear in tissue-swatches.svg. */
export const SWATCHES: ReadonlyArray<{ name: string; color: string }> = [
  { name: 'Magenta', color: '#e6007e' },
  { name: 'Orange', color: '#ff7a00' },
  { name: 'Yellow', color: '#ffd400' },
  { name: 'Turquoise', color: '#00b5b8' },
  { name: 'Purple', color: '#7b2fbf' },
  { name: 'Green', color: '#2fa84f' },
];
export interface Toolbar {
  element: HTMLElement;
  panel: HTMLElement;
  message: HTMLElement;
  /** Refresh pressed/disabled state from the session. */
  refresh(): void;
  showMessage(m: string | null): void;
}
function download(name: string, data: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function createToolbar(session: PapelSession, assets: LoadedAssets): Toolbar {
  const element = document.createElement('div');
  element.className = 'pp-toolbar';
  element.setAttribute('role', 'toolbar');
  const panel = document.createElement('div');
  panel.className = 'pp-panel';
  panel.hidden = true;
  panel.setAttribute('aria-live', 'polite');
  const message = document.createElement('div');
  message.className = 'pp-message';
  message.setAttribute('role', 'status');
  message.hidden = true;
  const button = (label: string, iconName: string | null, onClick: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    if (iconName) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = (assets.get(iconName) as HTMLImageElement).src;
      b.appendChild(img);
    }
    b.appendChild(document.createTextNode(label));
    b.addEventListener('click', onClick);
    element.appendChild(b);
    return b;
  };
  const sep = () => {
    const s = document.createElement('span');
    s.className = 'pp-sep';
    element.appendChild(s);
  };
  const tools: Array<[Tool, HTMLButtonElement]> = [
    ['gouge', button('Gouge', 'icon-gouge.svg', () => session.setTool('gouge'))],
    ['blade', button('Blade', 'icon-blade.svg', () => session.setTool('blade'))],
  ];
  sep();
  button('Fold', 'icon-fold.svg', () => void session.fold());
  button('Unfold', 'icon-unfold.svg', () => void session.unfold());
  sep();
  const undo = button('Undo', 'icon-undo.svg', () => void session.undo());
  const redo = button('Redo', 'icon-redo.svg', () => void session.redo());
  sep();
  const swatchWrap = document.createElement('span');
  swatchWrap.className = 'pp-swatches';
  swatchWrap.setAttribute('role', 'group');
  swatchWrap.setAttribute('aria-label', 'Tissue color');
  const swatchButtons: Array<[string, HTMLButtonElement]> = SWATCHES.map(({ name, color }) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pp-swatch';
    b.title = name;
    b.setAttribute('aria-label', name);
    b.style.background = color;
    b.addEventListener('click', () => session.setSwatch(color));
    swatchWrap.appendChild(b);
    return [color, b];
  });
  element.appendChild(swatchWrap);
  const snapLabel = document.createElement('label');
  snapLabel.textContent = 'Snap ';
  const snap = document.createElement('select');
  for (const deg of SNAP_ANGLES_DEG) {
    const o = document.createElement('option');
    o.value = String(deg);
    o.textContent = `${deg}°`;
    snap.appendChild(o);
  }
  snap.addEventListener('change', () => session.setSnapAngle(Number(snap.value)));
  snapLabel.appendChild(snap);
  element.appendChild(snapLabel);
  sep();
  const exportBtn = button('Export', 'icon-export.svg', () => doExport());
  button('Save design', null, () => {
    const log = session.getLog();
    download(oplogFileName(log), oplogJson(log), 'application/json');
  });
  const show = (title: string, lines: string[], cls: string) => {
    panel.replaceChildren();
    const h = document.createElement('h2');
    h.textContent = title;
    const ul = document.createElement('ul');
    for (const l of lines) {
      const li = document.createElement('li');
      li.textContent = l;
      ul.appendChild(li);
    }
    ul.className = cls;
    panel.append(h, ul);
    panel.hidden = false;
  };
  function doExport(): void {
    try {
      const r = runExport(session.getDesign(), session.getSheet(), session.getPreset());
      if (!r.ok) return show('Export failed', r.summary, 'pp-fail');
      download(`papel-picado-${session.getPreset().name}.svg`, r.svg, 'image/svg+xml');
      show('Validation report', r.summary, r.report.passing ? 'pp-pass' : 'pp-fail');
    } catch (err) {
      show('Export failed', [String(err instanceof Error ? err.message : err)], 'pp-fail');
    }
  }
  function showMessage(m: string | null): void {
    message.textContent = m ?? '';
    message.hidden = !m;
  }
  function refresh(): void {
    const cur = session.getTool();
    for (const [t, b] of tools) b.setAttribute('aria-pressed', String(t === cur));
    undo.disabled = !session.canUndo();
    redo.disabled = !session.canRedo();
    const sw = session.getSwatch().toLowerCase();
    for (const [c, b] of swatchButtons) b.setAttribute('aria-pressed', String(c === sw));
    snap.value = String(session.getSnapAngle());
    exportBtn.disabled = false;
  }
  refresh();
  return { element, panel, message, refresh, showMessage };
}
