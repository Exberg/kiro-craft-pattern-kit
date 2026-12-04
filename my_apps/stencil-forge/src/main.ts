import { createRenderer } from './render/renderer';
import { applyDrag, wrapAngle } from './rotation';
import { createInput } from './input';

import { PUMPKIN_SURFACE, rasterizeMask } from './mask';
import { surfaceToWrap } from './projection';
import type { Design, Pt } from '@paper-cut-kit/core';
import { bindSharedDesign, shareDesign } from '../../tutorial/share';
import { createGhost } from './ghost';
import { createSession } from './session';
import { MANIFEST, loadAssets } from './assets';
import { createToolbar, type ViewSettings } from './toolbar';
import { buildCursors } from './cursors';
import { carvedRegions, LIGHT_PX_PER_MM, paintLights, placeLight, type Light } from './lights';
import { showPumpkinIntro, startPumpkinLesson } from './lesson';
import { addSketchTools, addViewControls } from './view-tools';
import { createStudioHistory } from './studio-history';
import { readPumpkinDesign, type PumpkinDesign } from './design';
import { showLevelMap } from '../../tutorial/guide';
import './theme.css';

async function init(app: HTMLElement): Promise<void> {
  const params = new URLSearchParams(location.search);
  if (params.has('course')) {
    showLevelMap(app, 'stencil-forge', "Pumpkin Carving Simulator", ["Meet the jack-o’-lantern", "Carve Gus’s silhouette", "Light Gus’s smile"]);
    return;
  }
  const lesson = params.get('lesson');
  if (!lesson) {
    const map = document.createElement('a');
    map.className = 'craft-level-map-link';
    map.href = '?course';
    map.textContent = 'Level map';
    app.append(map);
  }
  if (lesson === '1') {
    showPumpkinIntro(app);
    return;
  }
  const guided = lesson === '2' || lesson === '3';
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
    let tutorial: ReturnType<typeof startPumpkinLesson> | undefined;
    let updateView: ((angle: number) => void) | undefined;
    let sketch: ReturnType<typeof addSketchTools> | undefined;
    const cursors = buildCursors(assets);
    let lights: Light[] = [];
    const history = createStudioHistory(() => bar?.refresh());
    const recordCut = (label: string) => history.record({ label, undo: () => session.undo(), redo: () => session.redo() });
    const setLights = (updated: Light[]) => {
      lights = updated;
      syncLights(session.getDesign());
      tutorial?.update();
      return true;
    };
    const recordLights = (label: string, updated: Light[]) => {
      const before = lights;
      setLights(updated);
      history.record({ label, undo: () => setLights(before), redo: () => setLights(updated) });
    };
    const lightAt = (at: Pt) => {
      const design = session.getDesign();
      const next = placeLight(lights, carvedRegions(design, PUMPKIN_SURFACE, session.getEtched()), at, settings.lightColor, PUMPKIN_SURFACE.w);
      if (next === lights) return false;
      recordLights(next.length > lights.length ? 'Placed candle' : 'Changed candle colour', next);
      if (guided) ghost.dismissTip();
      return true;
    };
    const showMessage = (text: string | null) => {
      if (text) ghost.say(text);
    };
    let etched: Design = [];
    const syncLights = (design: Design) => {
      const tex = paintLights(design, PUMPKIN_SURFACE, lights, etched, LIGHT_PX_PER_MM, true);
      if (tex) renderer.setLight(tex);
    };
    const PLOPS = ['Plop!', 'Thunk.', 'Splat.', 'Bye-bye, chunk.', 'Into the pumpkin it goes.'];
    let plops = 0;
    const session = createSession({
      wrapSheet: PUMPKIN_SURFACE,
      getTextCenterX: () => surfaceToWrap(viewRot, 0, PUMPKIN_SURFACE).x,
      requestFrame: (cb) => requestAnimationFrame(cb),
      cancelFrame: (h) => cancelAnimationFrame(h),
      onMask: (design, nextEtched) => {
        etched = nextEtched;
        const mask = rasterizeMask(design, PUMPKIN_SURFACE, nextEtched, 2);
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
        ghost.say(`${quip} ${what}${tip}`, [{ label: 'Undo', run: () => history.undo() }]);
      },
      onCommit: recordCut,
      onLoad: (hasEdits) => {
        history.reset();
        if (hasEdits) recordCut('Opened design');
      },
      getMmPerPx: () => PUMPKIN_SURFACE.w / (Math.PI * canvas.getBoundingClientRect().width),
      onChange: () => {
        bar?.refresh();
        canvas.style.cursor = cursors[input.getTool()];
        tutorial?.update();
        if (guided) return;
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
      getSheet: () => PUMPKIN_SURFACE,
      wrapSurface: true,
      ...session.handlers,
    });
    session.attachInput(input);
    const getDesign = (): PumpkinDesign => ({ log: session.getLog(), lights, rotation: viewRot, night: !!settings.night });
    const openDesign = (design: PumpkinDesign) => {
      session.loadDesign(design.log);
      lights = design.lights;
      viewRot = wrapAngle(design.rotation);
      settings.night = design.night;
      document.body.classList.toggle('sf-night', settings.night);
      sketch?.reset();
      syncLights(session.getDesign());
      bar?.refresh();
    };
    bar = createToolbar(session, assets, settings, {
      history,
      onToolSelected: () => sketch?.stop(),
      onClearLights: () => {
        if (lights.length) recordLights('Cleared candles', []);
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
      onDesignMessage: (message) => ghost.say(message),
      onNightChange: (enabled) => document.body.classList.toggle('sf-night', enabled),
      getDesign,
      onShare: () => void shareDesign(getDesign(), showMessage),
      onDesignOpened: openDesign,
    });
    canvas.style.cursor = cursors[input.getTool()];
    app.insertBefore(bar.element, stage);
    if (guided) {
      tutorial = startPumpkinLesson(app, bar.element, stage, session, input, lesson, () => lights, () => viewRot, lightAt);
    } else {
      updateView = addViewControls(app, stage, (angle) => {
        sketch?.stop();
        viewRot = wrapAngle(angle);
      });
      sketch = addSketchTools(app, stage, input, () => viewRot, () => session.setTool('none'), history);
      ghost.say('Boo! I\'m Gus. Use the knife or gouge to cut through, or the scraper to shave the skin so it glows. Or type a name to start.', [
        { label: 'Pick the knife', run: () => session.setTool('blade') },
      ]);
      bindSharedDesign((snapshot) => openDesign(readPumpkinDesign(snapshot)), showMessage);
    }
    window.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
      if (e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      if (e.shiftKey) history.redo();
      else history.undo();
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
      if (!lightAt(input.mapToSheet(px, py))) {
        ghost.say("Candles can't float on the skin. Click inside a hole or a scraped patch.");
      }
    };
    canvas.addEventListener('pointerdown', (e) => {
      const tool = input.getTool();
      if (tool !== 'none' && tool !== 'light') return;
      dragX = e.clientX;
      downAt = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (dragX === null || tutorial?.isActive()) return;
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
      tutorial?.update();
    });
    canvas.addEventListener('pointercancel', endDrag);

    const tip = document.createElement('span');
    tip.className = 'sf-tip-preview';
    tip.hidden = true;
    stage.append(tip);
    function showTip(event: PointerEvent) {
      const rect = canvas.getBoundingClientRect();
      const tool = input.getTool();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      tip.hidden = (tool !== 'blade' && tool !== 'scrape') || Math.hypot(x / rect.width - .5, y / rect.height - .5) > .5;
      if (tip.hidden) return;
      const diameter = Math.max(4, session.getWidthMm() * rect.width * Math.PI / PUMPKIN_SURFACE.w);
      tip.style.cssText = `left:${x}px;top:${y}px;width:${diameter}px;height:${diameter}px`;
    }
    canvas.addEventListener('pointermove', showTip);
    canvas.addEventListener('pointerdown', showTip);
    canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
    canvas.addEventListener('pointerup', () => { tip.hidden = true; });

    const frame = (now: number) => {
      updateView?.(viewRot);
      sketch?.render();
      renderer.render({
        time: (now - start) / 1000,
        viewRot,
        ribCount: settings.ribCount,
        wallThick: 0.012,
        backWall: settings.backWall,
        night: settings.night,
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
