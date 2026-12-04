import { createRenderer } from './render/renderer';
import { createGestures } from './gestures';
import { attachInput } from './input';
import { createSession } from './session';
import { MANIFEST, loadAssets } from './assets';
import { createToolbar } from './toolbar';
import type { Toolbar } from './toolbar';
import { showPaperIntro, startPaperLesson } from './lesson';
import { parse } from '@paper-cut-kit/core';
import { bindSharedDesign, shareDesign } from '../../tutorial/share';
import { showLevelMap } from '../../tutorial/guide';
import './theme.css';
import { createPaperPreview } from './preview';
import { addGarland, addStampTools } from './free-workshop';
async function init(app: HTMLElement): Promise<void> {
  const params = new URLSearchParams(location.search);
  if (params.has('course')) {
    showLevelMap(app, 'papel-picado', "Papel Picado Studio", ["Meet papel picado", "Cut out Gus", "Give Gus a face"]);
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
    showPaperIntro(app);
    return;
  }
  const assets = await loadAssets(MANIFEST);
  const canvas = document.createElement('canvas');
  const stage = document.createElement('div');
  stage.className = 'pp-stage';
  stage.appendChild(canvas);
  app.appendChild(stage);
  const renderer = createRenderer(canvas);
  if (!renderer) {
    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.textContent = 'The paper canvas needs WebGL2. Try a recent browser with graphics acceleration enabled.';
    app.replaceChildren(message);
    return;
  }
  let viewRot = 0;
  let bar: Toolbar | null = null;
  let updateLesson: (() => void) | undefined;
  const preview = createPaperPreview(stage);
  const session = createSession({
    requestFrame: (cb) => requestAnimationFrame(() => cb()),
    cancelFrame: (h) => cancelAnimationFrame(h),
    now: () => performance.now(),
    onScene: (scene) => {
      renderer.setScene(scene);
      preview.render(scene);
    },
    getViewport: () => ({ width: canvas.clientWidth, height: canvas.clientHeight }),
    getViewRot: () => viewRot,
    onMessage: (m) => bar?.showMessage(m),
    onChange: () => {
      bar?.refresh();
      updateLesson?.();
    },
  });
  attachInput(canvas, session);
  const banner = document.createElement('div');
  banner.className = 'pp-banner';
  app.appendChild(banner);
  const report = (message: string) => bar?.showMessage(message);
  bar = createToolbar(session, assets, () => void shareDesign({
    log: session.getLog(), color: session.getSwatch(), rotation: viewRot,
  }, report));
  app.insertBefore(bar.element, stage);
  const workspace = document.createElement('div');
  workspace.className = 'pp-workspace';
  app.insertBefore(workspace, stage);
  workspace.append(stage, preview.panel);
  stage.append(bar.message);
  if (lesson === '2' || lesson === '3') {
    updateLesson = startPaperLesson(app, bar.element, stage, session, lesson, () => viewRot);
  } else {
    updateLesson = addStampTools(bar.element, stage, session, () => viewRot);
    addGarland(bar.element, session);
    bindSharedDesign(({ log, color, rotation }) => {
      const parsed = parse(JSON.stringify(log));
      if (!parsed.ok) throw new Error(parsed.error);
      session.loadDesign(parsed.value);
      if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) session.setSwatch(color);
      if (typeof rotation === 'number' && Number.isFinite(rotation)) viewRot = rotation;
    }, report);
  }
  const handle = document.createElement('div');
  handle.title = 'Drag to rotate';
  handle.className = 'pp-rotate';
  stage.appendChild(handle);
  createGestures(canvas, {
    getViewRot: () => viewRot,
    setViewRot: (r) => {
      viewRot = r;
      updateLesson?.();
    },
    getSnapStep: () => session.getSnapStep(),
    handle,
  });
  const resize = () => {
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio));
    updateLesson?.();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  const tick = (t: number) => {
    renderer.render({ viewRot, time: t / 1000 });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
const app = document.getElementById('app');
if (app) void init(app);
