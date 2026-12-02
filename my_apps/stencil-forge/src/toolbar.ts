/** Vanilla-DOM toolbar, view settings, and export panel for Stencil_Forge (Req 16.3, 16.6, 17.6, 22.8). */
import type { CutSession } from './session';
import type { Tool } from './input';
import { oplogFileName, oplogJson, runExport } from './export-pipeline';
import type { LoadedAssets } from './assets';
export interface ViewSettings {
  ribCount: number;
  backWall: boolean;
}
export interface Toolbar {
  element: HTMLElement;
  panel: HTMLElement;
  /** Refresh pressed/disabled state from the session. */
  refresh(): void;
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
export function createToolbar(
  session: CutSession,
  assets: LoadedAssets,
  settings: ViewSettings,
): Toolbar {
  const element = document.createElement('div');
  element.className = 'sf-toolbar';
  element.setAttribute('role', 'toolbar');
  const panel = document.createElement('div');
  panel.className = 'sf-panel';
  panel.hidden = true;
  panel.setAttribute('aria-live', 'polite');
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
    s.className = 'sf-sep';
    element.appendChild(s);
  };
  const tools: Array<[Tool, HTMLButtonElement]> = [
    ['gouge', button('Gouge', 'icon-gouge.svg', () => session.setTool('gouge'))],
    ['blade', button('Blade', 'icon-blade.svg', () => session.setTool('blade'))],
    ['none', button('Rotate', 'icon-rotate.svg', () => session.setTool('none'))],
  ];
  sep();
  const undo = button('Undo', 'icon-undo.svg', () => session.undo());
  const redo = button('Redo', 'icon-redo.svg', () => session.redo());
  sep();
  const pressure = button('Pressure width', null, () => session.setPressureWidth(!session.getPressureWidth()));
  const backWall = button('Back wall', null, () => {
    settings.backWall = !settings.backWall;
    refresh();
  });
  const ribLabel = document.createElement('label');
  ribLabel.textContent = 'Ribs ';
  const rib = document.createElement('input');
  rib.type = 'range';
  rib.min = '0';
  rib.max = '24';
  rib.step = '1';
  rib.value = String(settings.ribCount);
  const ribValue = document.createElement('span');
  rib.addEventListener('input', () => {
    settings.ribCount = Number(rib.value);
    ribValue.textContent = rib.value;
  });
  ribValue.textContent = rib.value;
  ribLabel.append(rib, ribValue);
  element.appendChild(ribLabel);
  sep();
  const exportBtn = button('Export', 'icon-export.svg', () => void doExport());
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
  async function doExport(): Promise<void> {
    exportBtn.disabled = true;
    try {
      const r = await runExport(session.getDesign(), session.getSheet(), session.getPreset());
      if (!r.ok) return show('Export failed', r.summary, 'sf-fail');
      const base = `stencil-forge-${session.getPreset().name}`;
      download(`${base}.svg`, r.svg, 'image/svg+xml');
      download(`${base}.pdf`, r.pdf as BlobPart, 'application/pdf');
      show('Validation report', r.summary, r.report.passing ? 'sf-pass' : 'sf-fail');
    } catch (err) {
      show('Export failed', [String(err instanceof Error ? err.message : err)], 'sf-fail');
    } finally {
      exportBtn.disabled = false;
    }
  }
  function refresh(): void {
    const cur = session.getTool();
    for (const [t, b] of tools) b.setAttribute('aria-pressed', String(t === cur));
    undo.disabled = !session.canUndo();
    redo.disabled = !session.canRedo();
    pressure.setAttribute('aria-pressed', String(session.getPressureWidth()));
    backWall.setAttribute('aria-pressed', String(settings.backWall));
  }
  refresh();
  return { element, panel, refresh };
}
