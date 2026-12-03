import fc from 'fast-check';
import { describe, it } from 'vitest';
import type { Pt } from '@paper-cut-kit/core';
import { createOrderSession } from '../src/sheet/order-session';
import { NIGHTS, type OrderDef } from '../src/stages';

const order: OrderDef = { ...NIGHTS[0].orders[0], kind: 'half', sheet: { w: 200, h: 100 } };
const circle = (cx: number, cy: number, r: number, n = 16): Pt[] =>
  Array.from({ length: n }, (_, i) => ({
    x: cx + r * Math.cos((2 * Math.PI * i) / n),
    y: cy + r * Math.sin((2 * Math.PI * i) / n),
  }));

// Every stroke is closed or long enough to commit, so each one is a history entry.
const stroke = fc.record({ cx: fc.integer({ min: 110, max: 190 }), cy: fc.integer({ min: 15, max: 85 }), r: fc.integer({ min: 3, max: 12 }) });

describe('OrderSession properties', () => {
  it('Feature: paper-ghost-shop, Property 7: Undo', () => {
    fc.assert(
      fc.property(fc.array(stroke, { minLength: 1, maxLength: 5 }), fc.nat(5), (strokes, kRaw) => {
        const k = kRaw % (strokes.length + 1);
        const a = createOrderSession(order, []);
        for (const s of strokes) if (a.gouge(circle(s.cx, s.cy, s.r), 1e6) !== 'cut') return true;
        for (let i = 0; i < k; i++) if (!a.undo()) return false;
        const b = createOrderSession(order, []);
        for (const s of strokes.slice(0, strokes.length - k)) b.gouge(circle(s.cx, s.cy, s.r), 1e6);
        return JSON.stringify(a.design()) === JSON.stringify(b.design());
      }),
      { numRuns: 100 },
    );
  });
});
