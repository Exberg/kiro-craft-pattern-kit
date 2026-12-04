import type { PapelSession, Tool } from './session';
import { SNAP_ANGLES_DEG } from './view';
import { cuttingSvg, oplogFileName, oplogJson } from './export-pipeline';
import type { LoadedAssets } from './assets';
import { parse } from '@paper-cut-kit/core';
import sampleDesign from '../designs/sample.oplog.json?raw';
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
export function createToolbar(session: PapelSession, assets: LoadedAssets, onShare: () => void): Toolbar {
  const element = document.createElement('div');
  element.className = 'pp-toolbar';
  element.setAttribute('role', 'toolbar');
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
  button('Share design', null, onShare);
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.hidden = true;
  element.append(file);
  button('Open design', null, () => file.click());
  button('Try sample', null, () => openDesign(sampleDesign, 'Symmetry sample opened. Click Unfold to reveal the whole pattern.'));
  file.addEventListener('change', async () => {
    const selected = file.files?.[0];
    file.value = '';
    if (!selected) return;
    try {
      openDesign(await selected.text(), 'Design opened.');
    } catch {
      showMessage('Could not read the selected file.');
    }
  });
  function openDesign(json: string, message: string): void {
    const parsed = parse(json);
    if (!parsed.ok) {
      showMessage(parsed.error);
      return;
    }
    if (session.getLog().ops.length && !window.confirm('Replace the current design? Save it first if you want to keep it.')) return;
    try {
      session.loadDesign(parsed.value);
      showMessage(message);
    } catch (error) {
      showMessage(String(error instanceof Error ? error.message : error));
    }
  }
  function doExport(): void {
    try {
      download(`papel-picado-${session.getPreset().name}.svg`, cuttingSvg(session.getDesign(), session.getSheet()), 'image/svg+xml');
      showMessage('Full-sheet cutting SVG downloaded. Print at 100% for actual size.');
    } catch (err) {
      showMessage(`Export failed: ${String(err instanceof Error ? err.message : err)}`);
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
  return { element, message, refresh, showMessage };
}
