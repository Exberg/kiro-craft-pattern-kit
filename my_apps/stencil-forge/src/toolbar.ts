import type { PaperSize } from '@paper-cut-kit/core';
import type { CutSession } from './session';
import type { Tool } from './input';
import { buildPatternPdf, buildPatternSvg, oplogFileName } from './export-pipeline';
import { readPumpkinDesign, serializePumpkinDesign, type PumpkinDesign } from './design';
import type { LoadedAssets } from './assets';
import sampleDesign from '../designs/sample.oplog.json?raw';

export interface ViewSettings {
  ribCount: number;
  backWall: boolean;
  /** Colour given to the next candle placed in a carved area. */
  lightColor: string;
  paper: PaperSize;
  night?: boolean;
}

/** Candle colour choices shown as swatches. */
export const LIGHT_COLORS: ReadonlyArray<readonly [name: string, hex: string]> = [
  ['Amber', '#ff9a2e'],
  ['Yellow', '#ffe14d'],
  ['Red', '#ff3b2f'],
  ['Green', '#4cff6a'],
  ['Blue', '#3d8bff'],
  ['Purple', '#b04dff'],
  ['White', '#fff4e0'],
];

export interface ToolbarHooks {
  onClearLights(): void;
  /** After `carveText` is tried; `ok` is false when nothing could be drawn. */
  onText(how: 'blade' | 'scrape', ok: boolean): void;
  onPrinted(pages: number): void;
  onPrintFailed(error: string): void;
  onDesignMessage(message: string): void;
  getDesign(): PumpkinDesign;
  onDesignOpened(design: PumpkinDesign): void;
  onShare(): void;
  onNightChange?(enabled: boolean): void;
  onToolSelected?(): void;
  history?: {
    undo(): boolean;
    redo(): boolean;
    canUndo(): boolean;
    canRedo(): boolean;
    entries(): string[];
  };
}

export interface Toolbar {
  element: HTMLElement;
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
  hooks: ToolbarHooks,
): Toolbar {
  const element = document.createElement('div');
  element.className = 'sf-toolbar';
  element.setAttribute('role', 'toolbar');
  element.setAttribute('aria-label', 'Carving tools');

  const button = (label: string, iconName: string | null, onClick: () => void, title?: string) => {
    const b = document.createElement('button');
    b.type = 'button';
    if (iconName) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = (assets.get(iconName) as HTMLImageElement).src;
      b.appendChild(img);
    }
    b.appendChild(document.createTextNode(label));
    if (title) b.title = title;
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
    ['blade', button('Knife', 'precision_knife.png', () => chooseTool('blade'), 'Cut a line all the way through')],
    ['gouge', button('Gouge', 'scoop.png', () => chooseTool('gouge'), 'Draw a loop to scoop that shape out')],
    ['scrape', button('Scrape', 'icon-scrape.svg', () => chooseTool('scrape'), 'Shave off the skin so the flesh glows. Nothing falls out.')],
    ['light', button('Candle', 'candle.png', () => chooseTool('light'), 'Click a hole or scraped spot to light it')],
    ['none', button('Rotate', 'icon-rotate.svg', () => chooseTool('none'), 'Drag to turn the pumpkin')],
  ];
  function chooseTool(tool: Tool) {
    hooks.onToolSelected?.();
    session.setTool(tool);
  }

  const swatchBox = document.createElement('span');
  swatchBox.className = 'sf-swatches';
  swatchBox.setAttribute('role', 'group');
  swatchBox.setAttribute('aria-label', 'Candle colour');
  const pickColor = (hex: string) => {
    settings.lightColor = hex;
    chooseTool('light');
    refresh();
  };
  const swatches: Array<[string, HTMLButtonElement]> = LIGHT_COLORS.map(([name, hex]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sf-swatch';
    b.title = name;
    b.setAttribute('aria-label', `${name} candle`);
    b.style.background = hex;
    b.addEventListener('click', () => pickColor(hex));
    swatchBox.appendChild(b);
    return [hex, b];
  });
  const custom = document.createElement('input');
  custom.type = 'color';
  custom.className = 'sf-swatch-custom';
  custom.title = 'Custom colour';
  custom.setAttribute('aria-label', 'Custom candle colour');
  custom.value = settings.lightColor;
  custom.addEventListener('input', () => pickColor(custom.value));
  swatchBox.appendChild(custom);
  element.appendChild(swatchBox);
  button('Clear candles', null, () => hooks.onClearLights());
  const night = button('Night view', null, () => {
    settings.night = !settings.night;
    hooks.onNightChange?.(settings.night);
    refresh();
  });

  sep();
  const history = hooks.history ?? session;
  const undo = button('Undo', 'icon-undo.svg', () => history.undo(), 'Undo (Ctrl+Z)');
  const redo = button('Redo', 'icon-redo.svg', () => history.redo(), 'Redo (Ctrl+Shift+Z)');
  const timeline = document.createElement('details');
  timeline.className = 'sf-history';
  timeline.setAttribute('aria-label', 'History');
  timeline.innerHTML = '<summary>History</summary><ol></ol>';
  element.append(timeline);

  sep();
  const textForm = document.createElement('form');
  textForm.className = 'sf-text';
  const textInput = document.createElement('input');
  textInput.type = 'text';
  textInput.maxLength = 16;
  textInput.placeholder = 'Type a name';
  textInput.setAttribute('aria-label', 'Text to carve');
  const cutText = document.createElement('button');
  cutText.type = 'button';
  cutText.textContent = 'Cut text';
  cutText.title = 'Cut the letters through. Middles of O, A, B fall out.';
  const scrapeText = document.createElement('button');
  scrapeText.type = 'submit';
  scrapeText.textContent = 'Scrape text';
  scrapeText.title = 'Scrape the letters. Every letter keeps its middle.';
  const runText = (how: 'blade' | 'scrape') => hooks.onText(how, session.carveText(textInput.value, how));
  textForm.addEventListener('submit', (e) => {
    e.preventDefault();
    runText('scrape');
  });
  cutText.addEventListener('click', () => runText('blade'));
  textForm.append(textInput, scrapeText, cutText);
  element.appendChild(textForm);

  sep();
  const pressure = button('Pressure width', null, () => session.setPressureWidth(!session.getPressureWidth()));
  const width = document.createElement('label');
  width.setAttribute('aria-label', 'Tool width');
  width.innerHTML = 'Tool width <select><option value=".6">Fine</option><option value="1" selected>Medium</option><option value="1.8">Wide</option></select>';
  const widthSelect = width.querySelector('select')!;
  widthSelect.addEventListener('change', () => session.setWidthScale(Number(widthSelect.value)));
  element.append(width);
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
  const paperLabel = document.createElement('label');
  paperLabel.textContent = 'Paper ';
  const paper = document.createElement('select');
  for (const [value, name] of [['letter', 'Letter'], ['a4', 'A4']] as const) {
    const o = document.createElement('option');
    o.value = value;
    o.textContent = name;
    paper.appendChild(o);
  }
  paper.value = settings.paper;
  paper.addEventListener('change', () => {
    settings.paper = paper.value as PaperSize;
  });
  paperLabel.appendChild(paper);
  element.appendChild(paperLabel);
  const printBtn = button('Print PDF', 'icon-export.svg', () => void doPrint(), 'Download a life-size tiled pattern');
  button('Export SVG', null, () => {
    try {
      download('pumpkin-pattern.svg', buildPatternSvg(session.getDesign(), session.getEtched(), session.getSheet()), 'image/svg+xml');
      hooks.onDesignMessage('Full-size SVG downloaded.');
    } catch (err) {
      hooks.onPrintFailed(String(err instanceof Error ? err.message : err));
    }
  });
  button('Save design', null, () => {
    const design = hooks.getDesign();
    download(oplogFileName(design.log), serializePumpkinDesign(design), 'application/json');
  });
  button('Share design', null, hooks.onShare);
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.hidden = true;
  element.append(file);
  button('Open design', null, () => file.click());
  button('Try sample', null, () => openDesign(sampleDesign, 'Jack-o’-lantern opened. Pick a candle colour and click inside an eye or the mouth.'));
  file.addEventListener('change', async () => {
    const selected = file.files?.[0];
    file.value = '';
    if (!selected) return;
    try {
      openDesign(await selected.text(), 'Design opened.');
    } catch {
      hooks.onDesignMessage('Could not read the selected file.');
    }
  });
  function openDesign(json: string, message: string): void {
    try {
      const design = readPumpkinDesign(JSON.parse(json));
      if (session.getLog().ops.length && !window.confirm('Replace the current design? Save it first if you want to keep it.')) return;
      hooks.onDesignOpened(design);
      hooks.onDesignMessage(message);
    } catch (error) {
      hooks.onDesignMessage(String(error instanceof Error ? error.message : error));
    }
  }

  async function doPrint(): Promise<void> {
    printBtn.disabled = true;
    try {
      const paperSize = settings.paper;
      const { pdf, tilePages } = await buildPatternPdf(session.getDesign(), session.getEtched(), session.getSheet(), paperSize);
      download(`pumpkin-pattern-${paperSize}.pdf`, pdf as BlobPart, 'application/pdf');
      hooks.onPrinted(tilePages);
    } catch (err) {
      hooks.onPrintFailed(String(err instanceof Error ? err.message : err));
    } finally {
      printBtn.disabled = false;
    }
  }

  function refresh(): void {
    const cur = session.getTool();
    for (const [t, b] of tools) b.setAttribute('aria-pressed', String(t === cur));
    for (const [hex, b] of swatches) b.setAttribute('aria-pressed', String(hex === settings.lightColor));
    undo.disabled = !history.canUndo();
    redo.disabled = !history.canRedo();
    const recent = hooks.history?.entries() ?? [];
    timeline.querySelector('ol')!.replaceChildren(...(recent.length ? recent : ['No edits yet']).map((label) => {
      const line = document.createElement('li');
      line.textContent = label;
      return line;
    }));
    pressure.setAttribute('aria-pressed', String(session.getPressureWidth()));
    backWall.setAttribute('aria-pressed', String(settings.backWall));
    night.setAttribute('aria-pressed', String(!!settings.night));
  }

  refresh();
  return { element, refresh };
}
