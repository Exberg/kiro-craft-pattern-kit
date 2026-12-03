import type { FoldKind } from '@paper-cut-kit/core';
import { NIGHTS } from '../stages';
import type { NightId, OrderDef, OrderId } from '../stages';
import { firstOrderToPlay, unlockedNights } from './progress';
import type { Progress } from './progress';
import { TUTORIAL_STEPS } from './tutorial';

export type Screen =
  | { name: 'title' }
  | { name: 'draw' }
  | { name: 'summon' }
  | { name: 'map' }
  | { name: 'fold-intro'; order: OrderId }
  | { name: 'order'; order: OrderId; tutorialStep: number | null }
  | { name: 'result'; order: OrderId; score: number; passed: boolean }
  | { name: 'timeout'; order: OrderId }
  | { name: 'night-cleared'; night: NightId }
  | { name: 'wall'; back: 'title' | 'map' };

export type GameEvent =
  | { type: 'enter' }
  | { type: 'summoned'; skin: string }
  | { type: 'summon-done' }
  | { type: 'open-wall' }
  | { type: 'back' }
  | { type: 'pick-night'; night: NightId }
  | { type: 'intro-done' }
  | { type: 'tutorial-next' }
  | { type: 'serve'; score: number }
  | { type: 'candles-out' }
  | { type: 'next' }
  | { type: 'retry' }
  | { type: 'cleared-done' };

export interface GameState {
  screen: Screen;
  progress: Progress;
}

export const PASS_SCORE = 0.7;

export function initialState(progress: Progress): GameState {
  return { screen: { name: 'title' }, progress };
}

function findOrder(id: OrderId): OrderDef {
  for (const night of NIGHTS) {
    for (const o of night.orders) if (o.id === id) return o;
  }
  throw new Error(`Unknown order ${id}`);
}

function nightOf(id: OrderId): NightId {
  return Number(id[0]) as NightId;
}

/** The screen that starts an Order: the tutorial opens only on Night 1 Order 1 until it is done. */
function orderScreen(progress: Progress, id: OrderId): Screen {
  const tutorialStep = id === '1-1' && !progress.tutorialDone ? 0 : null;
  return { name: 'order', order: id, tutorialStep };
}

/** Fold-intro when the Order's fold kind is unseen, else the Order itself. */
function startOrder(progress: Progress, id: OrderId): Screen {
  return progress.seenFolds.includes(findOrder(id).kind)
    ? orderScreen(progress, id)
    : { name: 'fold-intro', order: id };
}

function withScreen(state: GameState, screen: Screen, progress: Progress = state.progress): GameState {
  return { screen, progress };
}

function addKind(kinds: FoldKind[], kind: FoldKind): FoldKind[] {
  return kinds.includes(kind) ? kinds : [...kinds, kind];
}

export function reduce(state: GameState, event: GameEvent): GameState {
  const { screen, progress } = state;
  switch (screen.name) {
    case 'title':
      if (event.type === 'enter') {
        return withScreen(state, { name: progress.skin === null ? 'draw' : 'map' });
      }
      if (event.type === 'open-wall') return withScreen(state, { name: 'wall', back: 'title' });
      return state;

    case 'wall':
      if (event.type === 'back') return withScreen(state, { name: screen.back });
      return state;

    case 'draw':
      if (event.type === 'summoned') {
        return withScreen(state, { name: 'summon' }, { ...progress, skin: event.skin });
      }
      return state;

    case 'summon':
      if (event.type === 'summon-done') return withScreen(state, { name: 'map' });
      return state;

    case 'map':
      if (event.type === 'open-wall') return withScreen(state, { name: 'wall', back: 'map' });
      if (event.type === 'pick-night') {
        if (!unlockedNights(progress).includes(event.night)) return state;
        return withScreen(state, startOrder(progress, firstOrderToPlay(progress, event.night)));
      }
      return state;

    case 'fold-intro':
      if (event.type === 'intro-done') {
        const next: Progress = {
          ...progress,
          seenFolds: addKind(progress.seenFolds, findOrder(screen.order).kind),
        };
        return withScreen(state, orderScreen(next, screen.order), next);
      }
      return state;

    case 'order':
      if (event.type === 'tutorial-next' && screen.tutorialStep !== null) {
        const step = screen.tutorialStep + 1;
        if (step < TUTORIAL_STEPS.length) {
          return withScreen(state, { ...screen, tutorialStep: step });
        }
        return withScreen(state, { ...screen, tutorialStep: null }, { ...progress, tutorialDone: true });
      }
      if (event.type === 'serve') {
        const passed = event.score >= PASS_SCORE;
        const next: Progress =
          passed && !progress.served.includes(screen.order)
            ? { ...progress, served: [...progress.served, screen.order] }
            : progress;
        return withScreen(
          state,
          { name: 'result', order: screen.order, score: event.score, passed },
          next,
        );
      }
      if (event.type === 'candles-out') {
        return withScreen(state, { name: 'timeout', order: screen.order });
      }
      return state;

    case 'result':
      if (event.type === 'next' && screen.passed) {
        const night = NIGHTS[nightOf(screen.order) - 1]!;
        const index = night.orders.findIndex((o) => o.id === screen.order);
        const following = night.orders[index + 1];
        if (following === undefined) return withScreen(state, { name: 'night-cleared', night: night.id });
        return withScreen(state, startOrder(progress, following.id));
      }
      if (event.type === 'retry' && !screen.passed) {
        return withScreen(state, { name: 'order', order: screen.order, tutorialStep: null });
      }
      return state;

    case 'timeout':
      if (event.type === 'retry') {
        return withScreen(state, { name: 'order', order: screen.order, tutorialStep: null });
      }
      return state;

    case 'night-cleared':
      if (event.type === 'cleared-done') return withScreen(state, { name: 'map' });
      return state;
  }
}
