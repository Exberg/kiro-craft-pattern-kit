import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { initialState, reduce, type GameEvent, type GameState, type Screen } from '../src/game/machine';
import { freshProgress, unlockedNights, type Progress } from '../src/game/progress';
import { TUTORIAL_STEPS } from '../src/game/tutorial';

const SKIN = 'data:image/png;base64,AAAA';

function at(screen: Screen, over: Partial<Progress> = {}): GameState {
  return { screen, progress: { ...freshProgress(), ...over } };
}

describe('screen state machine', () => {
  it('title enter -> draw when no skin', () => {
    expect(reduce(initialState(freshProgress()), { type: 'enter' }).screen).toEqual({ name: 'draw' });
  });

  it('title enter -> map when a skin is saved', () => {
    const s = at({ name: 'title' }, { skin: SKIN });
    expect(reduce(s, { type: 'enter' }).screen).toEqual({ name: 'map' });
  });

  it('open-wall from title and map, back returns to the origin', () => {
    for (const name of ['title', 'map'] as const) {
      const w = reduce(at({ name }), { type: 'open-wall' });
      expect(w.screen).toEqual({ name: 'wall', back: name });
      expect(reduce(w, { type: 'back' }).screen).toEqual({ name });
    }
  });

  it('draw summoned -> summon and saves skin; summon-done -> map', () => {
    const s = reduce(at({ name: 'draw' }), { type: 'summoned', skin: SKIN });
    expect(s.screen).toEqual({ name: 'summon' });
    expect(s.progress.skin).toBe(SKIN);
    expect(reduce(s, { type: 'summon-done' }).screen).toEqual({ name: 'map' });
  });

  it('pick-night on a locked Night leaves state unchanged', () => {
    const s = at({ name: 'map' });
    expect(reduce(s, { type: 'pick-night', night: 2 })).toBe(s);
  });

  it('pick-night with unseen fold kind goes through fold-intro; intro-done marks it seen', () => {
    const intro = reduce(at({ name: 'map' }), { type: 'pick-night', night: 1 });
    expect(intro.screen).toEqual({ name: 'fold-intro', order: '1-1' });
    const order = reduce(intro, { type: 'intro-done' });
    expect(order.progress.seenFolds).toEqual(['half']);
    expect(order.screen).toEqual({ name: 'order', order: '1-1', tutorialStep: 0 });
  });

  it('pick-night with seen kind goes straight to order; no tutorial once done', () => {
    const s = at({ name: 'map' }, { seenFolds: ['half'], tutorialDone: true });
    expect(reduce(s, { type: 'pick-night', night: 1 }).screen).toEqual({
      name: 'order',
      order: '1-1',
      tutorialStep: null,
    });
  });

  it('tutorial only on Night 1 Order 1', () => {
    const s = at({ name: 'map' }, { seenFolds: ['half'], served: ['1-1'] });
    expect(reduce(s, { type: 'pick-night', night: 1 }).screen).toEqual({
      name: 'order',
      order: '1-2',
      tutorialStep: null,
    });
  });

  it('tutorial-next advances and the last step sets tutorialDone', () => {
    let s = at({ name: 'order', order: '1-1', tutorialStep: 0 });
    for (let i = 1; i < TUTORIAL_STEPS.length; i++) {
      s = reduce(s, { type: 'tutorial-next' });
      expect(s.screen).toEqual({ name: 'order', order: '1-1', tutorialStep: i });
      expect(s.progress.tutorialDone).toBe(false);
    }
    s = reduce(s, { type: 'tutorial-next' });
    expect(s.screen).toEqual({ name: 'order', order: '1-1', tutorialStep: null });
    expect(s.progress.tutorialDone).toBe(true);
  });

  it('serve at 0.7 passes and adds the Order to served', () => {
    const s = reduce(at({ name: 'order', order: '1-1', tutorialStep: null }), { type: 'serve', score: 0.7 });
    expect(s.screen).toEqual({ name: 'result', order: '1-1', score: 0.7, passed: true });
    expect(s.progress.served).toEqual(['1-1']);
  });

  it('failed serve does not add to served; retry returns to the same Order', () => {
    const s = reduce(at({ name: 'order', order: '1-2', tutorialStep: null }), { type: 'serve', score: 0.69 });
    expect(s.screen).toEqual({ name: 'result', order: '1-2', score: 0.69, passed: false });
    expect(s.progress.served).toEqual([]);
    expect(reduce(s, { type: 'retry' }).screen).toEqual({ name: 'order', order: '1-2', tutorialStep: null });
    expect(reduce(s, { type: 'next' })).toBe(s);
  });

  it('candles-out -> timeout; retry -> same Order', () => {
    const t = reduce(at({ name: 'order', order: '2-1', tutorialStep: null }), { type: 'candles-out' });
    expect(t.screen).toEqual({ name: 'timeout', order: '2-1' });
    expect(reduce(t, { type: 'retry' }).screen).toEqual({ name: 'order', order: '2-1', tutorialStep: null });
  });

  it('passed result next -> next Order, via fold-intro for an unseen kind', () => {
    const s = at({ name: 'result', order: '2-2', score: 1, passed: true }, { seenFolds: ['half'] });
    expect(reduce(s, { type: 'next' }).screen).toEqual({ name: 'fold-intro', order: '2-3' });
    const seen = at({ name: 'result', order: '1-1', score: 1, passed: true }, { seenFolds: ['half'] });
    expect(reduce(seen, { type: 'next' }).screen).toEqual({ name: 'order', order: '1-2', tutorialStep: null });
  });

  it('Night cleared after Order 3; cleared-done -> map', () => {
    const s = at({ name: 'result', order: '1-3', score: 0.9, passed: true });
    const c = reduce(s, { type: 'next' });
    expect(c.screen).toEqual({ name: 'night-cleared', night: 1 });
    expect(reduce(c, { type: 'cleared-done' }).screen).toEqual({ name: 'map' });
  });

  it('events matching no row leave state unchanged', () => {
    const s = at({ name: 'order', order: '1-1', tutorialStep: null });
    expect(reduce(s, { type: 'enter' })).toBe(s);
    expect(reduce(s, { type: 'tutorial-next' })).toBe(s);
    const r = reduce(s, { type: 'serve', score: 1 });
    expect(reduce(r, { type: 'serve', score: 1 })).toBe(r);
  });
});

// Feature: paper-ghost-shop, Property 12
describe('Property 12: screen machine safety', () => {
  const nightArb = fc.constantFrom(1, 2, 3) as fc.Arbitrary<1 | 2 | 3>;
  const eventArb: fc.Arbitrary<GameEvent> = fc.oneof(
    fc.constant({ type: 'enter' } as const),
    fc.constant({ type: 'summoned', skin: SKIN } as const),
    fc.constant({ type: 'summon-done' } as const),
    fc.constant({ type: 'open-wall' } as const),
    fc.constant({ type: 'back' } as const),
    nightArb.map((night) => ({ type: 'pick-night', night }) as const),
    fc.constant({ type: 'intro-done' } as const),
    fc.constant({ type: 'tutorial-next' } as const),
    fc.double({ min: 0, max: 1, noNaN: true }).map((score) => ({ type: 'serve', score }) as const),
    fc.constant({ type: 'candles-out' } as const),
    fc.constant({ type: 'next' } as const),
    fc.constant({ type: 'retry' } as const),
    fc.constant({ type: 'cleared-done' } as const),
  );

  it('never throws and never reaches an order of a locked Night', () => {
    fc.assert(
      fc.property(fc.array(eventArb, { maxLength: 80 }), (events) => {
        let s = initialState(freshProgress());
        for (const e of events) {
          s = reduce(s, e);
          if (s.screen.name === 'order' || s.screen.name === 'fold-intro') {
            const night = Number(s.screen.order[0]) as 1 | 2 | 3;
            expect(unlockedNights(s.progress)).toContain(night);
          }
        }
      }),
      { numRuns: 300 },
    );
  });
});
