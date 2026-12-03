import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, append, createLog, parse, serialize, type Operation } from '../../src/core/ops.js';

const p = (x: number, y: number) => ({ x, y });
const validOps: Operation[] = [
  { type: 'gouge', lasso: [p(0, 0), p(10, 0), p(10, 10)] },
  { type: 'blade', path: [p(0, 0), p(5, 5)], halfWidths: [1, 1.5] },
  { type: 'fold', line: { a: p(50, 0), b: p(50, 100) } },
  { type: 'unfold' },
  { type: 'etch', path: [p(0, 0), p(5, 5)], halfWidths: [4, 4] },
];

describe('operation log', () => {
  it('round-trips a valid log through serialize/parse', () => {
    let log = createLog({ w: 100, h: 100 }, 'paper');
    for (const op of validOps) log = append(log, op);
    expect(log.schemaVersion).toBe(SCHEMA_VERSION);
    const res = parse(serialize(log));
    expect(res).toEqual({ ok: true, value: log });
  });

  it('append does not mutate the original log', () => {
    const log = createLog({ w: 10, h: 10 }, 'paper');
    append(log, { type: 'unfold' });
    expect(log.ops).toHaveLength(0);
  });

  it('rejects an unknown schema version', () => {
    const log = { ...createLog({ w: 10, h: 10 }, 'paper'), schemaVersion: 999 };
    const res = parse(JSON.stringify(log));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain('999');
      expect(res.opIndex).toBeNull();
    }
  });

  it('reports the index of the first malformed op', () => {
    const log = {
      ...createLog({ w: 100, h: 100 }, 'paper'),
      ops: [validOps[0], validOps[3], { type: 'etch', path: [p(0, 0), p(1, 1)] }, { type: 'nope' }],
    };
    const res = parse(JSON.stringify(log));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.opIndex).toBe(2);
  });
});
