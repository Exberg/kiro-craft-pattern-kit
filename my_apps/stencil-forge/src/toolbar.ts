import type { PaperSize } from '@paper-cut-kit/core';
import type { CutSession } from './session';
import type { Tool } from './input';
import { buildPattern, oplogFileName, oplogJson } from './export-pipeline';
import type { LoadedAssets } from './assets';

export interface ViewSettings {
  ribCount: number;
  backWall: boolean;
  /** Colour given to the next candle placed in a carved area. */
  lightColor: string;
  paper: PaperSize;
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
    ['blade', button('Knife', 'precision_knife.png', () => session.setTool('blade'), 'Cut a line all the way through')],
    ['gouge', button('Gouge', 'scoop.png', () => session.setTool('gouge'), 'Draw a loop to scoop that shape out')],
    ['scrape', button('Scrape', 'icon-scrape.svg', () => session.setTool('scrape'), 'Shave off the skin so the flesh glows. Nothing falls out.')],
    ['light', button('Candle', 'candle.png', () => session.setTool('light'), 'Click a hole or scraped spot to light it')],
    ['none', button('Rotate', 'icon-rotate.svg', () => session.setTool('none'), 'Drag to turn the pumpkin')],
  ];

  const swatchBox = document.createElement('span');
  swatchBox.className = 'sf-swatches';
  swatchBox.setAttribute('role', 'group');
  swatchBox.setAttribute('aria-label', 'Candle colour');
  const pickColor = (hex: string) => {
    settings.lightColor = hex;
    session.setTool('light');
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

  sep();
  const undo = button('Undo', 'icon-undo.svg', () => session.undo(), 'Undo (Ctrl+Z)');
  const redo = button('Redo', 'icon-redo.svg', () => session.redo(), 'Redo (Ctrl+Shift+Z)');

  sep();
  const textForm = document.createElement('form');
  textForm.className = 'sf-text';
  const textInput = document.createElement('input');
  textInput.type = 'text';
  textInput.maxLength = 16;
  textInput.placeholder = 'Type a name';
  textInput.setAttribute('aria-label', 'Text to carve');
  const cutText = document.createElement('button');
  cutText.type = 'submit';
  cutText.textContent = 'Cut it';
  cutText.title = 'Cut the letters through. Middles of O, A, B fall out.';
  const scrapeText = document.createElement('button');
  scrapeText.type = 'button';
  scrapeText.textContent = 'Scrape it';
  scrapeText.title = 'Scrape the letters. Every letter keeps its middle.';
  const runText = (how: 'blade' | 'scrape') => hooks.onText(how, session.carveText(textInput.value, how));
  textForm.addEventListener('submit', (e) => {
    e.preventDefault();
    runText('blade');
  });
  scrapeText.addEventListener('click', () => runText('scrape'));
  textForm.append(textInput, cutText, scrapeText);
  element.appendChild(textForm);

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
  const printBtn = button('Print pattern', 'icon-export.svg', () => void doPrint(), 'Download a life-size pattern to tape on your pumpkin');
  button('Save design', null, () => {
    const log = session.getLog();
    download(oplogFileName(log), oplogJson(log), 'application/json');
  });

  async function doPrint(): Promise<void> {
    printBtn.disabled = true;
    try {
      const r = await buildPattern(session.getDesign(), session.getEtched(), session.getSheet(), settings.paper);
      const base = `pumpkin-pattern-${settings.paper}`;
      download(`${base}.pdf`, r.pdf as BlobPart, 'application/pdf');
      download(`${base}.svg`, r.svg, 'image/svg+xml');
      hooks.onPrinted(r.pages);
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
    undo.disabled = !session.canUndo();
    redo.disabled = !session.canRedo();
    pressure.setAttribute('aria-pressed', String(session.getPressureWidth()));
    backWall.setAttribute('aria-pressed', String(settings.backWall));
  }

  refresh();
  return { element, refresh };
}
