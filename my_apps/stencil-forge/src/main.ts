import { createRenderer } from './render/renderer';
import { applyDrag } from './rotation';
import { createInput } from './input';

import { PUMPKIN_SHEET, rasterizeMask } from './mask';
import { RAD60 } from './projection';
import type { Design } from '@paper-cut-kit/core';
import { createGhost } from './ghost';
import { createSession } from './session';
import { MANIFEST, loadAssets } from './assets';
import { createToolbar, type ViewSettings } from './toolbar';
import { buildCursors } from './cursors';
import { carvedRegions, paintLights, placeLight, type Light } from './lights';
import './theme.css';

async function init(app: HTMLElement): Promise<void> {
  const assets = await loadAssets(MANIFEST);
  const imageOf = async (name: string): Promise<HTMLImageElement> => {
    const img = assets.get(name) as HTMLImageElement;
    if (!img.complete) await img.decode().catch(() => undefined);
    return img;
  };
  const settings: ViewSettings = { ribCount: 10, backWall: true, lightColor: '#ff9a2e', paper: 'letter' };
  const stage = document.createElement('div');
  stage.className = 'sf-stage';
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 800;
  stage.appendChild(canvas);
  app.appendChild(stage);
  const ghost = createGhost();
  app.appendChild(ghost.element);

  const renderer = createRenderer(canvas);
  if (renderer) {
    renderer.setSkin(await imageOf('pumpkin-skin.png'));
    let bar: ReturnType<typeof createToolbar> | null = null;
    const cursors = buildCursors(assets);
    let lights: Light[] = [];
    const showMessage = (text: string | null) => {
      if (text) ghost.say(text);
    };
    let etched: Design = [];
    const syncLights = (design: Design) => {
      const tex = paintLights(design, PUMPKIN_SHEET, lights, etched);
      if (tex) renderer.setLight(tex);
    };
    const PLOPS = ['Plop!', 'Thunk.', 'Splat.', 'Bye-bye, chunk.', 'Into the pumpkin it goes.'];
    let plops = 0;
    const session = createSession({
      requestFrame: (cb) => requestAnimationFrame(cb),
      cancelFrame: (h) => cancelAnimationFrame(h),
      onMask: (design, nextEtched) => {
        etched = nextEtched;
        const mask = rasterizeMask(design, PUMPKIN_SHEET, nextEtched);
        if (mask) renderer.setMask(mask);
        if (lights.length > 0) syncLights(design);
      },
      onFallout: (pieces) => {
        const n = pieces.length;
        const what = n === 1 ? 'That piece fell out.' : `${n} pieces fell out.`;
        const quip = PLOPS[plops++ % PLOPS.length];
        const tip =
          plops === 1
            ? ' Meant to keep it? Undo, then scrape the outline instead of cutting it.'
            : '';
        ghost.say(`${quip} ${what}${tip}`, [{ label: 'Undo', run: () => session.undo() }]);
      },
      // Sheet mm per CSS px at the pumpkin's centre: the sheet spans 2·RAD60 of longitude,
      // and longitude changes by 2 / width radians per px there.
      getMmPerPx: () => PUMPKIN_SHEET.w / (RAD60 * canvas.getBoundingClientRect().width),
      onChange: () => {
        bar?.refresh();
        canvas.style.cursor = cursors[input.getTool()];
        const tool = input.getTool();
        if (tool === 'scrape') {
          ghost.tipOnce('scrape', 'The scraper shaves the skin but leaves the wall, so nothing falls out. Loop all you like. It glows softly once a candle is lit.');
        } else if (tool === 'light') {
          ghost.tipOnce('light', 'Click any hole or scraped patch to drop a candle in. Pick a colour first if you like.');
        }
        if (session.canUndo() && lights.length === 0) {
          ghost.tipOnce('dark', "It's dark in there. Grab the candle and click a carved spot to light it up.", [
            { label: 'Pick the candle', run: () => session.setTool('light') },
          ]);
        }
      },
      onMessage: showMessage,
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
    bar = createToolbar(session, assets, settings, {
      onClearLights: () => {
        lights = [];
        syncLights(session.getDesign());
      },
      onText: (how, ok) => {
        if (!ok) ghost.say('Type a name or word first. Letters, numbers, and ! ? - . work.');
        else if (how === 'scrape') ghost.say('Scraped letters keep their middles. Light a candle to see them glow.');
      },
      onPrinted: (pages) =>
        ghost.say(
          `Your pattern is downloading: an instruction page plus ${pages} pattern page${pages === 1 ? '' : 's'}. ` +
            'Black means cut through, gray stripes mean scrape. Print at 100%, and mind your fingers.',
        ),
      onPrintFailed: (error) => ghost.say(`The printer gremlins got it: ${error}. Try again?`),
    });
    canvas.style.cursor = cursors[input.getTool()];
    app.insertBefore(bar.element, stage);
    ghost.say('Boo! I\'m Gus. Use the knife or gouge to cut through, or the scraper to shave the skin so it glows. Or type a name to start.', [
      { label: 'Pick the knife', run: () => session.setTool('blade') },
    ]);
    window.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
      if (e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      if (e.shiftKey) session.redo();
      else session.undo();
    });
    // Rotate and Candle tools both drag to rotate; with the Candle tool a click (no drag)
    // places a candle in the carved area under the pointer.
    const CLICK_SLOP_PX = 4;
    let dragX: number | null = null;
    let downAt: { x: number; y: number } | null = null;
    const placeCandle = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const nx = (px / rect.width) * 2 - 1;
      const ny = (py / rect.height) * 2 - 1;
      if (nx * nx + ny * ny > 1) return;
      const at = input.mapToSheet(px, py);
      const design = session.getDesign();
      const next = placeLight(lights, carvedRegions(design, PUMPKIN_SHEET, etched), at, settings.lightColor);
      if (next === lights) {
        ghost.say("Candles can't float on the skin. Click inside a hole or a scraped patch.");
        return;
      }
      lights = next;
      syncLights(design);
    };
    canvas.addEventListener('pointerdown', (e) => {
      const tool = input.getTool();
      if (tool !== 'none' && tool !== 'light') return;
      dragX = e.clientX;
      downAt = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (dragX === null) return;
      viewRot = applyDrag(viewRot, e.clientX - dragX, canvas.getBoundingClientRect().width);
      dragX = e.clientX;
    });
    const endDrag = () => {
      dragX = null;
      downAt = null;
    };
    canvas.addEventListener('pointerup', (e) => {
      if (downAt && input.getTool() === 'light' && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) <= CLICK_SLOP_PX) {
        placeCandle(e);
      }
      endDrag();
    });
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
  } else {
    ghost.say("I can't draw the pumpkin here: this browser has no WebGL2. Try a recent Chrome, Firefox, Edge, or Safari.");
  }
}

const appEl = document.getElementById('app');
if (appEl) void init(appEl);
