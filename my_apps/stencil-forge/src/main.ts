import { createRenderer } from './render/renderer';
import { applyDrag } from './rotation';
import { createInput } from './input';

import { PUMPKIN_SHEET, rasterizeMask } from './mask';
import { createSession } from './session';
import { MANIFEST, loadAssets } from './assets';
import { createToolbar, type ViewSettings } from './toolbar';
import './theme.css';

async function init(app: HTMLElement): Promise<void> {
  const assets = await loadAssets(MANIFEST);
  const imageOf = async (name: string): Promise<HTMLImageElement> => {
    const img = assets.get(name) as HTMLImageElement;
    if (!img.complete) await img.decode().catch(() => undefined);
    return img;
  };
  const settings: ViewSettings = { ribCount: 10, backWall: true };
  const stage = document.createElement('div');
  stage.className = 'sf-stage';
  const glow = document.createElement('div');
  glow.className = 'sf-glow';
  glow.style.backgroundImage = `url("${(assets.get('candle-glow.png') as HTMLImageElement).src}")`;
  stage.appendChild(glow);
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 800;
  stage.appendChild(canvas);
  app.appendChild(stage);

  const renderer = createRenderer(canvas);
  if (renderer) {
    renderer.setSkin(await imageOf('pumpkin-skin.png'));
    let bar: ReturnType<typeof createToolbar> | null = null;
    const session = createSession({
      requestFrame: (cb) => requestAnimationFrame(cb),
      cancelFrame: (h) => cancelAnimationFrame(h),
      onMask: (design, layers) => {
        const mask = rasterizeMask(design, PUMPKIN_SHEET, layers);
        if (mask) renderer.setMask(mask);
      },
      // Sheet mm per CSS px at the pumpkin's centre: the sheet wraps 2π of longitude.
      getMmPerPx: () => PUMPKIN_SHEET.w / (Math.PI * canvas.getBoundingClientRect().width),
      onChange: () => bar?.refresh(),
      onMessage: (m) => {
        canvas.title = m ?? '';
        if (m) console.info(m);
      },
    });
    const start = performance.now();
    let viewRot = 0;
    // Drags rotate only while no carving tool is selected (tool 'none');
    const input = createInput(canvas, {
      getViewRot: () => viewRot,
      getSheet: () => PUMPKIN_SHEET,
      ...session.handlers,
    });
    session.attachInput(input);
    bar = createToolbar(session, assets, settings);
    app.insertBefore(bar.element, stage);
    app.appendChild(bar.panel);
    let dragX: number | null = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (input.getTool() !== 'none') return;
      dragX = e.clientX;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (dragX === null) return;
      viewRot = applyDrag(viewRot, e.clientX - dragX, canvas.getBoundingClientRect().width);
      dragX = e.clientX;
    });
    const endDrag = () => {
      dragX = null;
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    const frame = (now: number) => {
      renderer.render({
        time: (now - start) / 1000,
        viewRot,
        ribCount: settings.ribCount,
        wallThick: 0.012,
        backWall: settings.backWall,
      });
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}

const appEl = document.getElementById('app');
if (appEl) void init(appEl);
