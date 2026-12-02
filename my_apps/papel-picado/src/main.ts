import { createRenderer } from './render/renderer';
import { createGestures } from './gestures';
import { attachInput } from './input';
import { createSession } from './session';
import { MANIFEST, loadAssets } from './assets';
import { createToolbar } from './toolbar';
import type { Toolbar } from './toolbar';
import './theme.css';
async function init(app: HTMLElement): Promise<void> {
  const assets = await loadAssets(MANIFEST);
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100vw;height:100vh';
  canvas.width = Math.round(window.innerWidth * devicePixelRatio);
  canvas.height = Math.round(window.innerHeight * devicePixelRatio);
  app.appendChild(canvas);
  const renderer = createRenderer(canvas);
  if (!renderer) return;
  let viewRot = 0;
  let bar: Toolbar | null = null;
  const session = createSession({
    requestFrame: (cb) => requestAnimationFrame(() => cb()),
    cancelFrame: (h) => cancelAnimationFrame(h),
    now: () => performance.now(),
    onScene: (scene) => renderer.setScene(scene),
    getViewport: () => ({ width: canvas.clientWidth, height: canvas.clientHeight }),
    getViewRot: () => viewRot,
    onMessage: (m) => bar?.showMessage(m),
    onChange: () => bar?.refresh(),
  });
  attachInput(canvas, session);
  const banner = document.createElement('div');
  banner.className = 'pp-banner';
  app.appendChild(banner);
  bar = createToolbar(session, assets);
  app.append(bar.element, bar.panel, bar.message);
  const handle = document.createElement('div');
  handle.title = 'Drag to rotate';
  handle.style.cssText =
    'position:fixed;right:16px;top:40px;z-index:3;width:32px;height:32px;border-radius:50%;background:#fff8;border:2px solid #333;cursor:grab;touch-action:none';
  app.appendChild(handle);
  canvas.style.touchAction = 'none';
  createGestures(canvas, {
    getViewRot: () => viewRot,
    setViewRot: (r) => {
      viewRot = r;
    },
    getSnapStep: () => session.getSnapStep(),
    handle,
  });
  const tick = (t: number) => {
    renderer.render({ viewRot, time: t / 1000 });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
const app = document.getElementById('app');
if (app) void init(app);
