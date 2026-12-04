/** Boot: load assets and Progress, hold the GameState, and route to the screen the state names. */
import './ui.css';
import { loadAssets } from './assets';
import { createAudio, soundBytes } from './audio';
import { initialState, reduce } from './game/machine';
import type { GameEvent, GameState, Screen } from './game/machine';
import { parseProgress } from './game/progress';
import { syncGhostCompletion } from './leaderboard/ghost-progress';
import type { Progress } from './game/progress';
import { createDrawScreen } from './screens/draw';
import { createFoldIntroScreen } from './screens/fold-intro';
import { findOrder } from './stages';
import { createMapScreen } from './screens/map';
import { createLeaderboardScreen } from './screens/leaderboard';
import { createNightClearedScreen } from './screens/night-cleared';
import { createOrderScreen, customerSkin } from './screens/order';
import type { OrderScreenInstance } from './screens/order';
import { createResultScreen } from './screens/result';
import { createTimeoutScreen } from './screens/timeout';
import { createTitleScreen } from './screens/title';
import { createWallScreen } from './screens/wall';
import { playJumpscare } from './screens/jumpscare';
import type { ScreenContext, ScreenInstance } from './screens/context';

export const STORAGE_KEY = 'paper-ghost-shop:progress';

function loadProgress(): Progress {
  try {
    return parseProgress(localStorage.getItem(STORAGE_KEY));
  } catch {
    return parseProgress(null);
  }
}

function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // Private mode or full quota: keep playing with in-memory Progress.
  }
}

async function boot(app: HTMLElement): Promise<void> {
  const assets = await loadAssets();
  const audio = createAudio(soundBytes(assets));

  let state: GameState = initialState(loadProgress());
  let mounted: ScreenInstance | null = null;
  let mountedScreen: Screen | null = null;
  /** True while a jumpscare plays; events are ignored. */
  let locked = false;

  const mountEl = (inst: ScreenInstance): void => {
    mounted = inst;
    app.replaceChildren(inst.el);
  };

  const makeCtx = (): ScreenContext => ({ assets, audio, progress: state.progress, send });

  const build = (screen: Screen, ctx: ScreenContext): ScreenInstance => {
    switch (screen.name) {
      case 'title':
        return createTitleScreen(ctx);
      case 'draw':
        return createDrawScreen(ctx);
      case 'summon': {
        const el = document.createElement('div');
        el.className = 'screen summon-screen';
        el.style.background = '#fff';
        return { el, dispose: () => {} };
      }
      case 'map':
        return createMapScreen(ctx);
      case 'fold-intro':
        return createFoldIntroScreen(ctx, screen.order);
      case 'order':
        return createOrderScreen(ctx, screen.order, screen.tutorialStep);
      case 'result':
        return createResultScreen(ctx, screen.order, screen.score);
      case 'timeout':
        return createTimeoutScreen(ctx, screen.order);
      case 'night-cleared':
        return createNightClearedScreen(ctx, screen.night);
      case 'wall':
        return createWallScreen(ctx);
      case 'leaderboard':
        return createLeaderboardScreen(ctx);
    }
  };

  const render = (restartOrder = false): void => {
    const screen = state.screen;
    // Only the tutorial step changed: keep the Order screen, session, and candles.
    if (
      !restartOrder &&
      screen.name === 'order' &&
      mountedScreen?.name === 'order' &&
      mountedScreen.order === screen.order
    ) {
      (mounted as OrderScreenInstance).setTutorialStep(screen.tutorialStep);
      mountedScreen = screen;
      return;
    }
    mounted?.dispose();
    mountedScreen = screen;
    mountEl(build(screen, makeCtx()));
    if (screen.name === 'summon') {
      locked = true;
      void playJumpscare(app, { skin: null, fromRect: null, blackout: false, ctx: makeCtx() })
        .catch((e) => console.error(e))
        .then(() => {
          locked = false;
          send({ type: 'summon-done' });
        });
    }
  };

  /** Timeout scare: the Customer grows from the order card, then the timeout screen mounts. */
  const timeoutWithScare = (next: GameState): void => {
    const prev = state.screen;
    if (prev.name !== 'order') return;
    const { night, order } = findOrder(prev.order);
    const fromRect =
      mounted?.el.querySelector('.order-card')?.getBoundingClientRect() ?? null;
    const ctx = makeCtx();
    const skin = customerSkin(assets, night.skin, order.hueShiftDeg);
    locked = true;
    mounted?.dispose();
    mounted = null;
    mountedScreen = null;
    void playJumpscare(app, { skin, fromRect, blackout: true, ctx })
      .catch((e) => console.error(e))
      .then(() => {
        locked = false;
        state = next;
        render();
      });
  };

  function send(event: GameEvent): void {
    if (locked) return;
    const next = reduce(state, event);
    if (next === state) return;
    if (event.type === 'candles-out') {
      timeoutWithScare(next);
      return;
    }
    const progressChanged = next.progress !== state.progress;
    const orderServed = next.progress.served.length > state.progress.served.length;
    state = next;
    if (progressChanged) saveProgress(state.progress);
    if (orderServed) void syncGhostCompletion(state.progress).catch(() => {});
    render(event.type === 'restart-order');
  }

  render();
}

const app = document.getElementById('app');
if (app) {
  boot(app).catch((e) => {
    console.error(e);
    app.textContent = 'Paper Ghost Shop failed to start. Reload the page.';
  });
}
