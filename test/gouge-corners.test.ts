import { describe, expect, it } from 'vitest';
import { createOrderSession } from '../src/sheet/order-session';
import { targetSvg } from '../src/sheet/target-assets';
import { parseTargetSvg, unfoldTarget } from '../src/sheet/targets';
import { NIGHTS } from '../src/stages';

describe('gouge with sharp corners', () => {
  it('a hand-traced star-point wedge that returns to its start removes the wedge (Order 3-2)', () => {
    const order = NIGHTS[2].orders[1];
    const parsed = parseTargetSvg(targetSvg(order.id));
    if (!parsed.ok) throw new Error(parsed.error);
    const session = createOrderSession(order, unfoldTarget(order, parsed.value));
    const ring = [[100, 175], [100, 100], [153.033, 153.033], [112.246, 129.564]] as const;
    const pts: { x: number; y: number }[] = [];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!;
      const k = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
      for (let j = 0; j < k; j++) pts.push({ x: a[0] + ((b[0] - a[0]) * j) / k, y: a[1] + ((b[1] - a[1]) * j) / k });
    });
    pts.push({ x: 100, y: 175 });
    expect(session.gouge(pts, 3)).toBe('cut');
    expect(session.score()).toBeGreaterThan(0.5);
  });
});
